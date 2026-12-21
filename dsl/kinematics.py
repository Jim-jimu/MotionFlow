"""Deterministic frame-by-frame kinematics, damped spring physics, and AABB geometry.

Mirrored 1:1 in `renderer/src/shared/kinematics.ts` so Python validation and Remotion rendering
agree identically on every frame.
"""

from __future__ import annotations

import copy
import math
from dataclasses import dataclass

from .schema import KeyframeSpec, LayerSpec, SceneSpec, SpringSpec


@dataclass(frozen=True)
class AABB:
    x_min: float
    y_min: float
    x_max: float
    y_max: float

    @property
    def width(self) -> float:
        return max(0.0, self.x_max - self.x_min)

    @property
    def height(self) -> float:
        return max(0.0, self.y_max - self.y_min)

    def intersects(self, other: AABB, eps: float = 1e-6) -> bool:
        return (
            self.x_min < other.x_max - eps
            and self.x_max > other.x_min + eps
            and self.y_min < other.y_max - eps
            and self.y_max > other.y_min + eps
        )

    def intersection(self, other: AABB) -> AABB | None:
        ix0 = max(self.x_min, other.x_min)
        iy0 = max(self.y_min, other.y_min)
        ix1 = min(self.x_max, other.x_max)
        iy1 = min(self.y_max, other.y_max)
        if ix1 > ix0 and iy1 > iy0:
            return AABB(ix0, iy0, ix1, iy1)
        return None


@dataclass(frozen=True)
class FrameLayerState:
    frame: int
    layer_id: str
    kind: str
    visible: bool
    opacity: float
    scale: float
    cx: float
    cy: float
    bbox: AABB


def eval_spring_value(frame: int, fps: int, sp: SpringSpec) -> float:
    """Analytical solution of damped harmonic oscillator m*x'' + c*x' + k*(x - 1) = 0."""
    if frame <= sp.at:
        return sp.from_val
    t = (frame - sp.at) / max(1, fps)
    m = max(1e-4, sp.mass)
    k = max(1e-4, sp.stiffness)
    c = max(0.0, sp.damping)

    omega0 = math.sqrt(k / m)
    zeta = c / (2.0 * math.sqrt(k * m))

    if zeta < 1.0 - 1e-6:
        omega_d = omega0 * math.sqrt(1.0 - zeta * zeta)
        envelope = math.exp(-zeta * omega0 * t)
        progress = 1.0 - envelope * (
            math.cos(omega_d * t) + (zeta * omega0 / omega_d) * math.sin(omega_d * t)
        )
    elif zeta <= 1.0 + 1e-6:
        progress = 1.0 - math.exp(-omega0 * t) * (1.0 + omega0 * t)
    else:
        disc = math.sqrt(zeta * zeta - 1.0)
        r1 = -omega0 * (zeta - disc)
        r2 = -omega0 * (zeta + disc)
        progress = 1.0 - (r2 * math.exp(r1 * t) - r1 * math.exp(r2 * t)) / (r2 - r1)

    return sp.from_val + (sp.to_val - sp.from_val) * progress


def eval_keyframe_value(frame: int, kf: KeyframeSpec) -> float:
    """Piecewise linear interpolation with clamping at endpoints."""
    if frame <= kf.frames[0]:
        return kf.values[0]
    if frame >= kf.frames[-1]:
        return kf.values[-1]
    for i in range(len(kf.frames) - 1):
        f0, f1 = kf.frames[i], kf.frames[i + 1]
        v0, v1 = kf.values[i], kf.values[i + 1]
        if f0 <= frame <= f1:
            if f1 == f0:
                return v1
            alpha = (frame - f0) / (f1 - f0)
            return v0 + (v1 - v0) * alpha
    return kf.values[-1]


def estimate_text_box_norm(text: str, font_px: int, canvas_size: tuple[int, int]) -> tuple[float, float]:
    """Deterministic text bounding-box estimation in normalized canvas units."""
    w_canvas, h_canvas = max(1, canvas_size[0]), max(1, canvas_size[1])
    narrow = set("iIl1|.,:;!'`")
    units = 0.42  # horizontal padding + italic slant overhang
    for ch in text:
        code = ord(ch)
        if code > 0x2E80:  # CJK & full-width glyphs
            units += 1.04
        elif ch == " ":
            units += 0.34
        elif ch in narrow:
            units += 0.38
        elif "A" <= ch <= "Z":
            units += 0.73
        else:
            units += 0.60
    width_px = max(font_px * 0.6, units * font_px)
    height_px = font_px * 1.24
    return (width_px / w_canvas, height_px / h_canvas)


def default_layer_base_size(layer: LayerSpec, slots: dict[str, str], canvas_size: tuple[int, int]) -> tuple[float, float]:
    w_canvas, h_canvas = max(1, canvas_size[0]), max(1, canvas_size[1])
    if layer.kind in ("text", "blur_text"):
        text = slots.get(layer.slot or "", layer.slot or "")
        px = layer.font_px or 72
        auto_w, auto_h = estimate_text_box_norm(text, px, canvas_size)
        if layer.size is not None:
            return layer.size
        return (auto_w, auto_h)

    if layer.size is not None:
        return layer.size

    if layer.kind == "title_card":
        title = slots.get(layer.slot or "", layer.slot or "Title")
        sub = slots.get(layer.sub_slot or "", "") if layer.sub_slot else ""
        t_px = layer.font_px or 116
        s_px = max(20, round(t_px * 0.24))
        tw, _ = estimate_text_box_norm(title, t_px, canvas_size)
        sw, _ = estimate_text_box_norm(sub, s_px, canvas_size) if sub else (0.0, 0.0)
        h_px = t_px * 1.25 + (s_px * 1.6 + 38 if sub else 0) + 28
        return (max(tw, sw * 1.12, 0.22), h_px / h_canvas)
    if layer.kind == "stat_card":
        affix = slots.get(layer.slot or "", "") if layer.slot else ""
        num_str = f"{int(layer.val if layer.val is not None else 98)}{affix.replace('|', '')}"
        sub = slots.get(layer.sub_slot or "", "METRIC") if layer.sub_slot else "METRIC"
        n_px = layer.font_px or 156
        l_px = max(20, round(n_px * 0.16))
        nw, _ = estimate_text_box_norm(num_str, n_px, canvas_size)
        lw, _ = estimate_text_box_norm(sub, l_px, canvas_size)
        h_px = n_px * 1.15 + l_px * 1.6 + 64
        return (max(nw, lw * 1.14, 0.24), h_px / h_canvas)
    if layer.kind == "pulse_pill":
        label = slots.get(layer.slot or "", layer.slot or "LIVE")
        px = layer.font_px or 20
        tw, _ = estimate_text_box_norm(label, px, canvas_size)
        return (tw + 52.0 / w_canvas, max(44.0, px * 1.8) / h_canvas)
    if layer.kind == "onda_chart":
        rows = len(layer.data) if layer.data else 3
        h_px = rows * 52 + 24
        return (0.48, max(0.22, h_px / h_canvas))
    if layer.kind == "bento_grid":
        return (0.58, 0.44)
    if layer.kind == "code_block":
        return (0.48, 0.36)
    if layer.kind == "spotlight_card":
        return (0.34, 0.30)
    if layer.kind == "lower_third":
        return (0.36, 0.12)
    if layer.kind == "skyline":
        return (1.0, 0.56)
    if layer.kind == "train":
        return (0.42, 0.14)
    if layer.kind == "rect":
        return (0.36, 0.22)
    if layer.kind == "metric":
        return (0.36, 0.30)
    if layer.kind == "chart":
        return (0.44, 0.38)
    if layer.kind == "ring":
        side_px = 260.0
        return (side_px / w_canvas, side_px / h_canvas)
    if layer.kind == "icon":
        side_px = 168.0
        return (side_px / w_canvas, side_px / h_canvas)
    if layer.kind == "badge":
        text = slots.get(layer.slot or "", layer.slot or "TAG")
        px = layer.font_px or 28
        icon_extra = (px * 1.15) / w_canvas if layer.icon else 0.0
        tw, th = estimate_text_box_norm(text, px, canvas_size)
        pad_w = (px * 1.5) / w_canvas
        return (tw + pad_w + icon_extra, th * 1.55)
    if layer.kind == "line":
        thickness = max(4, layer.stroke or 4) / h_canvas
        return (0.40, thickness)
    return (0.25, 0.15)


def default_layer_center(layer: LayerSpec) -> tuple[float, float]:
    if layer.center is not None:
        return layer.center
    if layer.kind == "skyline":
        return (0.5, 0.72)
    if layer.kind == "train":
        return (0.5, 0.75)
    if layer.kind == "badge":
        return (0.5, 0.14)
    if layer.kind == "lower_third":
        return (0.26, 0.84)
    return (0.5, 0.5)


def evaluate_layer_at_frame(
    frame: int,
    layer: LayerSpec,
    scene: SceneSpec,
    springs_for_layer: list[SpringSpec],
    keyframes_for_layer: list[KeyframeSpec],
) -> FrameLayerState:
    start, end = layer.show
    if frame < start or frame >= end:
        empty_box = AABB(0.0, 0.0, 0.0, 0.0)
        return FrameLayerState(frame, layer.id, layer.kind, False, 0.0, 1.0, 0.0, 0.0, empty_box)

    cx, cy = default_layer_center(layer)
    if layer.path is not None:
        (x0, y0), (x1, y1) = layer.path
        span = max(1, end - start)
        prog = (frame - start) / span
        cx = x0 + (x1 - x0) * prog
        cy = y0 + (y1 - y0) * prog

    opacity = layer.alpha if layer.alpha is not None else 1.0
    onda_kinds = {
        "title_card",
        "stat_card",
        "blur_text",
        "pulse_pill",
        "onda_chart",
        "bento_grid",
        "code_block",
        "spotlight_card",
        "lower_third",
    }
    if layer.fade is not None:
        fi0, fi1 = layer.fade
        if frame <= fi0:
            opacity *= 0.0
        elif frame < fi1:
            opacity *= (frame - fi0) / max(1, fi1 - fi0)
    elif layer.kind in onda_kinds:
        # Mirrors Onda's internal SPRING_SMOOTH entrance opacity ramp (~16 frames)
        ramp_end = min(end, start + 16)
        if frame < ramp_end:
            opacity *= (frame - start + 1) / max(1, ramp_end - start + 1)
    if layer.fade_out is not None:
        fo0, fo1 = layer.fade_out
        if frame >= fo1:
            opacity *= 0.0
        elif frame > fo0:
            opacity *= 1.0 - (frame - fo0) / max(1, fo1 - fo0)

    scale = 1.0

    for kf in keyframes_for_layer:
        val = eval_keyframe_value(frame, kf)
        if kf.prop == "opacity":
            opacity = val
        elif kf.prop == "scale":
            scale = val
        elif kf.prop == "x":
            cx = val
        elif kf.prop == "y":
            cy = val

    for sp in springs_for_layer:
        val = eval_spring_value(frame, scene.fps, sp)
        if sp.prop == "opacity":
            opacity = val
        elif sp.prop == "scale":
            scale = val
        elif sp.prop == "x":
            cx = val
        elif sp.prop == "y":
            cy = val

    opacity = max(0.0, min(1.0, opacity))
    base_w, base_h = default_layer_base_size(layer, scene.slots, scene.size)
    eff_w = max(0.0, base_w * max(0.0, scale))
    eff_h = max(0.0, base_h * max(0.0, scale))
    bbox = AABB(cx - eff_w / 2.0, cy - eff_h / 2.0, cx + eff_w / 2.0, cy + eff_h / 2.0)
    visible = opacity > 0.05 and eff_w > 0.0 and eff_h > 0.0

    return FrameLayerState(
        frame=frame,
        layer_id=layer.id,
        kind=layer.kind,
        visible=visible,
        opacity=opacity,
        scale=scale,
        cx=cx,
        cy=cy,
        bbox=bbox,
    )


def evaluate_scene_frames(scene: SceneSpec) -> list[dict[str, FrameLayerState]]:
    """Evaluates every layer across all frames `0 .. scene.frames - 1`."""
    springs_by_target: dict[str, list[SpringSpec]] = {layer.id: [] for layer in scene.layers}
    for sp in scene.springs:
        if sp.target in springs_by_target:
            springs_by_target[sp.target].append(sp)

    kfs_by_target: dict[str, list[KeyframeSpec]] = {layer.id: [] for layer in scene.layers}
    for kf in scene.keyframes:
        if kf.target in kfs_by_target:
            kfs_by_target[kf.target].append(kf)

    timeline: list[dict[str, FrameLayerState]] = []
    total_frames = max(0, scene.frames)
    for f in range(total_frames):
        frame_map: dict[str, FrameLayerState] = {}
        for layer in scene.layers:
            frame_map[layer.id] = evaluate_layer_at_frame(
                f,
                layer,
                scene,
                springs_by_target[layer.id],
                kfs_by_target[layer.id],
            )
        timeline.append(frame_map)
    return timeline


def scale_scene_duration(scene: SceneSpec, new_frames: int) -> SceneSpec:
    """Simple proportional time-scaling baseline ('规则缩放基线')."""
    if new_frames <= 0:
        raise ValueError("new_frames must be positive")
    ratio = new_frames / max(1, scene.frames)
    out = copy.deepcopy(scene)
    out.frames = new_frames

    def scale_interval(iv: tuple[int, int]) -> tuple[int, int]:
        s = max(0, min(new_frames - 1, round(iv[0] * ratio)))
        e = max(s + 1, min(new_frames, round(iv[1] * ratio)))
        return (s, e)

    for layer in out.layers:
        layer.show = scale_interval(layer.show)
        if layer.fade is not None:
            f_s = max(layer.show[0], min(layer.show[1] - 1, round(layer.fade[0] * ratio)))
            f_e = max(f_s + 1, min(layer.show[1], round(layer.fade[1] * ratio)))
            layer.fade = (f_s, f_e)
        if layer.fade_out is not None:
            fo_s = max(layer.show[0], min(layer.show[1] - 1, round(layer.fade_out[0] * ratio)))
            fo_e = max(fo_s + 1, min(layer.show[1], round(layer.fade_out[1] * ratio)))
            layer.fade_out = (fo_s, fo_e)

    for sp in out.springs:
        sp.at = max(0, min(new_frames - 1, round(sp.at * ratio)))

    for kf in out.keyframes:
        scaled_f = [max(0, min(new_frames, round(f * ratio))) for f in kf.frames]
        for i in range(1, len(scaled_f)):
            if scaled_f[i] < scaled_f[i - 1]:
                scaled_f[i] = scaled_f[i - 1]
        kf.frames = scaled_f

    return out
