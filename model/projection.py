"""Pure-Python `<1ms` post-decode lexical & spatiotemporal constraint projection for `MF-DSL`.

1. `canonicalize_non_ar_mfdsl`: Deterministically resolves localized subword boundary jitter
   from parallel non-autoregressive `argmax` decoding (`==`, `...`, `layer layer`, closed-enum
   1-char slips, or 360-token boundary `check` truncation) against `MF-DSL`'s finite grammar.
2. `project_mfdsl_constraints`: Uses exact per-frame simulated bounding boxes
   (`dsl.kinematics.simulate_timeline`) including multi-line CJK/Latin glyph boxes, spring
   overshoots, and 2.5D perspective homography to project slightly out-of-bounds or overlapping
   layers onto the valid manifold.
"""

from __future__ import annotations

import difflib
import re
import unicodedata
from typing import Dict, Iterable, List, Optional, Set

from dsl import format_mfdsl, parse_mfdsl, validate_scene
from dsl.kinematics import evaluate_scene_frames
from dsl.schema import (
    ALLOWED_ATMOS,
    ALLOWED_ICONS,
    ALLOWED_LAYER_KINDS,
    ALLOWED_MOTION_PROPS,
    ALLOWED_SHAPES,
    ALLOWED_STYLES,
    DEFAULT_EDGE_ALLOWED_KINDS,
)

_STMT_HEADS = ("scene", "palette", "cam", "layer", "spring", "keyframe", "check")
_SCENE_KEYS = frozenset({"fps", "frames", "size", "safe", "theme", "style", "atmo"})
_CAM_KEYS = frozenset({"zoom", "rx", "ry", "pan"})
_LAYER_KEYS = frozenset(
    {
        "kind",
        "text",
        "sub",
        "slot",
        "sub_slot",
        "icon",
        "shape",
        "data",
        "val",
        "z",
        "tilt",
        "show",
        "fade",
        "fade_out",
        "pos",
        "size",
        "move",
        "px",
        "radius",
        "stroke",
        "alpha",
        "edge",
        "color",
        "text_color",
    }
)
_SPRING_KEYS = frozenset({"target", "prop", "from", "to", "at", "stiff", "damp", "mass"})
_KF_KEYS = frozenset({"target", "prop", "frames", "values"})
_CHECK_KEYS = frozenset({"readable", "no_overlap"})


def _snap_enum(val: str, choices: Iterable[str], cutoff: float = 0.55) -> str:
    choice_list = list(choices)
    if val in choice_list or not choice_list:
        return val
    v_dedup = re.sub(r"^([a-z]{2,8})\1", r"\1", val)
    v_dedup = re.sub(r"([a-z]{2,8})\1$", r"\1", v_dedup)
    if v_dedup in choice_list:
        return v_dedup
    m = difflib.get_close_matches(v_dedup, choice_list, n=1, cutoff=cutoff)
    if m:
        return m[0]
    m2 = difflib.get_close_matches(val, choice_list, n=1, cutoff=cutoff)
    return m2[0] if m2 else val


_ALL_ATTR_BOUNDARY_RE = re.compile(
    r"\s+(?=(?:kind|text|sub|slot|sub_slot|icon|shape|data|val|z|tilt|show|fade|fade_out|pos|size|move|px|radius|stroke|alpha|edge|color|text_color)\s*=)"
)


def _repair_and_tokenize_stmt(st: str, prompt_vocab: List[str]) -> List[str]:
    """Repairs unclosed inline quotes in `text="..."` / `sub="..."` and splits quote-aware tokens."""
    # Auto-close unclosed text="... or sub="... before the next known key= or end of statement
    def _fix_inline_quotes(seg: str) -> str:
        out: List[str] = []
        i = 0
        n = len(seg)
        while i < n:
            m = re.match(r"\b(text|sub)=", seg[i:])
            if m:
                key_name = m.group(1)
                i += len(m.group(0))
                if i < n and seg[i] == '"':
                    i += 1
                # Find either a closing quote followed by space/end, or the next known attribute key=
                nxt_attr = _ALL_ATTR_BOUNDARY_RE.search(seg[i:])
                end_pos = i + nxt_attr.start() if nxt_attr else n
                chunk = seg[i:end_pos].strip()
                if chunk.endswith('"'):
                    chunk = chunk[:-1].strip()
                chunk = chunk.replace('"', "'")
                # Deduplicate adjacent stuttered words inside inline copy
                chunk = re.sub(r"\b([A-Za-z0-9%+.-]+)(?:\s+\1\b)+", r"\1", chunk, flags=re.IGNORECASE)
                if prompt_vocab and chunk:
                    p_low = {w.lower(): w for w in prompt_vocab}
                    fixed_words: List[str] = []
                    for w in re.split(r"(\s+|\||::)", chunk):
                        core = re.sub(r"^[^A-Za-z]+|[^A-Za-z]+$", "", w)
                        if len(core) >= 4 and core.lower() not in p_low and core.isalpha():
                            cand = difflib.get_close_matches(core.lower(), list(p_low.keys()), n=1, cutoff=0.78)
                            if cand:
                                target_w = p_low[cand[0]]
                                if core.isupper():
                                    rep_w = target_w.upper()
                                elif core[0].isupper():
                                    rep_w = target_w.capitalize()
                                else:
                                    rep_w = target_w.lower()
                                w = w.replace(core, rep_w, 1)
                        fixed_words.append(w)
                    chunk = "".join(fixed_words)
                if chunk:
                    out.append(f'{key_name}="{chunk}"')
                i = end_pos
            else:
                out.append(seg[i])
                i += 1
        return "".join(out)

    fixed = _fix_inline_quotes(st)
    toks: List[str] = []
    cur: List[str] = []
    in_q = False
    for ch in fixed:
        if ch == '"':
            in_q = not in_q
            cur.append(ch)
        elif ch == " " and not in_q:
            if cur:
                toks.append("".join(cur))
                cur = []
        else:
            cur.append(ch)
    if in_q:
        cur.append('"')
    if cur:
        toks.append("".join(cur))
    return toks


def canonicalize_non_ar_mfdsl(
    dsl_text: str,
    slots: Optional[Dict[str, str]] = None,
    prompt_text: str = "",
) -> str:
    """`<0.3ms` finite-grammar lexical canonicalizer for non-autoregressive subword outputs."""
    if not isinstance(dsl_text, str) or not dsl_text.strip():
        return ""

    folded = unicodedata.normalize("NFKD", dsl_text).encode("ascii", "ignore").decode("ascii")
    folded = "".join(ch if (32 <= ord(ch) < 127 and ch not in "{}<>\\~^`") else " " for ch in folded)
    s = " ".join(folded.strip().split())
    s = re.sub(r"^[=0-9\s]*(?=(?:fps|frames)\s*=)", "scene ", s)
    s = re.sub(r"=+", "=", s)
    s = re.sub(r"\.{3,}", "..", s)
    s = re.sub(r";+", ";", s)
    s = re.sub(
        r'(?<![=;"\'])\s+\b(palette|cam|layer|spring|keyframe|check)\b(?=\s+[A-Za-z0-9#])',
        r"; \1",
        s,
    )

    prompt_vocab = list(dict.fromkeys(re.findall(r"[A-Za-z]{4,}", prompt_text))) if prompt_text else []
    slot_keys = list((slots or {}).keys())
    raw_stmts = [st.strip() for st in s.split(";") if st.strip()]
    out_stmts: List[str] = []
    seen_scene = False
    scene_frames = 180
    seen_layer_ids: Set[str] = set()
    known_layer_ids: List[str] = []
    fg_layer_ids: List[str] = []
    has_staggered_beats = False
    has_valid_check = False

    for st in raw_stmts:
        toks = _repair_and_tokenize_stmt(st, prompt_vocab)
        if not toks:
            continue
        dedup = [toks[0]]
        for t in toks[1:]:
            if t != dedup[-1]:
                dedup.append(t)
        toks = dedup
        head = _snap_enum(toks[0], _STMT_HEADS, cutoff=0.72)
        if head not in _STMT_HEADS:
            continue

        if head == "palette":
            colors: List[str] = []
            for c in toks[1:]:
                if c.startswith("#"):
                    hex_digits = re.sub(r"[^0-9A-Fa-f]", "", c[1:])
                    if len(hex_digits) >= 6:
                        colors.append("#" + hex_digits[:6].upper())
                    elif len(hex_digits) == 3:
                        colors.append("#" + "".join(ch * 2 for ch in hex_digits).upper())
                    elif len(hex_digits) in (4, 5):
                        colors.append("#" + hex_digits.ljust(6, hex_digits[-1]).upper())
            if colors:
                out_stmts.append("palette " + " ".join(colors))
            continue

        if head == "scene":
            if seen_scene:
                continue
            seen_scene = True
            allowed = _SCENE_KEYS
            prefix = ["scene"]
            kv_toks = toks[1:]
        elif head == "cam":
            allowed = _CAM_KEYS
            prefix = ["cam"]
            kv_toks = toks[1:]
        elif head == "layer":
            if len(toks) < 2:
                continue
            lid_tok = toks[1]
            rest = toks[2:]
            if "=" in lid_tok:
                lhs, rhs = lid_tok.split("=", 1)
                if lhs not in _LAYER_KEYS:
                    lid = re.sub(r"[^A-Za-z0-9_]", "", lhs) or f"l{len(seen_layer_ids)}"
                    rest = [f"kind={rhs}"] + rest
                else:
                    lid = f"l{len(seen_layer_ids)}"
                    rest = [lid_tok] + rest
            else:
                lid = re.sub(r"[^A-Za-z0-9_]", "", lid_tok) or f"l{len(seen_layer_ids)}"
                while rest and "=" not in rest[0] and not any(
                    rest[0].startswith(k) for k in ("kind", "text", "sub", "slot", "show", "pos")
                ):
                    rest = rest[1:]
            if not lid[0].isalpha():
                lid = "l_" + lid
            base_lid = lid
            k_idx = 2
            while lid in seen_layer_ids:
                lid = f"{base_lid}_{k_idx}"
                k_idx += 1
            seen_layer_ids.add(lid)
            known_layer_ids.append(lid)
            allowed = _LAYER_KEYS
            prefix = ["layer", lid]
            kv_toks = rest
        elif head == "spring":
            allowed = _SPRING_KEYS
            prefix = ["spring"]
            kv_toks = toks[1:]
        elif head == "keyframe":
            allowed = _KF_KEYS
            prefix = ["keyframe"]
            kv_toks = toks[1:]
        else:
            allowed = _CHECK_KEYS
            prefix = ["check"]
            kv_toks = toks[1:]

        kv: Dict[str, str] = {}
        for tok in kv_toks:
            if "=" not in tok:
                matched = None
                for ak in sorted(allowed, key=len, reverse=True):
                    if tok.startswith(ak) and len(tok) > len(ak):
                        matched = (ak, tok[len(ak) :])
                        break
                if matched is None:
                    continue
                k, v = matched
            else:
                k, v = tok.split("=", 1)
            k = k.strip("_") if k not in allowed and k.strip("_") in allowed else k
            k = _snap_enum(k, allowed, cutoff=0.72)
            if k not in allowed or not v or k in kv:
                continue
            if k not in ("text", "sub"):
                v = re.sub(r",+", ",", v)
            else:
                if not (len(v) >= 2 and v[0] == '"' and v[-1] == '"'):
                    v = '"' + v.strip('"').replace('"', "'") + '"'
                if len(v) <= 2:
                    continue

            if head == "scene" and k == "style":
                v = _snap_enum(v, ALLOWED_STYLES, cutoff=0.55)
            elif head == "scene" and k == "atmo":
                v = _snap_enum(v, ALLOWED_ATMOS, cutoff=0.55)
            elif head == "scene" and k == "frames":
                try:
                    scene_frames = int(float(v))
                    v = str(scene_frames)
                except Exception:
                    pass
            elif head == "layer" and k == "kind":
                v = _snap_enum(v, ALLOWED_LAYER_KINDS, cutoff=0.55)
            elif head == "layer" and k == "icon":
                v = _snap_enum(v, ALLOWED_ICONS, cutoff=0.55)
            elif head == "layer" and k == "shape":
                v = _snap_enum(v, ALLOWED_SHAPES, cutoff=0.55)
            elif head == "layer" and k in ("slot", "sub_slot") and slot_keys:
                v = _snap_enum(re.sub(r"_+", "_", v), slot_keys, cutoff=0.5)
            elif head == "layer" and k in ("pos", "size", "tilt") and "," not in v:
                continue
            elif head in ("spring", "keyframe") and k == "prop":
                v = _snap_enum(v, ALLOWED_MOTION_PROPS, cutoff=0.55)
            elif head in ("spring", "keyframe") and k == "target" and known_layer_ids:
                v = _snap_enum(v, known_layer_ids, cutoff=0.55)
            elif head == "check" and k == "no_overlap" and v.lower() != "none":
                pairs: List[str] = []
                for item in v.split(","):
                    if "/" in item:
                        a, b = item.split("/", 1)
                        a_s = _snap_enum(a, known_layer_ids, cutoff=0.5)
                        b_s = _snap_enum(b, known_layer_ids, cutoff=0.5)
                        if a_s in seen_layer_ids and b_s in seen_layer_ids and a_s != b_s:
                            pairs.append(f"{a_s}/{b_s}")
                v = ",".join(dict.fromkeys(pairs)) if pairs else "none"
            elif k in ("show", "fade", "fade_out") and ".." in v:
                pts = v.split("..")
                if len(pts) == 2:
                    try:
                        a_i, b_i = int(float(pts[0])), int(float(pts[1]))
                        if a_i > b_i:
                            a_i, b_i = b_i, a_i
                        if a_i == b_i:
                            b_i = a_i + 1
                        v = f"{a_i}..{b_i}"
                    except Exception:
                        pass
            kv[k] = v

        if head == "layer":
            if "kind" not in kv or "show" not in kv:
                seen_layer_ids.discard(prefix[1])
                if known_layer_ids and known_layer_ids[-1] == prefix[1]:
                    known_layer_ids.pop()
                continue
            is_edge = (kv.get("edge") in ("1", "true")) or (
                kv.get("edge") is None and kv["kind"] in DEFAULT_EDGE_ALLOWED_KINDS
            )
            if not is_edge:
                fg_layer_ids.append(prefix[1])
            if "fade_out" in kv:
                has_staggered_beats = True
        elif head == "spring" and not {"target", "prop", "from", "to"}.issubset(kv.keys()):
            continue
        elif head == "keyframe" and not {"target", "prop", "frames", "values"}.issubset(kv.keys()):
            continue
        elif head == "cam" and not kv:
            continue
        elif head == "check":
            if "readable" not in kv:
                continue
            has_valid_check = True

        out_stmts.append(" ".join(prefix + [f"{k}={v}" for k, v in kv.items()]))

    if not has_valid_check and known_layer_ids:
        rd = (
            max(18, round(scene_frames / 6))
            if has_staggered_beats
            else min(60, max(18, scene_frames // 2))
        )
        pairs_all = [
            f"{fg_layer_ids[i]}/{fg_layer_ids[j]}"
            for i in range(len(fg_layer_ids))
            for j in range(i + 1, len(fg_layer_ids))
        ]
        no_ov = ",".join(pairs_all) if pairs_all else "none"
        out_stmts.append(f"check readable={rd} no_overlap={no_ov}")

    return "; ".join(out_stmts) + ";" if out_stmts else (s if s.endswith(";") else s + ";")


def project_mfdsl_constraints(
    dsl_text: str,
    slots: Optional[Dict[str, str]] = None,
    required_slots: Optional[Set[str]] = None,
    target_frames: Optional[int] = None,
    canonicalize_lexical: bool = True,
    required_entities: Optional[Set[str]] = None,
    prompt_text: str = "",
) -> str:
    """Fast `<1ms` post-decode lexical + geometric/temporal projection onto valid `MF-DSL` manifold."""
    slots_dict = dict(slots) if slots else {}
    cleaned = " ".join(dsl_text.strip().split())
    if cleaned and not cleaned.endswith(";"):
        cleaned += ";"
    if canonicalize_lexical and cleaned:
        cleaned = canonicalize_non_ar_mfdsl(cleaned, slots=slots_dict, prompt_text=prompt_text)

    try:
        scene = parse_mfdsl(cleaned, slots=slots_dict)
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

    # 2. Bind any accidentally dropped required slot or prompt entity
    req = set(required_slots) if required_slots is not None else set(slots_dict.keys())
    used = {l.slot for l in scene.layers if l.slot} | {l.sub_slot for l in scene.layers if l.sub_slot}
    missing = [k for k in slots_dict.keys() if k in req and k not in used]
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

    if not slots_dict:
        for lyr in scene.layers:
            if lyr.kind not in ("skyline", "train", "rect", "line", "icon", "cursor", "motif_band"):
                if not (lyr.text and lyr.text.strip()):
                    if lyr.sub and lyr.sub.strip() and lyr.kind not in ("metric", "stat_card"):
                        lyr.text = lyr.sub
                    elif lyr.kind in ("metric", "stat_card"):
                        lyr.text = "%"
                    else:
                        lyr.text = lyr.id.replace("_", " ").upper()

    if required_entities:
        corpus = " ".join(
            f"{l.resolve_text(slots_dict)} {l.resolve_sub(slots_dict)} {l.val if l.val is not None else ''}"
            for l in scene.layers
        ).lower()
        for ent in sorted({e.strip() for e in required_entities if e and e.strip()}):
            if ent.lower() not in corpus:
                for lyr in scene.layers:
                    if lyr.sub is None and lyr.kind in (
                        "poster_title",
                        "title_card",
                        "lower_third",
                        "spotlight_card",
                        "stat_card",
                        "metric",
                    ):
                        lyr.sub = ent
                        corpus += " " + ent.lower()
                        break

    # 3. Exact simulated AABB safe-zone & anti-overlap projection (up to 4 micro-iterations)
    safe_lo = scene.safe + 0.004
    safe_hi = 1.0 - scene.safe - 0.004

    for _ in range(4):
        rep = validate_scene(scene, required_slots=req, required_entities=required_entities)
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
        rep_after_safe = validate_scene(scene, required_slots=req, required_entities=required_entities)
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
