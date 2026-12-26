"""Unified spatiotemporal & semantic constraint validator for MotionFlow scenes.

Categorizes every violation into the benchmark failure buckets from `实验记录模板.md`:
- `syntax`:       parse failure, unknown kind/prop/icon/shape, duplicate ID, broken target/palette/slot ref
- `semantic`:     missing required text/number slot (`slots` key unused or empty)
- `temporal`:     frame interval out of `[0, frames]`, `start >= end`, insufficient readable duration
- `spatial`:      out-of-safe-area (`safe` margin violation) or forbidden layer AABB overlap
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .kinematics import evaluate_scene_frames
from .parser import DSLSyntaxError, HEX_COLOR_RE, parse_mfdsl
from .schema import (
    ALLOWED_ATMOS,
    ALLOWED_ICONS,
    ALLOWED_LAYER_KINDS,
    ALLOWED_MOTION_PROPS,
    ALLOWED_SHAPES,
    ALLOWED_STYLES,
    ALLOWED_TRANSITIONS,
    SceneSpec,
    StoryboardSpec,
)

TEXT_BEARING_KINDS = frozenset(
    {
        "text",
        "badge",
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
        "callout",
        "shimmer_text",
        "poster_title",
        "viewfinder",
        "track_lanes",
        "stopwatch_dial",
        "timeline_editor",
        "filmstrip_stats",
        "kinetic_flip",
        "process_flow",
        "layer_explode",
        "split_vs",
        "handscroll_stage",
    }
)
INTRINSIC_REVEAL_FRAMES: dict[str, int] = {
    "pulse_pill": 12,
    "callout": 14,
    "shimmer_text": 14,
    "poster_title": 14,
    "viewfinder": 14,
    "stopwatch_dial": 16,
    "blur_text": 18,
    "pie_card": 18,
    "track_lanes": 18,
    "timeline_editor": 18,
    "filmstrip_stats": 18,
    "kinetic_flip": 18,
    "handscroll_stage": 18,
    "lower_third": 20,
    "spotlight_card": 20,
    "studio_window": 20,
    "progress_steps": 20,
    "process_flow": 20,
    "layer_explode": 20,
    "split_vs": 20,
    "code_block": 22,
    "code_diff": 22,
    "terminal": 22,
    "node_graph": 22,
    "line_chart": 24,
    "bento_grid": 24,
    "title_card": 24,
    "onda_chart": 28,
    "stat_card": 28,
}


@dataclass
class ValidationIssue:
    category: str  # "syntax" | "semantic" | "temporal" | "spatial"
    code: str
    message: str
    first_frame: int | None = None
    frame_count: int | None = None
    layers: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "category": self.category,
            "code": self.code,
            "message": self.message,
        }
        if self.first_frame is not None:
            out["firstFrame"] = self.first_frame
        if self.frame_count is not None:
            out["frameCount"] = self.frame_count
        if self.layers:
            out["layers"] = self.layers
        return out


@dataclass
class ValidationReport:
    valid: bool
    issues: list[ValidationIssue] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)

    @property
    def failed_categories(self) -> set[str]:
        return {issue.category for issue in self.issues}

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "failedCategories": sorted(self.failed_categories),
            "issueCount": len(self.issues),
            "issues": [i.to_dict() for i in self.issues],
            "metrics": self.metrics,
        }


def validate_scene(
    scene: SceneSpec,
    required_slots: set[str] | list[str] | None = None,
    required_entities: set[str] | list[str] | None = None,
) -> ValidationReport:
    """Runs static + frame-by-frame spatiotemporal verification on a `SceneSpec`."""
    issues: list[ValidationIssue] = []

    # 1. Scene-level checks
    if scene.fps <= 0 or scene.fps > 120:
        issues.append(ValidationIssue("syntax", "INVALID_FPS", f"Invalid fps={scene.fps}"))
    if scene.frames <= 0 or scene.frames > 3600:
        issues.append(ValidationIssue("temporal", "INVALID_TOTAL_FRAMES", f"Invalid frames={scene.frames}"))
    if scene.size[0] <= 0 or scene.size[1] <= 0:
        issues.append(ValidationIssue("syntax", "INVALID_CANVAS_SIZE", f"Invalid canvas size={scene.size}"))
    if not (0.0 <= scene.safe < 0.4):
        issues.append(ValidationIssue("syntax", "INVALID_SAFE_MARGIN", f"Invalid safe margin={scene.safe}"))
    if scene.style is not None and scene.style not in ALLOWED_STYLES:
        issues.append(ValidationIssue("syntax", "UNKNOWN_STYLE", f"Unknown scene style={scene.style!r}"))
    if scene.atmo is not None and scene.atmo not in ALLOWED_ATMOS:
        issues.append(ValidationIssue("syntax", "UNKNOWN_ATMO", f"Unknown scene atmo={scene.atmo!r}"))
    if scene.cam is not None:
        if not (0.5 <= scene.cam.zoom[0] <= 1.8 and 0.5 <= scene.cam.zoom[1] <= 1.8):
            issues.append(ValidationIssue("spatial", "INVALID_CAMERA_ZOOM", f"Camera zoom={scene.cam.zoom} outside [0.5, 1.8]"))
        if any(abs(a) > 35.0 for a in (*scene.cam.rx, *scene.cam.ry)):
            issues.append(ValidationIssue("spatial", "INVALID_CAMERA_TILT", f"Camera rx/ry exceeds 35 deg safe perspective limit"))

    if not scene.palette:
        issues.append(ValidationIssue("syntax", "EMPTY_PALETTE", "Palette cannot be empty"))
    for idx, color in enumerate(scene.palette):
        if not HEX_COLOR_RE.match(color):
            issues.append(ValidationIssue("syntax", "INVALID_HEX_COLOR", f"Palette[{idx}]={color!r} is not #RRGGBB"))

    if not scene.layers:
        issues.append(ValidationIssue("syntax", "NO_LAYERS", "Scene must contain at least one layer"))

    # 2. Layer static & reference checks
    seen_ids: set[str] = set()
    used_slots: set[str] = set()
    palette_len = len(scene.palette)

    def check_interval(iv: tuple[int, int], label: str, lid: str) -> None:
        s, e = iv
        if s >= e:
            issues.append(
                ValidationIssue(
                    "temporal",
                    "INVALID_INTERVAL",
                    f"Layer '{lid}' {label}={iv} must satisfy start < end",
                    layers=[lid],
                )
            )
        if s < 0 or e > scene.frames:
            issues.append(
                ValidationIssue(
                    "temporal",
                    "TIME_OUT_OF_BOUNDS",
                    f"Layer '{lid}' {label}={iv} exceeds scene frame bounds [0, {scene.frames}]",
                    first_frame=max(0, min(s, scene.frames)),
                    layers=[lid],
                )
            )

    for layer in scene.layers:
        if layer.id in seen_ids:
            issues.append(
                ValidationIssue("syntax", "DUPLICATE_LAYER_ID", f"Duplicate layer id '{layer.id}'", layers=[layer.id])
            )
        seen_ids.add(layer.id)

        if layer.kind not in ALLOWED_LAYER_KINDS:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "UNKNOWN_LAYER_KIND",
                    f"Layer '{layer.id}' has unknown kind '{layer.kind}'",
                    layers=[layer.id],
                )
            )

        if palette_len > 0 and not (0 <= layer.color < palette_len):
            issues.append(
                ValidationIssue(
                    "syntax",
                    "INVALID_PALETTE_INDEX",
                    f"Layer '{layer.id}' color={layer.color} out of range [0, {palette_len - 1}]",
                    layers=[layer.id],
                )
            )
        if layer.text_color is not None and palette_len > 0 and not (0 <= layer.text_color < palette_len):
            issues.append(
                ValidationIssue(
                    "syntax",
                    "INVALID_PALETTE_INDEX",
                    f"Layer '{layer.id}' text_color={layer.text_color} out of range [0, {palette_len - 1}]",
                    layers=[layer.id],
                )
            )

        if layer.icon is not None and layer.icon not in ALLOWED_ICONS:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "UNKNOWN_ICON_NAME",
                    f"Layer '{layer.id}' uses unsupported icon '{layer.icon}'",
                    layers=[layer.id],
                )
            )
        if layer.shape is not None and layer.shape not in ALLOWED_SHAPES:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "UNKNOWN_SHAPE_NAME",
                    f"Layer '{layer.id}' uses unsupported shape '{layer.shape}'",
                    layers=[layer.id],
                )
            )

        if (
            bool(scene.slots)
            and layer.kind
            in (
                "text",
                "metric",
                "blur_text",
                "shimmer_text",
                "title_card",
                "bento_grid",
                "code_block",
                "code_diff",
                "terminal",
                "studio_window",
                "progress_steps",
                "callout",
                "spotlight_card",
                "lower_third",
                "poster_title",
                "track_lanes",
                "timeline_editor",
                "filmstrip_stats",
                "kinetic_flip",
                "process_flow",
                "layer_explode",
                "split_vs",
                "handscroll_stage",
            )
            and not (layer.slot or (layer.text and layer.text.strip()))
        ):
            issues.append(
                ValidationIssue(
                    "syntax",
                    "TEXT_MISSING_SLOT",
                    f"Layer '{layer.id}' (kind={layer.kind}) must specify inline 'text' or bind a primary 'slot'",
                    layers=[layer.id],
                )
            )
        if layer.kind == "icon" and not layer.icon:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "ICON_MISSING_NAME",
                    f"Icon layer '{layer.id}' must specify 'icon=<name>'",
                    layers=[layer.id],
                )
            )
        if layer.kind in ("chart", "onda_chart", "line_chart"):
            if not layer.data or len(layer.data) < 2 or len(layer.data) > 12:
                issues.append(
                    ValidationIssue(
                        "syntax",
                        "INVALID_CHART_DATA",
                        f"Chart layer '{layer.id}' requires 2..12 numeric values in 'data'",
                        layers=[layer.id],
                    )
                )
        if layer.kind == "ring":
            if layer.val is not None and not (0.0 <= layer.val <= 100.0):
                issues.append(
                    ValidationIssue(
                        "syntax",
                        "INVALID_RING_VALUE",
                        f"Ring layer '{layer.id}' val={layer.val} must lie in [0, 100]",
                        layers=[layer.id],
                    )
                )

        for attr_name, slot_key in (("slot", layer.slot), ("sub_slot", layer.sub_slot)):
            if slot_key is not None:
                if slot_key not in scene.slots or not scene.slots[slot_key].strip():
                    issues.append(
                        ValidationIssue(
                            "syntax",
                            "INVALID_SLOT_REF",
                            f"Layer '{layer.id}' {attr_name} references undefined or empty slot '{slot_key}'",
                            layers=[layer.id],
                        )
                    )
                else:
                    used_slots.add(slot_key)

        check_interval(layer.show, "show", layer.id)
        if layer.fade is not None:
            check_interval(layer.fade, "fade", layer.id)
            if layer.fade[0] < layer.show[0] or layer.fade[1] > layer.show[1]:
                issues.append(
                    ValidationIssue(
                        "temporal",
                        "FADE_OUTSIDE_SHOW",
                        f"Layer '{layer.id}' fade={layer.fade} lies outside show={layer.show}",
                        layers=[layer.id],
                    )
                )
        if layer.fade_out is not None:
            check_interval(layer.fade_out, "fade_out", layer.id)
            if layer.fade_out[0] < layer.show[0] or layer.fade_out[1] > layer.show[1]:
                issues.append(
                    ValidationIssue(
                        "temporal",
                        "FADE_OUTSIDE_SHOW",
                        f"Layer '{layer.id}' fade_out={layer.fade_out} lies outside show={layer.show}",
                        layers=[layer.id],
                    )
                )

    # 3. Springs & Keyframes reference & temporal checks
    for sp in scene.springs:
        if sp.target not in seen_ids:
            issues.append(
                ValidationIssue("syntax", "UNKNOWN_TARGET", f"Spring targets unknown layer '{sp.target}'")
            )
        if sp.prop not in ALLOWED_MOTION_PROPS:
            issues.append(
                ValidationIssue("syntax", "UNKNOWN_MOTION_PROP", f"Spring uses unknown prop '{sp.prop}'")
            )
        if sp.at < 0 or sp.at >= scene.frames:
            issues.append(
                ValidationIssue(
                    "temporal",
                    "TIME_OUT_OF_BOUNDS",
                    f"Spring on '{sp.target}' starts at={sp.at} outside [0, {scene.frames - 1}]",
                    first_frame=max(0, sp.at),
                    layers=[sp.target],
                )
            )

    for kf in scene.keyframes:
        if kf.target not in seen_ids:
            issues.append(
                ValidationIssue("syntax", "UNKNOWN_TARGET", f"Keyframe targets unknown layer '{kf.target}'")
            )
        if kf.prop not in ALLOWED_MOTION_PROPS:
            issues.append(
                ValidationIssue("syntax", "UNKNOWN_MOTION_PROP", f"Keyframe uses unknown prop '{kf.prop}'")
            )
        if any(kf.frames[i] > kf.frames[i + 1] for i in range(len(kf.frames) - 1)):
            issues.append(
                ValidationIssue(
                    "temporal",
                    "NON_MONOTONIC_KEYFRAMES",
                    f"Keyframe frames on '{kf.target}' must be non-decreasing: {kf.frames}",
                    layers=[kf.target],
                )
            )
        if kf.frames[0] < 0 or kf.frames[-1] > scene.frames:
            issues.append(
                ValidationIssue(
                    "temporal",
                    "TIME_OUT_OF_BOUNDS",
                    f"Keyframe frames {kf.frames} on '{kf.target}' exceed [0, {scene.frames}]",
                    layers=[kf.target],
                )
            )

    for a, b in scene.checks.no_overlap:
        if a not in seen_ids or b not in seen_ids:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "UNKNOWN_CHECK_LAYER",
                    f"no_overlap pair ({a!r}, {b!r}) references unknown layer ID",
                    layers=[x for x in (a, b) if x not in seen_ids],
                )
            )

    # 4. Semantic content & prompt entity fidelity checks
    req_slots = set(required_slots) if required_slots is not None else set(scene.slots.keys())
    for sid in sorted(req_slots):
        if sid not in used_slots:
            issues.append(
                ValidationIssue(
                    "semantic",
                    "REQUIRED_SLOT_MISSING",
                    f"Required content slot '{sid}' ({scene.slots.get(sid, '')!r}) is not displayed by any layer",
                )
            )

    if not scene.slots:
        numeric_value_kinds = {"metric", "ring", "stat_card", "stopwatch_dial", "viewfinder"}
        for lyr in scene.layers:
            if lyr.kind in TEXT_BEARING_KINDS and lyr.slot is None and lyr.sub_slot is None:
                has_txt = bool((lyr.text and lyr.text.strip()) or (lyr.sub and lyr.sub.strip()))
                if lyr.kind in numeric_value_kinds:
                    if not has_txt and lyr.val is None:
                        issues.append(
                            ValidationIssue(
                                "semantic",
                                "EMPTY_LAYER_CONTENT",
                                f"Layer '{lyr.id}' ({lyr.kind}) requires inline text/sub or numeric val",
                                layers=[lyr.id],
                            )
                        )
                elif not (lyr.text and lyr.text.strip()):
                    issues.append(
                        ValidationIssue(
                            "semantic",
                            "EMPTY_LAYER_TEXT",
                            f"Text-bearing layer '{lyr.id}' ({lyr.kind}) is missing inline text=\"...\"",
                            layers=[lyr.id],
                        )
                    )

    if required_entities:
        corpus_parts: list[str] = []
        for lyr in scene.layers:
            t_res = lyr.resolve_text(scene.slots, "")
            s_res = lyr.resolve_sub(scene.slots, "")
            if t_res:
                corpus_parts.append(t_res)
            if s_res:
                corpus_parts.append(s_res)
            if lyr.val is not None:
                iv = int(lyr.val) if float(lyr.val).is_integer() else lyr.val
                corpus_parts.append(str(iv))
            if lyr.data:
                corpus_parts.extend(str(int(x) if float(x).is_integer() else x) for x in lyr.data)
        corpus_norm = " ".join(corpus_parts).lower()
        for ent in sorted({e.strip() for e in required_entities if e and e.strip()}):
            if ent.lower() not in corpus_norm:
                issues.append(
                    ValidationIssue(
                        "semantic",
                        "REQUIRED_ENTITY_MISSING",
                        f"Required prompt entity '{ent}' is not displayed by any layer",
                    )
                )

    if scene.frames <= 0 or scene.frames > 3600 or not scene.layers:
        return ValidationReport(valid=len(issues) == 0, issues=issues)

    # 5. Frame-by-frame simulation: Safe Area, Readable Duration, and Forbidden Overlaps
    timeline = evaluate_scene_frames(scene)
    safe_min = scene.safe
    safe_max = 1.0 - scene.safe
    eps = 1e-5

    readable_counts: dict[str, int] = {}
    safe_violating_frames: dict[str, list[int]] = {layer.id: [] for layer in scene.layers}

    for layer in scene.layers:
        allow_edge = layer.effective_allow_edge()
        has_bound_text = layer.kind in TEXT_BEARING_KINDS and bool(
            layer.text or layer.sub or layer.slot is not None or layer.sub_slot is not None
        )
        if has_bound_text:
            readable_counts[layer.id] = 0
        intrinsic_settle_frame = layer.show[0] + INTRINSIC_REVEAL_FRAMES.get(layer.kind, 0)

        for f in range(scene.frames):
            st = timeline[f][layer.id]
            if not st.visible:
                continue

            in_safe = (
                st.bbox.x_min >= safe_min - eps
                and st.bbox.x_max <= safe_max + eps
                and st.bbox.y_min >= safe_min - eps
                and st.bbox.y_max <= safe_max + eps
            )

            if not allow_edge and not in_safe:
                safe_violating_frames[layer.id].append(f)

            if has_bound_text and f >= intrinsic_settle_frame and st.opacity >= 0.99 and st.scale >= 0.80 and in_safe:
                readable_counts[layer.id] += 1

    for layer in scene.layers:
        v_frames = safe_violating_frames[layer.id]
        if v_frames:
            first_f = v_frames[0]
            b = timeline[first_f][layer.id].bbox
            issues.append(
                ValidationIssue(
                    "spatial",
                    "SAFE_AREA_VIOLATION",
                    (
                        f"Layer '{layer.id}' exceeds {scene.safe * 100:.1f}% safe zone [{safe_min:.3f}, {safe_max:.3f}] "
                        f"starting at frame {first_f} (bbox=[{b.x_min:.3f}, {b.y_min:.3f}, {b.x_max:.3f}, {b.y_max:.3f}])"
                    ),
                    first_frame=first_f,
                    frame_count=len(v_frames),
                    layers=[layer.id],
                )
            )

    min_req = scene.checks.min_readable_frames
    for lid, r_count in readable_counts.items():
        if r_count < min_req:
            issues.append(
                ValidationIssue(
                    "temporal",
                    "READABLE_DURATION_TOO_SHORT",
                    f"Layer '{lid}' is clearly readable for only {r_count} frames (required >= {min_req})",
                    frame_count=r_count,
                    layers=[lid],
                )
            )

    # Combine explicit no_overlap pairs + automatic foreground card/text anti-collision
    pairs_to_check: list[tuple[str, str]] = []
    seen_pairs: set[tuple[str, str]] = set()
    for a, b in scene.checks.no_overlap:
        if a in seen_ids and b in seen_ids and a != b:
            key = (min(a, b), max(a, b))
            if key not in seen_pairs:
                seen_pairs.add(key)
                pairs_to_check.append((a, b))

    auto_non_overlapping = [
        layer.id
        for layer in scene.layers
        if layer.kind in TEXT_BEARING_KINDS or layer.kind == "icon"
    ]
    for i in range(len(auto_non_overlapping)):
        for j in range(i + 1, len(auto_non_overlapping)):
            a, b = auto_non_overlapping[i], auto_non_overlapping[j]
            key = (min(a, b), max(a, b))
            if key not in seen_pairs:
                seen_pairs.add(key)
                pairs_to_check.append((a, b))

    overlap_frames_by_pair: dict[tuple[str, str], list[int]] = {}
    for a, b in pairs_to_check:
        colliding: list[int] = []
        for f in range(scene.frames):
            sa = timeline[f][a]
            sb = timeline[f][b]
            # Allows smooth cross-dissolves where outgoing & incoming beats never simultaneously exceed 0.55 opacity
            if sa.visible and sb.visible and sa.opacity > 0.55 and sb.opacity > 0.55 and sa.bbox.intersects(sb.bbox):
                colliding.append(f)
        if colliding:
            overlap_frames_by_pair[(a, b)] = colliding
            first_f = colliding[0]
            inter = timeline[first_f][a].bbox.intersection(timeline[first_f][b].bbox)
            inter_str = (
                f"[{inter.x_min:.3f}, {inter.y_min:.3f}, {inter.x_max:.3f}, {inter.y_max:.3f}]"
                if inter
                else "overlap"
            )
            issues.append(
                ValidationIssue(
                    "spatial",
                    "FORBIDDEN_OVERLAP",
                    (
                        f"Layers '{a}' and '{b}' overlap on {len(colliding)} frames "
                        f"(first at frame {first_f}, intersection={inter_str})"
                    ),
                    first_frame=first_f,
                    frame_count=len(colliding),
                    layers=[a, b],
                )
            )

    metrics = {
        "totalFrames": scene.frames,
        "durationSec": round(scene.frames / max(1, scene.fps), 3),
        "layerCount": len(scene.layers),
        "readableFramesByLayer": readable_counts,
        "collidingFrameCount": sum(len(v) for v in overlap_frames_by_pair.values()),
    }
    return ValidationReport(valid=len(issues) == 0, issues=issues, metrics=metrics)


def validate_mfdsl(
    dsl_text: str,
    slots: dict[str, str] | None = None,
    required_slots: set[str] | list[str] | None = None,
    required_entities: set[str] | list[str] | None = None,
) -> tuple[SceneSpec | None, ValidationReport]:
    """Parses and validates a raw `MF-DSL` string in one step (never raises on bad model output)."""
    try:
        scene = parse_mfdsl(dsl_text, slots=slots)
    except DSLSyntaxError as exc:
        issue = ValidationIssue(
            category="syntax",
            code="SYNTAX_ERROR",
            message=str(exc),
        )
        return None, ValidationReport(valid=False, issues=[issue])
    return scene, validate_scene(scene, required_slots=required_slots, required_entities=required_entities)


def validate_storyboard(storyboard: StoryboardSpec) -> ValidationReport:
    """Validates a multi-shot `StoryboardSpec` (global timing/transitions + per-shot spatiotemporal checks)."""
    issues: list[ValidationIssue] = []

    if storyboard.fps <= 0 or storyboard.fps > 120:
        issues.append(ValidationIssue("syntax", "INVALID_FPS", f"Invalid storyboard fps={storyboard.fps}"))
    if not storyboard.shots:
        issues.append(ValidationIssue("syntax", "NO_SHOTS", "Storyboard must contain at least one shot"))
        return ValidationReport(valid=False, issues=issues)

    seen_shot_ids: set[str] = set()
    shot_reports: dict[str, Any] = {}
    global_cursor = 0

    for idx, shot in enumerate(storyboard.shots):
        is_last = idx == len(storyboard.shots) - 1
        if shot.id in seen_shot_ids:
            issues.append(ValidationIssue("syntax", "DUPLICATE_SHOT_ID", f"Duplicate shot id '{shot.id}'"))
        seen_shot_ids.add(shot.id)

        if shot.scene.fps != storyboard.fps:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "MISMATCHED_SHOT_FPS",
                    f"Shot '{shot.id}' fps={shot.scene.fps} != storyboard fps={storyboard.fps}",
                )
            )
        if shot.scene.size != storyboard.size:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "MISMATCHED_SHOT_SIZE",
                    f"Shot '{shot.id}' size={shot.scene.size} != storyboard size={storyboard.size}",
                )
            )
        if shot.transition not in ALLOWED_TRANSITIONS:
            issues.append(
                ValidationIssue(
                    "syntax",
                    "UNKNOWN_TRANSITION",
                    f"Shot '{shot.id}' uses unsupported transition '{shot.transition}'",
                )
            )

        t_frames = shot.effective_transition_frames(is_last=is_last)
        if not is_last and t_frames > 0:
            next_shot = storyboard.shots[idx + 1]
            max_allowed = min(shot.scene.frames, next_shot.scene.frames) // 2
            if t_frames > max_allowed:
                issues.append(
                    ValidationIssue(
                        "temporal",
                        "TRANSITION_TOO_LONG",
                        (
                            f"Transition after shot '{shot.id}' ({t_frames}f) exceeds half of adjacent shot duration "
                            f"(max {max_allowed}f)"
                        ),
                        first_frame=global_cursor + max(0, shot.scene.frames - t_frames),
                    )
                )

        sub_report = validate_scene(shot.scene)
        shot_reports[shot.id] = sub_report.to_dict()
        for sub_issue in sub_report.issues:
            issues.append(
                ValidationIssue(
                    category=sub_issue.category,
                    code=sub_issue.code,
                    message=f"[Shot {shot.id}] {sub_issue.message}",
                    first_frame=(global_cursor + sub_issue.first_frame) if sub_issue.first_frame is not None else None,
                    frame_count=sub_issue.frame_count,
                    layers=[f"{shot.id}:{lid}" for lid in sub_issue.layers],
                )
            )

        global_cursor += shot.scene.frames - t_frames

    metrics = {
        "shotCount": len(storyboard.shots),
        "totalFrames": storyboard.total_frames,
        "durationSec": storyboard.duration_sec,
        "transitionOverlapFrames": storyboard.transition_overlap_frames,
        "totalLayers": sum(len(s.scene.layers) for s in storyboard.shots),
        "shots": shot_reports,
    }
    return ValidationReport(valid=len(issues) == 0, issues=issues, metrics=metrics)
