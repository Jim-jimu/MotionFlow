"""Bidirectional lossless parser & formatter for MotionFlow DSL v0.1 (`MF-DSL`).

Design verified against `google-t5/t5-small` (ELF's frozen encoder/tokenizer):
- Uses ONLY T5 100%-safe ASCII tokens (zero `{`, `}`, `<`, `>`, or newline reliance).
- Semicolon-separated statements (`scene ...; palette ...; layer ...; spring ...; keyframe ...; check ...;`).
- Decouples natural-language/Chinese slot strings into `slots: dict[str, str]` passed via condition.
"""

from __future__ import annotations

import re
import unicodedata

from .schema import (
    CameraSpec,
    ChecksSpec,
    KeyframeSpec,
    LayerSpec,
    NAMED_PALETTES,
    PALETTE_TUPLE_TO_NAME,
    SceneSpec,
    SpringSpec,
)

T5_FORBIDDEN_CHARS = frozenset("{}<>\\~^`")
HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
IDENT_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_]*$")


class DSLSyntaxError(ValueError):
    """Raised when an MF-DSL string cannot be parsed cleanly."""

    def __init__(self, message: str, statement_index: int | None = None, statement: str | None = None) -> None:
        prefix = f"Statement #{statement_index} ({statement!r}): " if statement_index is not None else ""
        super().__init__(f"{prefix}{message}")
        self.statement_index = statement_index
        self.statement = statement


def _fmt_num(val: float | int) -> str:
    if isinstance(val, int):
        return str(val)
    rounded = round(float(val), 4)
    if rounded == int(rounded):
        return str(int(rounded))
    text = f"{rounded:.4f}".rstrip("0").rstrip(".")
    return text if text != "-0" else "0"


def _fmt_quoted(val: str) -> str:
    folded = unicodedata.normalize("NFKD", val).encode("ascii", "ignore").decode("ascii")
    clean = " ".join(folded.replace('"', "'").replace(";", ",").split())
    for bad in T5_FORBIDDEN_CHARS:
        clean = clean.replace(bad, "")
    clean = "".join(ch for ch in clean if 32 <= ord(ch) < 127)
    return f'"{clean or "TEXT"}"'


def _tokenize_stmt(stmt: str, idx: int) -> list[str]:
    tokens: list[str] = []
    cur: list[str] = []
    in_quote = False
    for ch in stmt:
        if ch == '"':
            in_quote = not in_quote
            cur.append(ch)
        elif ch == " " and not in_quote:
            if cur:
                tokens.append("".join(cur))
                cur = []
        else:
            cur.append(ch)
    if in_quote:
        raise DSLSyntaxError("Unclosed double quote in statement", idx, stmt)
    if cur:
        tokens.append("".join(cur))
    return tokens


def assert_t5_safe(dsl_text: str) -> None:
    """Raises ValueError if `dsl_text` contains any character corrupted by `google-t5/t5-small`."""
    bad = [ch for ch in dsl_text if ord(ch) >= 128 or ch in T5_FORBIDDEN_CHARS or ch in ("\n", "\r", "\t")]
    if bad:
        uniq = "".join(sorted(set(bad)))
        raise ValueError(f"MF-DSL contains non-T5-safe characters: {uniq!r}")


def format_mfdsl(scene: SceneSpec) -> str:
    """Serializes a `SceneSpec` into canonical single-line semicolon-delimited `MF-DSL v0.1`."""
    stmts: list[str] = []

    # 1. scene header
    scene_parts = [
        "scene",
        f"fps={scene.fps}",
        f"frames={scene.frames}",
        f"size={scene.size[0]}x{scene.size[1]}",
        f"safe={_fmt_num(scene.safe)}",
    ]
    if scene.theme:
        scene_parts.append(f"theme={scene.theme}")
    if scene.style:
        scene_parts.append(f"style={scene.style}")
    if scene.atmo:
        scene_parts.append(f"atmo={scene.atmo}")
    stmts.append(" ".join(scene_parts))

    # 2. palette (compact named master preset in v0.3, fallback to explicit #RRGGBB)
    if scene.palette:
        pal_key = tuple(c.upper() for c in scene.palette)
        preset_name = PALETTE_TUPLE_TO_NAME.get(pal_key)
        if preset_name is not None:
            stmts.append(f"palette {preset_name}")
        else:
            stmts.append("palette " + " ".join(pal_key))

    # 2b. optional 2.5D virtual camera rig
    if scene.cam is not None:
        cp = [
            "cam",
            f"zoom={_fmt_num(scene.cam.zoom[0])}..{_fmt_num(scene.cam.zoom[1])}",
        ]
        if scene.cam.rx != (0.0, 0.0):
            cp.append(f"rx={_fmt_num(scene.cam.rx[0])}..{_fmt_num(scene.cam.rx[1])}")
        if scene.cam.ry != (0.0, 0.0):
            cp.append(f"ry={_fmt_num(scene.cam.ry[0])}..{_fmt_num(scene.cam.ry[1])}")
        if scene.cam.pan != ((0.0, 0.0), (0.0, 0.0)):
            (px0, py0), (px1, py1) = scene.cam.pan
            cp.append(f"pan={_fmt_num(px0)},{_fmt_num(py0)}:{_fmt_num(px1)},{_fmt_num(py1)}")
        stmts.append(" ".join(cp))

    # 3. layers
    for layer in scene.layers:
        lp = [
            "layer",
            layer.id,
            f"kind={layer.kind}",
        ]
        if layer.text is not None:
            lp.append(f"text={_fmt_quoted(layer.text)}")
        elif layer.slot is not None:
            lp.append(f"slot={layer.slot}")
        if layer.sub is not None:
            lp.append(f"sub={_fmt_quoted(layer.sub)}")
        elif layer.sub_slot is not None:
            lp.append(f"sub_slot={layer.sub_slot}")
        if layer.icon is not None:
            lp.append(f"icon={layer.icon}")
        if layer.shape is not None:
            lp.append(f"shape={layer.shape}")
        if layer.data is not None:
            lp.append("data=" + ",".join(_fmt_num(x) for x in layer.data))
        if layer.val is not None:
            lp.append(f"val={_fmt_num(layer.val)}")
        if layer.z is not None:
            lp.append(f"z={_fmt_num(layer.z)}")
        if layer.tilt is not None:
            lp.append(f"tilt={_fmt_num(layer.tilt[0])},{_fmt_num(layer.tilt[1])}")
        lp.append(f"show={layer.show[0]}..{layer.show[1]}")
        if layer.fade is not None:
            lp.append(f"fade={layer.fade[0]}..{layer.fade[1]}")
        if layer.fade_out is not None:
            lp.append(f"fade_out={layer.fade_out[0]}..{layer.fade_out[1]}")
        if layer.center is not None:
            lp.append(f"pos={_fmt_num(layer.center[0])},{_fmt_num(layer.center[1])}")
        if layer.size is not None:
            lp.append(f"size={_fmt_num(layer.size[0])},{_fmt_num(layer.size[1])}")
        if layer.path is not None:
            p0, p1 = layer.path
            lp.append(f"move={_fmt_num(p0[0])},{_fmt_num(p0[1])}:{_fmt_num(p1[0])},{_fmt_num(p1[1])}")
        if layer.font_px is not None:
            lp.append(f"px={layer.font_px}")
        if layer.radius is not None:
            lp.append(f"radius={layer.radius}")
        if layer.stroke is not None:
            lp.append(f"stroke={layer.stroke}")
        if layer.alpha is not None:
            lp.append(f"alpha={_fmt_num(layer.alpha)}")
        if layer.allow_edge is not None:
            lp.append(f"edge={1 if layer.allow_edge else 0}")
        lp.append(f"color={layer.color}")
        if layer.text_color is not None:
            lp.append(f"text_color={layer.text_color}")
        stmts.append(" ".join(lp))

    # 4. springs
    for sp in scene.springs:
        stmts.append(
            " ".join(
                [
                    "spring",
                    f"target={sp.target}",
                    f"prop={sp.prop}",
                    f"from={_fmt_num(sp.from_val)}",
                    f"to={_fmt_num(sp.to_val)}",
                    f"at={sp.at}",
                    f"stiff={_fmt_num(sp.stiffness)}",
                    f"damp={_fmt_num(sp.damping)}",
                    f"mass={_fmt_num(sp.mass)}",
                ]
            )
        )

    # 5. keyframes
    for kf in scene.keyframes:
        f_str = ",".join(str(f) for f in kf.frames)
        v_str = ",".join(_fmt_num(v) for v in kf.values)
        stmts.append(f"keyframe target={kf.target} prop={kf.prop} frames={f_str} values={v_str}")

    # 6. checks
    chk_parts = ["check", f"readable={scene.checks.min_readable_frames}"]
    if scene.checks.no_overlap:
        pairs_str = ",".join(f"{a}/{b}" for a, b in scene.checks.no_overlap)
        chk_parts.append(f"no_overlap={pairs_str}")
    stmts.append(" ".join(chk_parts))

    result = "; ".join(stmts) + ";"
    assert_t5_safe(result)
    return result


def _parse_int(raw: str, field_name: str, idx: int, stmt: str) -> int:
    try:
        if "." in raw:
            raise ValueError("expected integer")
        return int(raw)
    except ValueError as exc:
        raise DSLSyntaxError(f"Invalid integer for '{field_name}': {raw!r}", idx, stmt) from exc


def _parse_float(raw: str, field_name: str, idx: int, stmt: str) -> float:
    try:
        return float(raw)
    except ValueError as exc:
        raise DSLSyntaxError(f"Invalid number for '{field_name}': {raw!r}", idx, stmt) from exc


def _parse_range(raw: str, field_name: str, idx: int, stmt: str) -> tuple[int, int]:
    if ".." not in raw:
        raise DSLSyntaxError(f"Expected 'start..end' range for '{field_name}', got {raw!r}", idx, stmt)
    parts = raw.split("..")
    if len(parts) != 2:
        raise DSLSyntaxError(f"Malformed range for '{field_name}': {raw!r}", idx, stmt)
    return (_parse_int(parts[0], field_name, idx, stmt), _parse_int(parts[1], field_name, idx, stmt))


def _parse_float_range(raw: str, field_name: str, idx: int, stmt: str) -> tuple[float, float]:
    if ".." not in raw:
        raise DSLSyntaxError(f"Expected 'v0..v1' range for '{field_name}', got {raw!r}", idx, stmt)
    parts = raw.split("..")
    if len(parts) != 2:
        raise DSLSyntaxError(f"Malformed float range for '{field_name}': {raw!r}", idx, stmt)
    return (_parse_float(parts[0], field_name, idx, stmt), _parse_float(parts[1], field_name, idx, stmt))


def _parse_pair_float(raw: str, field_name: str, idx: int, stmt: str) -> tuple[float, float]:
    parts = raw.split(",")
    if len(parts) != 2:
        raise DSLSyntaxError(f"Expected 'x,y' pair for '{field_name}', got {raw!r}", idx, stmt)
    return (_parse_float(parts[0], field_name, idx, stmt), _parse_float(parts[1], field_name, idx, stmt))


def _parse_kv_tokens(tokens: list[str], allowed_keys: set[str], idx: int, stmt: str) -> dict[str, str]:
    kv: dict[str, str] = {}
    for tok in tokens:
        if "=" not in tok:
            raise DSLSyntaxError(f"Expected key=value token, got {tok!r}", idx, stmt)
        k, v = tok.split("=", 1)
        if len(v) >= 2 and v[0] == '"' and v[-1] == '"':
            v = v[1:-1].strip()
        elif '"' in v:
            raise DSLSyntaxError(f"Malformed quotes in token {tok!r}", idx, stmt)
        if not k or not v:
            raise DSLSyntaxError(f"Empty key or value in token {tok!r}", idx, stmt)
        if k not in allowed_keys:
            raise DSLSyntaxError(f"Unknown attribute '{k}' (allowed: {sorted(allowed_keys)})", idx, stmt)
        if k in kv:
            raise DSLSyntaxError(f"Duplicate attribute '{k}'", idx, stmt)
        kv[k] = v
    return kv


def parse_mfdsl(dsl_text: str, slots: dict[str, str] | None = None) -> SceneSpec:
    """Parses an `MF-DSL v0.1` string into a `SceneSpec`."""
    if not isinstance(dsl_text, str) or not dsl_text.strip():
        raise DSLSyntaxError("Empty MF-DSL input")

    normalized = " ".join(dsl_text.strip().split())
    raw_stmts: list[str] = []
    buf: list[str] = []
    in_q = False
    for ch in normalized:
        if ch == '"':
            in_q = not in_q
            buf.append(ch)
        elif ch == ";" and not in_q:
            piece = "".join(buf).strip()
            if piece:
                raw_stmts.append(piece)
            buf = []
        else:
            buf.append(ch)
    if in_q:
        raise DSLSyntaxError("Unclosed double quote in MF-DSL input")
    tail_piece = "".join(buf).strip()
    if tail_piece:
        raw_stmts.append(tail_piece)
    if not raw_stmts:
        raise DSLSyntaxError("No statements found in MF-DSL input")

    has_scene_header = False
    fps = 30
    frames = 180
    size = (1920, 1080)
    safe = 0.05
    theme: str | None = None
    style: str | None = None
    atmo: str | None = None
    cam: CameraSpec | None = None
    palette: list[str] = []
    layers: list[LayerSpec] = []
    springs: list[SpringSpec] = []
    keyframes: list[KeyframeSpec] = []
    checks = ChecksSpec()

    for idx, stmt in enumerate(raw_stmts):
        tokens = _tokenize_stmt(stmt, idx)
        head = tokens[0]

        if head == "scene":
            if has_scene_header:
                raise DSLSyntaxError("Duplicate 'scene' header statement", idx, stmt)
            has_scene_header = True
            kv = _parse_kv_tokens(tokens[1:], {"fps", "frames", "size", "safe", "theme", "style", "atmo"}, idx, stmt)
            if "frames" not in kv:
                raise DSLSyntaxError("Missing required 'frames' in scene statement", idx, stmt)
            if "fps" in kv:
                fps = _parse_int(kv["fps"], "fps", idx, stmt)
            frames = _parse_int(kv["frames"], "frames", idx, stmt)
            if "size" in kv:
                if "x" not in kv["size"]:
                    raise DSLSyntaxError(f"Expected WxH for 'size', got {kv['size']!r}", idx, stmt)
                w_str, h_str = kv["size"].split("x", 1)
                size = (_parse_int(w_str, "size.w", idx, stmt), _parse_int(h_str, "size.h", idx, stmt))
            if "safe" in kv:
                safe = _parse_float(kv["safe"], "safe", idx, stmt)
            theme = kv.get("theme")
            style = kv.get("style")
            atmo = kv.get("atmo")

        elif head == "palette":
            if len(tokens) < 2:
                raise DSLSyntaxError("Palette statement requires a named preset or #RRGGBB colors", idx, stmt)
            for c in tokens[1:]:
                cand = c.split("=", 1)[1] if "=" in c and c.split("=", 1)[0] in ("preset", "name") else c
                preset_cols = NAMED_PALETTES.get(cand.lower())
                if preset_cols is not None:
                    palette.extend(preset_cols)
                elif HEX_COLOR_RE.match(c):
                    palette.append(c.upper())
                else:
                    raise DSLSyntaxError(
                        f"Invalid palette preset or hex color {c!r} (expected named preset or #RRGGBB)",
                        idx,
                        stmt,
                    )

        elif head == "cam":
            kv = _parse_kv_tokens(tokens[1:], {"zoom", "rx", "ry", "pan"}, idx, stmt)
            zoom_v = _parse_float_range(kv["zoom"], "cam.zoom", idx, stmt) if "zoom" in kv else (1.0, 1.0)
            rx_v = _parse_float_range(kv["rx"], "cam.rx", idx, stmt) if "rx" in kv else (0.0, 0.0)
            ry_v = _parse_float_range(kv["ry"], "cam.ry", idx, stmt) if "ry" in kv else (0.0, 0.0)
            pan_v = ((0.0, 0.0), (0.0, 0.0))
            if "pan" in kv:
                if ":" not in kv["pan"]:
                    raise DSLSyntaxError(f"Expected 'x0,y0:x1,y1' for 'pan', got {kv['pan']!r}", idx, stmt)
                p0_s, p1_s = kv["pan"].split(":", 1)
                pan_v = (_parse_pair_float(p0_s, "pan.from", idx, stmt), _parse_pair_float(p1_s, "pan.to", idx, stmt))
            cam = CameraSpec(zoom=zoom_v, rx=rx_v, ry=ry_v, pan=pan_v)

        elif head == "layer":
            if len(tokens) < 3:
                raise DSLSyntaxError("Layer statement requires layer <id> and attributes", idx, stmt)
            layer_id = tokens[1]
            if "=" in layer_id or not IDENT_RE.match(layer_id):
                raise DSLSyntaxError(f"Invalid layer identifier {layer_id!r}", idx, stmt)
            allowed = {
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
            kv = _parse_kv_tokens(tokens[2:], allowed, idx, stmt)
            if "kind" not in kv:
                raise DSLSyntaxError(f"Layer '{layer_id}' missing required 'kind'", idx, stmt)
            if "show" not in kv:
                raise DSLSyntaxError(f"Layer '{layer_id}' missing required 'show'", idx, stmt)

            move_val = None
            if "move" in kv:
                if ":" not in kv["move"]:
                    raise DSLSyntaxError(f"Expected 'x0,y0:x1,y1' for 'move', got {kv['move']!r}", idx, stmt)
                p0_s, p1_s = kv["move"].split(":", 1)
                move_val = (_parse_pair_float(p0_s, "move.from", idx, stmt), _parse_pair_float(p1_s, "move.to", idx, stmt))

            edge_val: bool | None = None
            if "edge" in kv:
                if kv["edge"] not in ("0", "1", "true", "false"):
                    raise DSLSyntaxError(f"Expected 0 or 1 for 'edge', got {kv['edge']!r}", idx, stmt)
                edge_val = kv["edge"] in ("1", "true")

            data_list: list[float] | None = None
            if "data" in kv:
                parts = [p for p in kv["data"].split(",") if p]
                if not parts:
                    raise DSLSyntaxError("Empty 'data' list", idx, stmt)
                data_list = [_parse_float(p, "data", idx, stmt) for p in parts]

            layers.append(
                LayerSpec(
                    id=layer_id,
                    kind=kv["kind"],
                    show=_parse_range(kv["show"], "show", idx, stmt),
                    color=_parse_int(kv["color"], "color", idx, stmt) if "color" in kv else 1,
                    slot=kv.get("slot"),
                    sub_slot=kv.get("sub_slot"),
                    text=kv.get("text"),
                    sub=kv.get("sub"),
                    icon=kv.get("icon"),
                    shape=kv.get("shape"),
                    data=data_list,
                    val=_parse_float(kv["val"], "val", idx, stmt) if "val" in kv else None,
                    z=_parse_float(kv["z"], "z", idx, stmt) if "z" in kv else None,
                    tilt=_parse_pair_float(kv["tilt"], "tilt", idx, stmt) if "tilt" in kv else None,
                    fade=_parse_range(kv["fade"], "fade", idx, stmt) if "fade" in kv else None,
                    fade_out=_parse_range(kv["fade_out"], "fade_out", idx, stmt) if "fade_out" in kv else None,
                    center=_parse_pair_float(kv["pos"], "pos", idx, stmt) if "pos" in kv else None,
                    size=_parse_pair_float(kv["size"], "size", idx, stmt) if "size" in kv else None,
                    path=move_val,
                    font_px=_parse_int(kv["px"], "px", idx, stmt) if "px" in kv else None,
                    radius=_parse_int(kv["radius"], "radius", idx, stmt) if "radius" in kv else None,
                    stroke=_parse_int(kv["stroke"], "stroke", idx, stmt) if "stroke" in kv else None,
                    alpha=_parse_float(kv["alpha"], "alpha", idx, stmt) if "alpha" in kv else None,
                    allow_edge=edge_val,
                    text_color=_parse_int(kv["text_color"], "text_color", idx, stmt) if "text_color" in kv else None,
                )
            )

        elif head == "spring":
            kv = _parse_kv_tokens(
                tokens[1:],
                {"target", "prop", "from", "to", "at", "stiff", "damp", "mass"},
                idx,
                stmt,
            )
            for req in ("target", "prop", "from", "to"):
                if req not in kv:
                    raise DSLSyntaxError(f"Spring missing required '{req}'", idx, stmt)
            springs.append(
                SpringSpec(
                    target=kv["target"],
                    prop=kv["prop"],
                    from_val=_parse_float(kv["from"], "from", idx, stmt),
                    to_val=_parse_float(kv["to"], "to", idx, stmt),
                    at=_parse_int(kv["at"], "at", idx, stmt) if "at" in kv else 0,
                    stiffness=_parse_float(kv["stiff"], "stiff", idx, stmt) if "stiff" in kv else 140.0,
                    damping=_parse_float(kv["damp"], "damp", idx, stmt) if "damp" in kv else 18.0,
                    mass=_parse_float(kv["mass"], "mass", idx, stmt) if "mass" in kv else 1.0,
                )
            )

        elif head == "keyframe":
            kv = _parse_kv_tokens(tokens[1:], {"target", "prop", "frames", "values"}, idx, stmt)
            for req in ("target", "prop", "frames", "values"):
                if req not in kv:
                    raise DSLSyntaxError(f"Keyframe missing required '{req}'", idx, stmt)
            f_list = [_parse_int(x, "frames", idx, stmt) for x in kv["frames"].split(",") if x]
            v_list = [_parse_float(x, "values", idx, stmt) for x in kv["values"].split(",") if x]
            if len(f_list) < 2 or len(f_list) != len(v_list):
                raise DSLSyntaxError("Keyframe 'frames' and 'values' must have equal length >= 2", idx, stmt)
            keyframes.append(KeyframeSpec(target=kv["target"], prop=kv["prop"], frames=f_list, values=v_list))

        elif head == "check":
            kv = _parse_kv_tokens(tokens[1:], {"readable", "no_overlap", "overlap"}, idx, stmt)
            min_read = _parse_int(kv["readable"], "readable", idx, stmt) if "readable" in kv else 60
            pairs: list[tuple[str, str]] = []
            if "overlap" in kv and kv["overlap"].lower() not in ("0", "none", "auto", "false"):
                raise DSLSyntaxError(f"Expected overlap=0 in check, got {kv['overlap']!r}", idx, stmt)
            if "no_overlap" in kv and kv["no_overlap"].lower() not in ("none", "0", "auto"):
                for item in kv["no_overlap"].split(","):
                    if "/" not in item:
                        raise DSLSyntaxError(f"Expected 'layerA/layerB' in no_overlap, got {item!r}", idx, stmt)
                    a, b = item.split("/", 1)
                    if not a or not b:
                        raise DSLSyntaxError(f"Empty layer ID in no_overlap pair {item!r}", idx, stmt)
                    pairs.append((a, b))
            checks = ChecksSpec(min_readable_frames=min_read, no_overlap=pairs)

        else:
            raise DSLSyntaxError(
                f"Unknown statement keyword {head!r} (expected scene, palette, layer, spring, keyframe, check)",
                idx,
                stmt,
            )

    if not has_scene_header:
        raise DSLSyntaxError("Missing required 'scene' header statement")

    return SceneSpec(
        fps=fps,
        frames=frames,
        size=size,
        safe=safe,
        palette=palette or ["#081F47", "#408AEF", "#B6F7FF", "#FFFFFF"],
        slots=dict(slots) if slots else {},
        layers=layers,
        springs=springs,
        keyframes=keyframes,
        checks=checks,
        theme=theme,
        style=style,
        atmo=atmo,
        cam=cam,
    )
