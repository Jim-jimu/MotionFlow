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
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Set, Tuple

from dsl import format_mfdsl, parse_mfdsl, validate_scene
from dsl.kinematics import evaluate_scene_frames
from dsl.schema import (
    ALLOWED_ATMOS,
    ALLOWED_ICONS,
    ALLOWED_LAYER_KINDS,
    ALLOWED_MOTION_PROPS,
    ALLOWED_PALETTE_NAMES,
    ALLOWED_SHAPES,
    ALLOWED_STYLES,
    DEFAULT_EDGE_ALLOWED_KINDS,
    NAMED_PALETTES,
    STYLE_DEFAULT_PALETTE_NAMES,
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
_CHECK_KEYS = frozenset({"readable", "no_overlap", "overlap"})

_TECH_MG_LEXICON = frozenset(
    {
        "motionflow", "bauhaus", "swiss", "blueprint", "keynote", "risograph", "riso", "onda",
        "cyanotype", "constructivist", "editorial", "modular", "typography", "kinetic", "storyboard",
        "gaafet", "silicon", "unibody", "titanium", "aerospace", "endurance", "tolerance", "anodize",
        "worktrees", "sandbox", "compiler", "simd", "cicd", "throughput", "latency", "incremental",
        "microgrid", "renewable", "dispatch", "synergy", "carbon", "solar", "storage", "telemetry",
        "xieyi", "xuan", "shanshui", "handscroll", "colophon", "cinnabar", "emptiness", "densities",
        "planetary", "escapement", "servo", "torque", "actuator", "bionic", "interlocking", "harmonic",
        "journalism", "longitudinal", "multiplier", "decade", "benchmark", "comparative", "verified",
        "hypercharge", "powertrain", "inverter", "kilowatt", "autonomy", "lidar", "radar", "waypoint",
        "quant", "orderbook", "liquidity", "submillisecond", "arbitrage", "settlement", "ledger",
        "genomics", "sequencing", "crispr", "fold", "protein", "assay", "clinical", "biomarker",
        "biomechanics", "cadence", "vo2max", "kinematics", "forceplate", "stride", "pavilion",
        "cantilever", "atrium", "facade", "monolithic", "oscillator", "synth", "polyphonic", "arpeggio",
        "1080p", "4k", "60fps", "30fps", "120bpm", "nvme", "pcie", "gpu", "tpu", "ode", "sde", "aabb",
        "legacyci", "localcli", "cloudide", "parallelbox", "gen1", "gen2", "gen3", "ultrapro",
        "konmari", "canvas", "studio", "reel", "frame", "frames", "every", "zero", "overlap", "engine",
        "flow", "matching", "parallel", "continuous", "metric", "metrics", "series", "chart", "spec",
    }
)
_ENGLISH_DICT_CACHE: Optional[Set[str]] = None


def _get_english_lexicon() -> Set[str]:
    global _ENGLISH_DICT_CACHE
    if _ENGLISH_DICT_CACHE is not None:
        return _ENGLISH_DICT_CACHE
    words: Set[str] = set(_TECH_MG_LEXICON)
    for dict_path in (Path("/usr/share/dict/words"), Path("/usr/dict/words")):
        if dict_path.is_file():
            try:
                with dict_path.open("r", encoding="utf-8", errors="ignore") as fh:
                    for line in fh:
                        w = line.strip().lower()
                        if len(w) >= 2 and w.isalpha():
                            words.add(w)
                break
            except Exception:
                pass
    if len(words) <= len(_TECH_MG_LEXICON) + 100:
        try:
            from transformers import AutoTokenizer

            sp_vocab = AutoTokenizer.from_pretrained("google-t5/t5-small").get_vocab()
            for tok in sp_vocab:
                clean = tok.lstrip("▁").lower()
                if tok.startswith("▁") and len(clean) >= 2 and clean.isalpha():
                    words.add(clean)
        except Exception:
            pass
    _ENGLISH_DICT_CACHE = words
    return words


def _is_valid_english_or_prompt_word(word_low: str, p_low: Dict[str, str], lexicon: Set[str]) -> bool:
    if len(word_low) <= 3 or not word_low.isalpha():
        return True
    if word_low in p_low or word_low in lexicon:
        return True
    if len(lexicon) <= len(_TECH_MG_LEXICON) + 100:
        # Minimal container without /usr/share/dict/words: only flag obvious mixed-case/subword artifacts
        return True
    for suf in ("s", "es", "ed", "ing", "er", "ers", "est", "ly", "tion", "ment", "ity", "al", "ive"):
        if word_low.endswith(suf) and len(word_low) - len(suf) >= 3:
            stem = word_low[: -len(suf)]
            if stem in lexicon or (stem + "e") in lexicon:
                return True
    return False


def _hex_to_rgb(h: str) -> Tuple[int, int, int]:
    c = h.lstrip("#")
    if len(c) != 6:
        return (128, 128, 128)
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16))


def _snap_palette_for_style(colors: List[str], style: Optional[str]) -> str:
    style_key = style if style in STYLE_DEFAULT_PALETTE_NAMES else "onda"
    cand_names = STYLE_DEFAULT_PALETTE_NAMES[style_key]
    if not colors:
        return cand_names[0]
    best_name = cand_names[0]
    best_dist = 1e18
    in_rgbs = [_hex_to_rgb(c) for c in colors[:4]]
    for name in cand_names:
        ref_cols = NAMED_PALETTES[name]
        ref_rgbs = [_hex_to_rgb(c) for c in ref_cols[: len(in_rgbs)]]
        dist = sum(
            (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
            for a, b in zip(in_rgbs, ref_rgbs)
        )
        if dist < best_dist:
            best_dist = dist
            best_name = name
    return best_name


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
                # Clean non-AR duplicate unit affixes ("28xx" -> "28x", "% 99%" -> "99%", "I. my THE" -> "I. THE")
                chunk = re.sub(r"\b(\d+)([%xXtTsShHmMgGkK])\2+\b", r"\1\2", chunk)
                chunk = re.sub(r"^([%xX])\1+$", r"\1", chunk)
                chunk = re.sub(r"^%\s+(\d+%)$", r"\1", chunk)
                chunk = re.sub(r"\bI\.\s+my\s+THE\b", "I. THE", chunk, flags=re.IGNORECASE)
                chunk = re.sub(r"\b(Y?(?:19|20))(?:19|20)+(\d{2})\b", r"\1\2", chunk)
                # Deduplicate adjacent stuttered words inside inline copy
                chunk = re.sub(r"\b([A-Za-z0-9%+.-]+)(?:\s+\1\b)+", r"\1", chunk, flags=re.IGNORECASE)
                lexicon = _get_english_lexicon()
                p_low = {w.lower(): w for w in prompt_vocab}
                fixed_words: List[str] = []
                snap_pool = list(p_low.keys()) + list(_TECH_MG_LEXICON)
                for w in re.split(r"(\s+|\||::)", chunk):
                    core = re.sub(r"^[^A-Za-z]+|[^A-Za-z]+$", "", w)
                    if len(core) >= 4 and core.isalpha():
                        c_low = core.lower()
                        is_valid_word = _is_valid_english_or_prompt_word(c_low, p_low, lexicon)
                        if c_low not in p_low:
                            # Tight snap (0.80) for valid words close to prompt; wider snap (0.62) for gibberish non-words
                            cand = difflib.get_close_matches(
                                c_low,
                                list(p_low.keys()) if is_valid_word else snap_pool,
                                n=1,
                                cutoff=0.80 if is_valid_word else 0.60,
                            )
                            if cand:
                                target_w = p_low.get(cand[0], cand[0])
                                if core.isupper():
                                    rep_w = target_w.upper()
                                elif core[0].isupper():
                                    rep_w = target_w.capitalize()
                                else:
                                    rep_w = target_w.lower()
                                w = w.replace(core, rep_w, 1)
                            elif not is_valid_word:
                                w = w.replace(core, (prompt_vocab[0].upper() if prompt_vocab else "VERIFIED"), 1)
                    fixed_words.append(w)
                chunk = "".join(fixed_words)
                if "|" in chunk and "::" not in chunk:
                    parts_p = [p.strip() for p in chunk.split("|") if p.strip()]
                    dedup_p: List[str] = []
                    for pt in parts_p:
                        if dedup_p and pt.lower() == dedup_p[-1].lower():
                            ym = re.match(r"^(Y?)((?:19|20)\d{2})$", pt)
                            if ym:
                                dedup_p.append(f"{ym.group(1)}{int(ym.group(2)) + 1}")
                            continue
                        dedup_p.append(pt)
                    chunk = "|".join(dedup_p)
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
            preset_hit: Optional[str] = None
            colors: List[str] = []
            for c in toks[1:]:
                c_clean = c.split("=", 1)[1] if "=" in c else c
                if not c_clean.startswith("#"):
                    snapped_p = _snap_enum(c_clean.lower(), ALLOWED_PALETTE_NAMES, cutoff=0.50)
                    if snapped_p in NAMED_PALETTES:
                        preset_hit = snapped_p
                        break
                if c_clean.startswith("#"):
                    hex_digits = re.sub(r"[^0-9A-Fa-f]", "", c_clean[1:])
                    if len(hex_digits) >= 6:
                        colors.append("#" + hex_digits[:6].upper())
                    elif len(hex_digits) == 3:
                        colors.append("#" + "".join(ch * 2 for ch in hex_digits).upper())
                    elif len(hex_digits) in (4, 5):
                        colors.append("#" + hex_digits.ljust(6, hex_digits[-1]).upper())
            if preset_hit is not None:
                out_stmts.append(f"palette {preset_hit}")
            elif colors:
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
        out_stmts.append(f"check readable={rd}")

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

    # 0. In slot-free pure-NL mode, snap any noisy raw hex palette onto verified WCAG master palette for scene.style
    if not slots_dict and scene.style in STYLE_DEFAULT_PALETTE_NAMES:
        pal_tup = tuple(c.upper() for c in scene.palette)
        if pal_tup not in {NAMED_PALETTES[n] for n in ALLOWED_PALETTE_NAMES}:
            best_preset = _snap_palette_for_style(scene.palette, scene.style)
            scene.palette = list(NAMED_PALETTES[best_preset])

    # 1. Temporal interval, data cleaning & palette index clamping
    for lyr in scene.layers:
        if lyr.text and lyr.sub and lyr.text.strip().lower() == lyr.sub.strip().lower():
            lyr.sub = None
        if lyr.data and len(lyr.data) >= 2 and max(lyr.data) >= 10:
            lyr.data = [round(v * 100) if (0 < v < 1.5) else v for v in lyr.data]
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
        if lyr.kind == "ring" and lyr.val is not None:
            lyr.val = max(0.0, min(100.0, float(lyr.val)))

    # 1b. Clamp springs & monotonic keyframes to [0, f_max] and valid layer targets
    valid_ids = [l.id for l in scene.layers]
    valid_id_set = set(valid_ids)
    cleaned_springs = []
    for sp in scene.springs:
        if sp.target not in valid_id_set and valid_ids:
            sp.target = _snap_enum(sp.target, valid_ids, cutoff=0.45)
        if sp.target in valid_id_set:
            sp.at = max(0, min(f_max - 1, int(sp.at)))
            cleaned_springs.append(sp)
    scene.springs = cleaned_springs

    cleaned_kfs = []
    for kf in scene.keyframes:
        if kf.target not in valid_id_set and valid_ids:
            kf.target = _snap_enum(kf.target, valid_ids, cutoff=0.45)
        if kf.target in valid_id_set and len(kf.frames) >= 2 and len(kf.frames) == len(kf.values):
            clamped_f = [max(0, min(f_max, int(fr))) for fr in kf.frames]
            for i in range(1, len(clamped_f)):
                if clamped_f[i] < clamped_f[i - 1]:
                    clamped_f[i] = clamped_f[i - 1]
            kf.frames = clamped_f
            cleaned_kfs.append(kf)
    scene.keyframes = cleaned_kfs

    # 2. Bind any accidentally dropped required slot or prompt entity
    req = set(required_slots) if required_slots is not None else set(slots_dict.keys())
    used = {l.slot for l in scene.layers if l.slot} | {l.sub_slot for l in scene.layers if l.sub_slot}
    missing = [k for k in slots_dict.keys() if k in req and k not in used]
    for miss_k in missing:
        bound = False
        for lyr in scene.layers:
            if (
                lyr.slot is None
                and not (lyr.text and lyr.text.strip())
                and lyr.kind not in ("skyline", "train", "rect", "line", "icon", "cursor", "motif_band")
            ):
                lyr.slot = miss_k
                bound = True
                break
        if bound:
            continue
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
                "callout",
                "badge",
                "kinetic_flip",
                "process_flow",
                "layer_explode",
                "split_vs",
                "handscroll_stage",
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

    def _translate_layer(lyr_obj, dx: float, dy: float) -> None:
        if lyr_obj.center is not None:
            lyr_obj.center = (
                round(max(0.08, min(0.92, lyr_obj.center[0] + dx)), 4),
                round(max(0.08, min(0.92, lyr_obj.center[1] + dy)), 4),
            )
        if abs(dx) > 1e-5:
            for kf in scene.keyframes:
                if kf.target == lyr_obj.id and kf.prop == "x":
                    kf.values = [round(max(0.08, min(0.92, v + dx)), 4) for v in kf.values]
            for sp in scene.springs:
                if sp.target == lyr_obj.id and sp.prop == "x":
                    sp.from_val = round(max(0.08, min(0.92, sp.from_val + dx)), 4)
                    sp.to_val = round(max(0.08, min(0.92, sp.to_val + dx)), 4)
        if abs(dy) > 1e-5:
            for kf in scene.keyframes:
                if kf.target == lyr_obj.id and kf.prop == "y":
                    kf.values = [round(max(0.08, min(0.92, v + dy)), 4) for v in kf.values]
            for sp in scene.springs:
                if sp.target == lyr_obj.id and sp.prop == "y":
                    sp.from_val = round(max(0.08, min(0.92, sp.from_val + dy)), 4)
                    sp.to_val = round(max(0.08, min(0.92, sp.to_val + dy)), 4)

    for _ in range(5):
        rep = validate_scene(scene, required_slots=req, required_entities=required_entities)
        if rep.valid:
            break

        timeline = evaluate_scene_frames(scene)

        # 3a. Exact safe-area correction across all visible frames (including moving keyframes/springs)
        for lyr in scene.layers:
            if lyr.effective_allow_edge():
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

            # Shrink explicit size or scale keyframes slightly if wider/taller than safe canvas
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
                _translate_layer(lyr, shift_x, shift_y)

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
            ca_x, ca_y = timeline2[f_col][ov_issue.layers[0]].cx, timeline2[f_col][ov_issue.layers[0]].cy
            cb_x, cb_y = timeline2[f_col][ov_issue.layers[1]].cx, timeline2[f_col][ov_issue.layers[1]].cy
            inter = ba.intersection(bb)
            la = next((l for l in scene.layers if l.id == ov_issue.layers[0]), None)
            lb = next((l for l in scene.layers if l.id == ov_issue.layers[1]), None)
            if inter is not None and la is not None and lb is not None:
                pen_x = inter.width + 0.016
                pen_y = inter.height + 0.016
                if pen_x <= pen_y:
                    sgn = 1.0 if cb_x >= ca_x else -1.0
                    _translate_layer(la, -0.5 * sgn * pen_x, 0.0)
                    _translate_layer(lb, 0.5 * sgn * pen_x, 0.0)
                else:
                    sgn = 1.0 if cb_y >= ca_y else -1.0
                    _translate_layer(la, 0.0, -0.5 * sgn * pen_y)
                    _translate_layer(lb, 0.0, 0.5 * sgn * pen_y)

    return format_mfdsl(scene)


def rank_validation_candidate(sc_parsed: object, rep: object) -> Tuple[int, int, int, int]:
    """Strict lexicographic candidate ranker shared symmetrically by ELF-B and T5-Small.

    Guarantees a syntactically valid scene is NEVER discarded in favor of an early-abort
    1-issue syntax crash (`valid > syntax_ok > -issue_count > -colliding_frame_count`).
    """
    is_valid = 1 if (rep is not None and getattr(rep, "valid", False) and sc_parsed is not None) else 0
    failed_cats = getattr(rep, "failed_categories", set()) if rep is not None else {"syntax"}
    is_syntax_ok = 1 if (sc_parsed is not None and rep is not None and "syntax" not in failed_cats) else 0
    issues = getattr(rep, "issues", None)
    n_issues = len(issues) if issues is not None else 999
    metrics = getattr(rep, "metrics", None) or {}
    col_frames = int(metrics.get("collidingFrameCount", 9999)) if rep is not None else 9999
    return (is_valid, is_syntax_ok, -n_issues, -col_frames)
