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
)
ALLOWED_ATMOS = ("none", "mesh", "shift", "grid")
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
DEFAULT_EDGE_ALLOWED_KINDS = frozenset({"skyline", "train", "line"})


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

    def effective_allow_edge(self) -> bool:
        if self.allow_edge is not None:
            return self.allow_edge
        return self.kind in DEFAULT_EDGE_ALLOWED_KINDS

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

        return cls(
            id=str(data["id"]),
            kind=str(data["kind"]),
            show=(int(show_raw[0]), int(show_raw[1])),
            color=int(data.get("color", 1)),
            slot=str(data["slot"]) if data.get("slot") is not None else None,
            sub_slot=str(sub_slot_raw) if sub_slot_raw is not None else None,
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
        )

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "id": self.id,
            "kind": self.kind,
            "show": [self.show[0], self.show[1]],
        }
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

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> SceneSpec:
        size_raw = data.get("size", [1920, 1080])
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
        out["palette"] = list(self.palette)
        out["slots"] = dict(self.slots)
        out["layers"] = [layer.to_dict() for layer in self.layers]
        if self.springs:
            out["springs"] = [sp.to_dict() for sp in self.springs]
        if self.keyframes:
            out["keyframes"] = [kf.to_dict() for kf in self.keyframes]
        out["checks"] = self.checks.to_dict()
        return out
