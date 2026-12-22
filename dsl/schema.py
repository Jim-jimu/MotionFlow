"""Canonical data structures (Scene JSON AST) for MotionFlow scenes."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

ALLOWED_LAYER_KINDS = (
    "skyline",
    "text",
    "train",
    "rect",
    "line",
    "badge",
    "icon",
    "metric",
    "chart",
    "ring",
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
    "motif_band",
    "poster_title",
    "viewfinder",
    "track_lanes",
    "stopwatch_dial",
    "timeline_editor",
    "filmstrip_stats",
)
ALLOWED_STYLES = (
    "classic",
    "vox",
    "onda",
    "bauhaus",
    "swiss",
    "blueprint",
    "keynote",
    "riso",
    "ink",
)
ALLOWED_ATMOS = (
    "none",
    "mesh",
    "shift",
    "grid",
    "stage3d",
    "bauhaus",
    "swiss",
    "blueprint",
    "keynote",
    "riso",
    "ink",
)
ALLOWED_TRANSITIONS = (
    "none",
    "blur",
    "depth-push",
    "glass-wipe",
    "zoom",
    "cross-fade",
    "wipe",
    "slide",
    "dip-to-color",
    "bauhaus-curtain",
    "bauhaus-lanes",
    "iris-circle",
    "swiss-knife",
    "blueprint-fig",
    "keynote-expand",
    "riso-roller",
    "ink-bloom",
)
ALLOWED_MOTION_PROPS = ("opacity", "scale", "x", "y")
ALLOWED_ICONS = (
    "battery",
    "cpu",
    "zap",
    "sparkles",
    "shield",
    "globe",
    "trending_up",
    "smartphone",
    "layers",
    "clock",
    "check",
    "wifi",
    "cloud",
    "rocket",
    "compass",
    "award",
    "bar_chart",
    "train",
    "building",
    "sun",
    "activity",
    "lock",
    "sliders",
    "play",
)
ALLOWED_SHAPES = ("none", "circle", "hex", "rounded", "ring")
DEFAULT_EDGE_ALLOWED_KINDS = frozenset({"skyline", "train", "line", "cursor", "motif_band"})


def _clean_float(val: float, digits: int = 4) -> float | int:
    rounded = round(float(val), digits)
    if rounded == int(rounded):
        return int(rounded)
    return rounded


@dataclass
class LayerSpec:
    id: str
    kind: str
    show: tuple[int, int]
    color: int = 1
    slot: str | None = None
    sub_slot: str | None = None
    text: str | None = None
    sub: str | None = None
    fade: tuple[int, int] | None = None
    fade_out: tuple[int, int] | None = None
    center: tuple[float, float] | None = None
    size: tuple[float, float] | None = None
    path: tuple[tuple[float, float], tuple[float, float]] | None = None
    font_px: int | None = None
    radius: int | None = None
    stroke: int | None = None
    alpha: float | None = None
    allow_edge: bool | None = None
    text_color: int | None = None
    icon: str | None = None
    shape: str | None = None
    data: list[float] | None = None
    val: float | None = None
    z: float | None = None
    tilt: tuple[float, float] | None = None

    def effective_allow_edge(self) -> bool:
        if self.allow_edge is not None:
            return self.allow_edge
        return self.kind in DEFAULT_EDGE_ALLOWED_KINDS

    def resolve_text(self, slots: dict[str, str] | None = None, default: str = "") -> str:
        if self.text is not None and self.text != "":
            return self.text
        if self.slot is not None:
            if slots and self.slot in slots:
                return slots[self.slot]
            return self.slot
        return default

    def resolve_sub(self, slots: dict[str, str] | None = None, default: str = "") -> str:
        if self.sub is not None and self.sub != "":
            return self.sub
        if self.sub_slot is not None:
            if slots and self.sub_slot in slots:
                return slots[self.sub_slot]
            return self.sub_slot
        return default

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> LayerSpec:
        show_raw = data["show"]
        fade_raw = data.get("fade")
        fade_out_raw = data.get("fadeOut") or data.get("fade_out")
        center_raw = data.get("center") or data.get("pos")
        size_raw = data.get("size")
        path_raw = data.get("path") or data.get("move")
        sub_slot_raw = data.get("subSlot") if "subSlot" in data else data.get("sub_slot")
        series_raw = data.get("data")
        tilt_raw = data.get("tilt")

        return cls(
            id=str(data["id"]),
            kind=str(data["kind"]),
            show=(int(show_raw[0]), int(show_raw[1])),
            color=int(data.get("color", 1)),
            slot=str(data["slot"]) if data.get("slot") is not None else None,
            sub_slot=str(sub_slot_raw) if sub_slot_raw is not None else None,
            text=str(data["text"]) if data.get("text") is not None else None,
            sub=str(data["sub"]) if data.get("sub") is not None else None,
            fade=(int(fade_raw[0]), int(fade_raw[1])) if fade_raw is not None else None,
            fade_out=(int(fade_out_raw[0]), int(fade_out_raw[1])) if fade_out_raw is not None else None,
            center=(float(center_raw[0]), float(center_raw[1])) if center_raw is not None else None,
            size=(float(size_raw[0]), float(size_raw[1])) if size_raw is not None else None,
            path=(
                (float(path_raw[0][0]), float(path_raw[0][1])),
                (float(path_raw[1][0]), float(path_raw[1][1])),
            )
            if path_raw is not None
            else None,
            font_px=int(data["fontPx"]) if "fontPx" in data and data["fontPx"] is not None else (
                int(data["font_px"]) if "font_px" in data and data["font_px"] is not None else None
            ),
            radius=int(data["radius"]) if data.get("radius") is not None else None,
            stroke=int(data["stroke"]) if data.get("stroke") is not None else None,
            alpha=float(data["alpha"]) if data.get("alpha") is not None else None,
            allow_edge=bool(data["allowEdge"]) if "allowEdge" in data and data["allowEdge"] is not None else (
                bool(data["allow_edge"]) if "allow_edge" in data and data["allow_edge"] is not None else None
            ),
            text_color=int(data["textColor"]) if "textColor" in data and data["textColor"] is not None else (
                int(data["text_color"]) if "text_color" in data and data["text_color"] is not None else None
            ),
            icon=str(data["icon"]) if data.get("icon") is not None else None,
            shape=str(data["shape"]) if data.get("shape") is not None else None,
            data=[float(x) for x in series_raw] if series_raw is not None else None,
            val=float(data["val"]) if data.get("val") is not None else None,
            z=float(data["z"]) if data.get("z") is not None else None,
            tilt=(float(tilt_raw[0]), float(tilt_raw[1])) if tilt_raw is not None else None,
        )

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "id": self.id,
            "kind": self.kind,
            "show": [self.show[0], self.show[1]],
        }
        if self.text is not None:
            out["text"] = self.text
        if self.sub is not None:
            out["sub"] = self.sub
        if self.slot is not None:
            out["slot"] = self.slot
        if self.sub_slot is not None:
            out["subSlot"] = self.sub_slot
        if self.icon is not None:
            out["icon"] = self.icon
        if self.shape is not None:
            out["shape"] = self.shape
        if self.data is not None:
            out["data"] = [_clean_float(v) for v in self.data]
        if self.val is not None:
            out["val"] = _clean_float(self.val)
        if self.z is not None:
            out["z"] = _clean_float(self.z)
        if self.tilt is not None:
            out["tilt"] = [_clean_float(self.tilt[0]), _clean_float(self.tilt[1])]
        if self.fade is not None:
            out["fade"] = [self.fade[0], self.fade[1]]
        if self.fade_out is not None:
            out["fadeOut"] = [self.fade_out[0], self.fade_out[1]]
        if self.center is not None:
            out["center"] = [_clean_float(self.center[0]), _clean_float(self.center[1])]
        if self.size is not None:
            out["size"] = [_clean_float(self.size[0]), _clean_float(self.size[1])]
        if self.path is not None:
            out["path"] = [
                [_clean_float(self.path[0][0]), _clean_float(self.path[0][1])],
                [_clean_float(self.path[1][0]), _clean_float(self.path[1][1])],
            ]
        if self.font_px is not None:
            out["fontPx"] = self.font_px
        if self.radius is not None:
            out["radius"] = self.radius
        if self.stroke is not None:
            out["stroke"] = self.stroke
        if self.alpha is not None:
            out["alpha"] = _clean_float(self.alpha)
        if self.allow_edge is not None:
            out["allowEdge"] = self.allow_edge
        out["color"] = self.color
        if self.text_color is not None:
            out["textColor"] = self.text_color
        return out


@dataclass
class SpringSpec:
    target: str
    prop: str
    from_val: float
    to_val: float
    at: int = 0
    stiffness: float = 140.0
    damping: float = 18.0
    mass: float = 1.0

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> SpringSpec:
        return cls(
            target=str(data["target"]),
            prop=str(data.get("prop") or data["property"]),
            from_val=float(data["from"] if "from" in data else data["from_val"]),
            to_val=float(data["to"] if "to" in data else data["to_val"]),
            at=int(data.get("at", 0)),
            stiffness=float(data.get("stiffness", 140.0)),
            damping=float(data.get("damping", 18.0)),
            mass=float(data.get("mass", 1.0)),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "target": self.target,
            "prop": self.prop,
            "from": _clean_float(self.from_val),
            "to": _clean_float(self.to_val),
            "at": self.at,
            "stiffness": _clean_float(self.stiffness),
            "damping": _clean_float(self.damping),
            "mass": _clean_float(self.mass),
        }


@dataclass
class KeyframeSpec:
    target: str
    prop: str
    frames: list[int]
    values: list[float]

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> KeyframeSpec:
        return cls(
            target=str(data["target"]),
            prop=str(data.get("prop") or data["property"]),
            frames=[int(f) for f in data["frames"]],
            values=[float(v) for v in data["values"]],
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "target": self.target,
            "prop": self.prop,
            "frames": list(self.frames),
            "values": [_clean_float(v) for v in self.values],
        }


@dataclass
class ChecksSpec:
    min_readable_frames: int = 60
    no_overlap: list[tuple[str, str]] = field(default_factory=list)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> ChecksSpec:
        if not data:
            return cls()
        pairs = [
            (str(pair[0]), str(pair[1]))
            for pair in data.get("noOverlap", data.get("no_overlap", []))
        ]
        return cls(
            min_readable_frames=int(data.get("minReadableFrames", data.get("min_readable_frames", 60))),
            no_overlap=pairs,
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "minReadableFrames": self.min_readable_frames,
            "noOverlap": [[a, b] for a, b in self.no_overlap],
        }


@dataclass
class CameraSpec:
    zoom: tuple[float, float] = (1.0, 1.0)
    rx: tuple[float, float] = (0.0, 0.0)
    ry: tuple[float, float] = (0.0, 0.0)
    pan: tuple[tuple[float, float], tuple[float, float]] = ((0.0, 0.0), (0.0, 0.0))

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CameraSpec:
        zoom_raw = data.get("zoom", [1.0, 1.0])
        rx_raw = data.get("rx", [0.0, 0.0])
        ry_raw = data.get("ry", [0.0, 0.0])
        pan_raw = data.get("pan", [[0.0, 0.0], [0.0, 0.0]])
        return cls(
            zoom=(float(zoom_raw[0]), float(zoom_raw[1])),
            rx=(float(rx_raw[0]), float(rx_raw[1])),
            ry=(float(ry_raw[0]), float(ry_raw[1])),
            pan=(
                (float(pan_raw[0][0]), float(pan_raw[0][1])),
                (float(pan_raw[1][0]), float(pan_raw[1][1])),
            ),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "zoom": [_clean_float(self.zoom[0]), _clean_float(self.zoom[1])],
            "rx": [_clean_float(self.rx[0]), _clean_float(self.rx[1])],
            "ry": [_clean_float(self.ry[0]), _clean_float(self.ry[1])],
            "pan": [
                [_clean_float(self.pan[0][0]), _clean_float(self.pan[0][1])],
                [_clean_float(self.pan[1][0]), _clean_float(self.pan[1][1])],
            ],
        }


@dataclass
class SceneSpec:
    fps: int = 30
    frames: int = 180
    size: tuple[int, int] = (1920, 1080)
    safe: float = 0.05
    palette: list[str] = field(default_factory=lambda: ["#081F47", "#408AEF", "#B6F7FF", "#FFFFFF"])
    slots: dict[str, str] = field(default_factory=dict)
    layers: list[LayerSpec] = field(default_factory=list)
    springs: list[SpringSpec] = field(default_factory=list)
    keyframes: list[KeyframeSpec] = field(default_factory=list)
    checks: ChecksSpec = field(default_factory=ChecksSpec)
    theme: str | None = None
    style: str | None = None
    atmo: str | None = None
    cam: CameraSpec | None = None

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> SceneSpec:
        size_raw = data.get("size", [1920, 1080])
        cam_raw = data.get("cam")
        return cls(
            fps=int(data.get("fps", 30)),
            frames=int(data["frames"]),
            size=(int(size_raw[0]), int(size_raw[1])),
            safe=float(data.get("safe", 0.05)),
            palette=[str(c).upper() for c in data.get("palette", [])],
            slots={str(k): str(v) for k, v in data.get("slots", {}).items()},
            layers=[LayerSpec.from_dict(item) for item in data.get("layers", [])],
            springs=[SpringSpec.from_dict(item) for item in data.get("springs", [])],
            keyframes=[KeyframeSpec.from_dict(item) for item in data.get("keyframes", [])],
            checks=ChecksSpec.from_dict(data.get("checks")),
            theme=str(data["theme"]) if data.get("theme") is not None else None,
            style=str(data["style"]) if data.get("style") is not None else None,
            atmo=str(data["atmo"]) if data.get("atmo") is not None else None,
            cam=CameraSpec.from_dict(cam_raw) if cam_raw is not None else None,
        )

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "fps": self.fps,
            "frames": self.frames,
            "size": [self.size[0], self.size[1]],
            "safe": _clean_float(self.safe),
        }
        if self.theme is not None:
            out["theme"] = self.theme
        if self.style is not None:
            out["style"] = self.style
        if self.atmo is not None:
            out["atmo"] = self.atmo
        if self.cam is not None:
            out["cam"] = self.cam.to_dict()
        out["palette"] = list(self.palette)
        out["slots"] = dict(self.slots)
        out["layers"] = [layer.to_dict() for layer in self.layers]
        if self.springs:
            out["springs"] = [sp.to_dict() for sp in self.springs]
        if self.keyframes:
            out["keyframes"] = [kf.to_dict() for kf in self.keyframes]
        out["checks"] = self.checks.to_dict()
        return out


@dataclass
class ShotSpec:
    id: str
    scene: SceneSpec
    title: str | None = None
    transition: str = "blur"
    transition_frames: int = 18

    def effective_transition_frames(self, is_last: bool = False) -> int:
        if is_last or self.transition == "none":
            return 0
        return max(0, int(self.transition_frames))

    @classmethod
    def from_dict(
        cls,
        data: dict[str, Any],
        default_fps: int = 30,
        default_size: tuple[int, int] = (1920, 1080),
        default_palette: list[str] | None = None,
        default_style: str | None = None,
    ) -> ShotSpec:
        raw_scene = dict(data["scene"])
        raw_scene.setdefault("fps", default_fps)
        raw_scene.setdefault("size", [default_size[0], default_size[1]])
        if default_palette and "palette" not in raw_scene:
            raw_scene["palette"] = list(default_palette)
        if default_style and "style" not in raw_scene:
            raw_scene["style"] = default_style
        t_frames = data.get("transitionFrames", data.get("transition_frames", 18))
        return cls(
            id=str(data["id"]),
            scene=SceneSpec.from_dict(raw_scene),
            title=str(data["title"]) if data.get("title") is not None else None,
            transition=str(data.get("transition", "blur")),
            transition_frames=int(t_frames),
        )

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "id": self.id,
        }
        if self.title is not None:
            out["title"] = self.title
        out["transition"] = self.transition
        out["transitionFrames"] = self.transition_frames
        out["scene"] = self.scene.to_dict()
        return out


@dataclass
class StoryboardSpec:
    fps: int = 30
    size: tuple[int, int] = (1920, 1080)
    title: str | None = None
    theme: str | None = None
    style: str = "onda"
    palette: list[str] = field(default_factory=lambda: ["#08080A", "#D96B82", "#F2F2F4", "#8E8E98"])
    shots: list[ShotSpec] = field(default_factory=list)

    @property
    def transition_overlap_frames(self) -> int:
        if len(self.shots) <= 1:
            return 0
        return sum(
            shot.effective_transition_frames(is_last=(idx == len(self.shots) - 1))
            for idx, shot in enumerate(self.shots)
        )

    @property
    def total_frames(self) -> int:
        if not self.shots:
            return 0
        raw_sum = sum(shot.scene.frames for shot in self.shots)
        return max(1, raw_sum - self.transition_overlap_frames)

    @property
    def duration_sec(self) -> float:
        return round(self.total_frames / max(1, self.fps), 3)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> StoryboardSpec:
        fps = int(data.get("fps", 30))
        size_raw = data.get("size", [1920, 1080])
        size = (int(size_raw[0]), int(size_raw[1]))
        palette = [str(c).upper() for c in data.get("palette", ["#08080A", "#D96B82", "#F2F2F4", "#8E8E98"])]
        style = str(data.get("style", "onda"))
        shots = [
            ShotSpec.from_dict(
                item,
                default_fps=fps,
                default_size=size,
                default_palette=palette,
                default_style=style,
            )
            for item in data.get("shots", [])
        ]
        return cls(
            fps=fps,
            size=size,
            title=str(data["title"]) if data.get("title") is not None else None,
            theme=str(data["theme"]) if data.get("theme") is not None else None,
            style=style,
            palette=palette,
            shots=shots,
        )

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "fps": self.fps,
            "size": [self.size[0], self.size[1]],
            "totalFrames": self.total_frames,
            "durationSec": self.duration_sec,
        }
        if self.title is not None:
            out["title"] = self.title
        if self.theme is not None:
            out["theme"] = self.theme
        out["style"] = self.style
        out["palette"] = list(self.palette)
        out["shots"] = [shot.to_dict() for shot in self.shots]
        return out
