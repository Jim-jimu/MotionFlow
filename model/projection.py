"""Pure-Python `<1ms` post-decode spatiotemporal constraint projection for `MF-DSL`.

Uses exact per-frame simulated bounding boxes (`dsl.kinematics.simulate_timeline`)
including multi-line CJK/Latin glyph boxes, spring overshoots, and 2.5D perspective
homography to project slightly out-of-bounds or overlapping layers onto the valid manifold.
"""

from __future__ import annotations

from typing import Dict, Optional, Set

from dsl import format_mfdsl, parse_mfdsl, validate_scene
from dsl.kinematics import evaluate_scene_frames


def project_mfdsl_constraints(
    dsl_text: str,
    slots: Dict[str, str],
    required_slots: Optional[Set[str]] = None,
    target_frames: Optional[int] = None,
) -> str:
    """Fast `<1ms` post-decode geometric/temporal projection onto valid `MF-DSL` manifold."""
    cleaned = " ".join(dsl_text.strip().split())
    if cleaned and not cleaned.endswith(";"):
        cleaned += ";"

    try:
        scene = parse_mfdsl(cleaned, slots=slots)
    except Exception:
        return cleaned

    if target_frames is not None and target_frames > 0:
        scene.frames = int(target_frames)
    f_max = scene.frames
    min_req = max(18, scene.checks.min_readable_frames)

    # 1. Temporal interval & palette index clamping
    for lyr in scene.layers:
        s0, s1 = int(lyr.show[0]), int(lyr.show[1])
        s1 = min(f_max, max(1, s1))
        s0 = max(0, min(s0, s1 - 1))
        if (s1 - s0) < min(f_max, min_req + 12) and lyr.fade_out is None:
            span = min(f_max, min_req + 14)
            s0 = max(0, min(s0, f_max - span))
            s1 = min(f_max, s0 + span)
        lyr.show = (s0, s1)
        if lyr.fade is not None:
            f0 = max(s0, min(lyr.fade[0], s1 - 1))
            f1 = max(f0 + 1, min(lyr.fade[1], min(s1, f0 + max(1, (s1 - s0) // 3))))
            lyr.fade = (f0, f1)
        if lyr.fade_out is not None:
            fo1 = min(s1, max(s0 + 1, lyr.fade_out[1]))
            fo0 = max(s0, min(lyr.fade_out[0], fo1 - 1))
            lyr.fade_out = (fo0, fo1)
        if lyr.color is not None and scene.palette:
            lyr.color = max(0, min(int(lyr.color), len(scene.palette) - 1))
        if lyr.text_color is not None and scene.palette:
            lyr.text_color = max(0, min(int(lyr.text_color), len(scene.palette) - 1))

    # 2. Bind any accidentally dropped required slot onto a compatible unbound sub_slot
    req = set(required_slots) if required_slots is not None else set(slots.keys())
    used = {l.slot for l in scene.layers if l.slot} | {l.sub_slot for l in scene.layers if l.sub_slot}
    missing = [k for k in slots.keys() if k in req and k not in used]
    for miss_k in missing:
        for lyr in scene.layers:
            if lyr.sub_slot is None and lyr.slot is not None and lyr.slot != miss_k and lyr.kind in (
                "poster_title",
                "title_card",
                "stat_card",
                "metric",
                "ring",
                "lower_third",
                "spotlight_card",
                "track_lanes",
            ):
                lyr.sub_slot = miss_k
                break

    # 3. Exact simulated AABB safe-zone & anti-overlap projection (up to 4 micro-iterations)
    safe_lo = scene.safe + 0.004
    safe_hi = 1.0 - scene.safe - 0.004

    for _ in range(4):
        rep = validate_scene(scene, required_slots=req)
        if rep.valid:
            break

        timeline = evaluate_scene_frames(scene)

        # 3a. Exact safe-area correction across all visible frames
        for lyr in scene.layers:
            if lyr.effective_allow_edge() or lyr.center is None:
                continue
            vis_boxes = [
                timeline[f][lyr.id].bbox
                for f in range(scene.frames)
                if timeline[f][lyr.id].visible and timeline[f][lyr.id].opacity > 0.05
            ]
            if not vis_boxes:
                continue
            min_x = min(b.x_min for b in vis_boxes)
            max_x = max(b.x_max for b in vis_boxes)
            min_y = min(b.y_min for b in vis_boxes)
            max_y = max(b.y_max for b in vis_boxes)

            # Shrink explicit size slightly if wider/taller than safe canvas
            if (max_x - min_x) > (safe_hi - safe_lo) and lyr.size is not None:
                scale_w = (safe_hi - safe_lo - 0.02) / max(1e-4, max_x - min_x)
                lyr.size = (round(lyr.size[0] * scale_w, 4), lyr.size[1])
            if (max_y - min_y) > (safe_hi - safe_lo) and lyr.size is not None:
                scale_h = (safe_hi - safe_lo - 0.02) / max(1e-4, max_y - min_y)
                lyr.size = (lyr.size[0], round(lyr.size[1] * scale_h, 4))

            shift_x = 0.0
            if min_x < safe_lo:
                shift_x = safe_lo - min_x
            elif max_x > safe_hi:
                shift_x = safe_hi - max_x

            shift_y = 0.0
            if min_y < safe_lo:
                shift_y = safe_lo - min_y
            elif max_y > safe_hi:
                shift_y = safe_hi - max_y

            if abs(shift_x) > 1e-5 or abs(shift_y) > 1e-5:
                lyr.center = (
                    round(max(0.08, min(0.92, lyr.center[0] + shift_x)), 4),
                    round(max(0.08, min(0.92, lyr.center[1] + shift_y)), 4),
                )

        # 3b. Exact minimum-translation separation for any remaining colliding pair
        rep_after_safe = validate_scene(scene, required_slots=req)
        if rep_after_safe.valid:
            break
        ov_issue = next(
            (iss for iss in rep_after_safe.issues if iss.code == "FORBIDDEN_OVERLAP" and len(iss.layers) == 2),
            None,
        )
        if ov_issue is not None and ov_issue.first_frame is not None:
            timeline2 = evaluate_scene_frames(scene)
            f_col = min(scene.frames - 1, max(0, ov_issue.first_frame))
            ba = timeline2[f_col][ov_issue.layers[0]].bbox
            bb = timeline2[f_col][ov_issue.layers[1]].bbox
            inter = ba.intersection(bb)
            la = next((l for l in scene.layers if l.id == ov_issue.layers[0]), None)
            lb = next((l for l in scene.layers if l.id == ov_issue.layers[1]), None)
            if inter is not None and la is not None and lb is not None and la.center is not None and lb.center is not None:
                pen_x = inter.width + 0.014
                pen_y = inter.height + 0.014
                if pen_x <= pen_y:
                    sgn = 1.0 if lb.center[0] >= la.center[0] else -1.0
                    la.center = (round(la.center[0] - 0.5 * sgn * pen_x, 4), la.center[1])
                    lb.center = (round(lb.center[0] + 0.5 * sgn * pen_x, 4), lb.center[1])
                else:
                    sgn = 1.0 if lb.center[1] >= la.center[1] else -1.0
                    la.center = (la.center[0], round(la.center[1] - 0.5 * sgn * pen_y, 4))
                    lb.center = (lb.center[0], round(lb.center[1] + 0.5 * sgn * pen_y, 4))

    return format_mfdsl(scene)
