"""Deterministic frame-by-frame kinematics, damped spring physics, and AABB geometry.

Mirrored 1:1 in `renderer/src/shared/kinematics.ts` so Python validation and Remotion rendering
agree identically on every frame.
"""

from __future__ import annotations

import copy
import math
from dataclasses import dataclass

from .schema import CameraSpec, KeyframeSpec, LayerSpec, SceneSpec, SpringSpec, StoryboardSpec

PERSPECTIVE_PX = 1300.0
Z_PLANE_PX = 90.0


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
    if layer.kind in ("text", "blur_text", "shimmer_text"):
        text = layer.resolve_text(slots, "")
        px = layer.font_px or 72
        auto_w, auto_h = estimate_text_box_norm(text, px, canvas_size)
        if layer.size is not None:
            return layer.size
        return (auto_w, auto_h)

    if layer.size is not None:
        return layer.size

    if layer.kind == "title_card":
        title = layer.resolve_text(slots, "Title")
        sub = layer.resolve_sub(slots, "")
        t_px = layer.font_px or 116
        s_px = max(20, round(t_px * 0.24))
        tw, _ = estimate_text_box_norm(title, t_px, canvas_size)
        sw, _ = estimate_text_box_norm(sub, s_px, canvas_size) if sub else (0.0, 0.0)
        h_px = t_px * 1.25 + (s_px * 1.6 + 38 if sub else 0) + 28
        return (max(tw, sw * 1.12, 0.22), h_px / h_canvas)
    if layer.kind == "stat_card":
        affix = layer.resolve_text(slots, "")
        num_str = f"{int(layer.val if layer.val is not None else 98)}{affix.replace('|', '')}"
        sub = layer.resolve_sub(slots, "METRIC") or "METRIC"
        n_px = layer.font_px or 156
        l_px = max(20, round(n_px * 0.16))
        nw, _ = estimate_text_box_norm(num_str, n_px, canvas_size)
        lw, _ = estimate_text_box_norm(sub, l_px, canvas_size)
        h_px = n_px * 1.15 + l_px * 1.6 + 64
        return (max(nw, lw * 1.14, 0.24), h_px / h_canvas)
    if layer.kind == "pulse_pill":
        label = layer.resolve_text(slots, "LIVE")
        px = layer.font_px or 20
        tw, _ = estimate_text_box_norm(label, px, canvas_size)
        return (tw * 1.16 + 56.0 / w_canvas, max(44.0, px * 1.8) / h_canvas)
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
    if layer.kind == "node_graph":
        return (0.46, 0.48)
    if layer.kind == "line_chart":
        return (0.46, 0.42)
    if layer.kind == "terminal":
        return (0.48, 0.38)
    if layer.kind == "code_diff":
        return (0.48, 0.38)
    if layer.kind == "studio_window":
        return (0.58, 0.54)
    if layer.kind == "progress_steps":
        return (0.62, 0.14)
    if layer.kind == "pie_card":
        return (0.28, 0.34)
    if layer.kind == "cursor":
        return (0.04, 0.06)
    if layer.kind == "callout":
        label = layer.resolve_text(slots, "NOTE")
        px = layer.font_px or 20
        tw, _ = estimate_text_box_norm(label, px, canvas_size)
        return (max(0.14, tw + 40.0 / w_canvas), max(46.0, px * 2.1) / h_canvas)
    if layer.kind == "motif_band":
        return (1.0, 240.0 / h_canvas)
    if layer.kind == "poster_title":
        raw_title = layer.resolve_text(slots, "TITLE")
        lines = [ln.strip() for ln in raw_title.split("|") if ln.strip()] or ["TITLE"]
        sub = layer.resolve_sub(slots, "")
        t_px = layer.font_px or 136
        s_px = max(24, round(t_px * 0.28))
        max_lw = max(estimate_text_box_norm(ln, t_px, canvas_size)[0] for ln in lines)
        sw, _ = estimate_text_box_norm(sub, s_px, canvas_size) if sub else (0.0, 0.0)
        extra_rule = 44 if layer.shape == "rounded" else 16
        h_px = len(lines) * (t_px * 1.18) + (s_px * 1.65 + 24 if sub else 0) + extra_rule
        return (min(0.90, max(max_lw, sw * 1.08, 0.20)), h_px / h_canvas)
    if layer.kind == "viewfinder":
        return (880.0 / w_canvas, 880.0 / h_canvas)
    if layer.kind == "track_lanes":
        return (0.88, 0.72)
    if layer.kind == "stopwatch_dial":
        return (868.0 / w_canvas, 868.0 / h_canvas)
    if layer.kind == "timeline_editor":
        return (0.88, 0.84)
    if layer.kind == "filmstrip_stats":
        return (0.90, 0.86)
    if layer.kind == "kinetic_flip":
        return (0.76, 0.42)
    if layer.kind == "process_flow":
        return (0.84, 0.44)
    if layer.kind == "layer_explode":
        return (0.82, 0.50)
    if layer.kind == "split_vs":
        return (0.84, 0.46)
    if layer.kind == "handscroll_stage":
        return (0.88, 0.50)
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
        text = layer.resolve_text(slots, "TAG")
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
    if layer.kind == "motif_band":
        return (0.5, 120.0 / 1080.0)
    return (0.5, 0.5)


def evaluate_camera_at_frame(frame: int, scene: SceneSpec) -> tuple[float, float, float, float, float]:
    """Evaluates continuous 2.5D virtual camera `(zoom, rx_deg, ry_deg, pan_x, pan_y)` at `frame`."""
    cam: CameraSpec | None = scene.cam
    if cam is None:
        return (1.0, 0.0, 0.0, 0.0, 0.0)
    prog = max(0.0, min(1.0, frame / max(1, scene.frames - 1)))
    rot_prog = 1.0 - math.pow(1.0 - prog, 2.2)
    dolly_prog = 0.35 * prog + 0.65 * rot_prog
    zoom = cam.zoom[0] + (cam.zoom[1] - cam.zoom[0]) * dolly_prog
    rx = cam.rx[0] + (cam.rx[1] - cam.rx[0]) * rot_prog
    ry = cam.ry[0] + (cam.ry[1] - cam.ry[0]) * rot_prog
    pan_x = cam.pan[0][0] + (cam.pan[1][0] - cam.pan[0][0]) * dolly_prog
    pan_y = cam.pan[0][1] + (cam.pan[1][1] - cam.pan[0][1]) * dolly_prog
    return (zoom, rx, ry, pan_x, pan_y)


def project_25d_aabb(
    cx: float,
    cy: float,
    eff_w: float,
    eff_h: float,
    layer: LayerSpec,
    scene: SceneSpec,
    frame: int,
) -> AABB:
    """Projects a 2.5D planar layer's 4 corners through W3C CSS 3D rotation + perspective(1300px) onto screen space."""
    if scene.cam is None and layer.z is None and layer.tilt is None:
        return AABB(cx - eff_w / 2.0, cy - eff_h / 2.0, cx + eff_w / 2.0, cy + eff_h / 2.0)

    w_px = float(max(1, scene.size[0]))
    h_px = float(max(1, scene.size[1]))
    zoom, cam_rx, cam_ry, pan_x, pan_y = evaluate_camera_at_frame(frame, scene)
    tot_rx = math.radians(cam_rx + (layer.tilt[0] if layer.tilt else 0.0))
    tot_ry = math.radians(cam_ry + (layer.tilt[1] if layer.tilt else 0.0))
    z_px = (layer.z if layer.z is not None else 0.0) * Z_PLANE_PX
    pan_x_px = pan_x * w_px
    pan_y_px = pan_y * h_px

    cos_x, sin_x = math.cos(tot_rx), math.sin(tot_rx)
    cos_y, sin_y = math.cos(tot_ry), math.sin(tot_ry)

    x0_px = (cx - eff_w / 2.0) * w_px - w_px / 2.0
    x1_px = (cx + eff_w / 2.0) * w_px - w_px / 2.0
    y0_px = (cy - eff_h / 2.0) * h_px - h_px / 2.0
    y1_px = (cy + eff_h / 2.0) * h_px - h_px / 2.0

    xs: list[float] = []
    ys: list[float] = []
    for u, v in ((x0_px, y0_px), (x1_px, y0_px), (x1_px, y1_px), (x0_px, y1_px)):
        # 1. rotateY(tot_ry)
        rx1 = u * cos_y
        ry1 = v
        rz1 = -u * sin_y
        # 2. rotateX(tot_rx)
        rx2 = rx1
        ry2 = ry1 * cos_x - rz1 * sin_x
        rz2 = ry1 * sin_x + rz1 * cos_x
        # 3. scale(zoom) + translate3d(pan_x_px, pan_y_px, z_px)
        tx = rx2 * zoom + pan_x_px
        ty = ry2 * zoom + pan_y_px
        tz = rz2 + z_px
        # 4. perspective(1300px)
        w_div = max(0.2, 1.0 - tz / PERSPECTIVE_PX)
        sx = (w_px / 2.0 + tx / w_div) / w_px
        sy = (h_px / 2.0 + ty / w_div) / h_px
        xs.append(sx)
        ys.append(sy)

    return AABB(min(xs), min(ys), max(xs), max(ys))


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
        if layer.kind == "cursor":
            raw_p = min(1.0, max(0.0, (frame - start) / 22.0))
            prog = 1.0 - math.pow(1.0 - raw_p, 3.0)
        else:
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
        "node_graph",
        "line_chart",
        "terminal",
        "code_diff",
        "studio_window",
        "progress_steps",
        "pie_card",
        "cursor",
        "callout",
        "shimmer_text",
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
    bbox = project_25d_aabb(cx, cy, eff_w, eff_h, layer, scene, frame)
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


def scale_storyboard_duration(storyboard: StoryboardSpec, new_total_frames: int) -> StoryboardSpec:
    """Proportionally scales a multi-shot storyboard while preserving exact total_frames conservation."""
    if new_total_frames <= 0:
        raise ValueError("new_total_frames must be positive")
    if not storyboard.shots:
        raise ValueError("storyboard must contain at least one shot")

    out = copy.deepcopy(storyboard)
    cur_total = storyboard.total_frames
    ratio = new_total_frames / max(1, cur_total)

    # Scale transition overlap gently (clamped between 8 and 24 frames so cuts stay crisp)
    for idx, shot in enumerate(out.shots):
        if idx < len(out.shots) - 1 and shot.transition != "none":
            shot.transition_frames = max(8, min(24, round(shot.transition_frames * max(0.65, min(1.2, ratio)))))
        else:
            shot.transition_frames = 0

    overlap_sum = out.transition_overlap_frames
    required_raw_sum = new_total_frames + overlap_sum
    old_raw_sum = sum(s.scene.frames for s in storyboard.shots)

    allocated = [
        max(36, round(s.scene.frames * required_raw_sum / max(1, old_raw_sum)))
        for s in storyboard.shots
    ]
    diff = required_raw_sum - sum(allocated)
    if diff != 0:
        longest_idx = max(range(len(allocated)), key=lambda i: allocated[i])
        allocated[longest_idx] = max(36, allocated[longest_idx] + diff)

    for shot, target_frames in zip(out.shots, allocated):
        shot.scene = scale_scene_duration(shot.scene, target_frames)

    return out
