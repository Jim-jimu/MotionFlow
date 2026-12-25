/**
 * TypeScript bidirectional MF-DSL v0.1 parser & formatter (mirrors `dsl/parser.py`).
 */

import {
  CameraSpec,
  ChecksSpec,
  IconShape,
  KeyframeSpec,
  LayerKind,
  LayerSpec,
  lookupNamedPalette,
  MotionProp,
  resolveNamedPalette,
  SceneAtmo,
  SceneSpec,
  SpringSpec,
} from "./types";

function fmtNum(val: number): string {
  const rounded = Math.round(val * 10000) / 10000;
  if (Object.is(rounded, -0)) return "0";
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function fmtQuoted(val: string): string {
  const clean = val.replace(/"/g, "'").replace(/;/g, ",").replace(/\s+/g, " ").trim();
  return `"${clean}"`;
}

function splitQuotesAware(input: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (const ch of input) {
    if (ch === '"') {
      inQ = !inQ;
      cur += ch;
    } else if (ch === sep && !inQ) {
      const trimmed = cur.trim();
      if (trimmed) out.push(trimmed);
      cur = "";
    } else {
      cur += ch;
    }
  }
  const tail = cur.trim();
  if (tail) out.push(tail);
  return out;
}

function unquote(v: string): string {
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    return v.slice(1, -1).trim();
  }
  return v;
}

export function formatMfDsl(scene: SceneSpec): string {
  const stmts: string[] = [];

  const sceneParts = [
    "scene",
    `fps=${scene.fps}`,
    `frames=${scene.frames}`,
    `size=${scene.size[0]}x${scene.size[1]}`,
    `safe=${fmtNum(scene.safe)}`,
  ];
  if (scene.theme) sceneParts.push(`theme=${scene.theme}`);
  if (scene.style) sceneParts.push(`style=${scene.style}`);
  if (scene.atmo) sceneParts.push(`atmo=${scene.atmo}`);
  stmts.push(sceneParts.join(" "));

  if (scene.palette.length > 0) {
    const preset = lookupNamedPalette(scene.palette);
    stmts.push(
      preset
        ? `palette ${preset}`
        : `palette ${scene.palette.map((c) => c.toUpperCase()).join(" ")}`
    );
  }

  if (scene.cam) {
    const z = scene.cam.zoom ?? [1, 1];
    const cp = ["cam", `zoom=${fmtNum(z[0])}..${fmtNum(z[1])}`];
    if (scene.cam.rx && (scene.cam.rx[0] !== 0 || scene.cam.rx[1] !== 0)) {
      cp.push(`rx=${fmtNum(scene.cam.rx[0])}..${fmtNum(scene.cam.rx[1])}`);
    }
    if (scene.cam.ry && (scene.cam.ry[0] !== 0 || scene.cam.ry[1] !== 0)) {
      cp.push(`ry=${fmtNum(scene.cam.ry[0])}..${fmtNum(scene.cam.ry[1])}`);
    }
    if (
      scene.cam.pan &&
      (scene.cam.pan[0][0] !== 0 ||
        scene.cam.pan[0][1] !== 0 ||
        scene.cam.pan[1][0] !== 0 ||
        scene.cam.pan[1][1] !== 0)
    ) {
      const [p0, p1] = scene.cam.pan;
      cp.push(`pan=${fmtNum(p0[0])},${fmtNum(p0[1])}:${fmtNum(p1[0])},${fmtNum(p1[1])}`);
    }
    stmts.push(cp.join(" "));
  }

  for (const layer of scene.layers) {
    const lp = ["layer", layer.id, `kind=${layer.kind}`];
    if (layer.text !== undefined) lp.push(`text=${fmtQuoted(layer.text)}`);
    else if (layer.slot !== undefined) lp.push(`slot=${layer.slot}`);
    if (layer.sub !== undefined) lp.push(`sub=${fmtQuoted(layer.sub)}`);
    else if (layer.subSlot !== undefined) lp.push(`sub_slot=${layer.subSlot}`);
    if (layer.icon !== undefined) lp.push(`icon=${layer.icon}`);
    if (layer.shape !== undefined) lp.push(`shape=${layer.shape}`);
    if (layer.data !== undefined) lp.push(`data=${layer.data.map(fmtNum).join(",")}`);
    if (layer.val !== undefined) lp.push(`val=${fmtNum(layer.val)}`);
    if (layer.z !== undefined) lp.push(`z=${fmtNum(layer.z)}`);
    if (layer.tilt) lp.push(`tilt=${fmtNum(layer.tilt[0])},${fmtNum(layer.tilt[1])}`);
    lp.push(`show=${layer.show[0]}..${layer.show[1]}`);
    if (layer.fade) lp.push(`fade=${layer.fade[0]}..${layer.fade[1]}`);
    if (layer.fadeOut) lp.push(`fade_out=${layer.fadeOut[0]}..${layer.fadeOut[1]}`);
    if (layer.center) lp.push(`pos=${fmtNum(layer.center[0])},${fmtNum(layer.center[1])}`);
    if (layer.size) lp.push(`size=${fmtNum(layer.size[0])},${fmtNum(layer.size[1])}`);
    if (layer.path) {
      const [p0, p1] = layer.path;
      lp.push(`move=${fmtNum(p0[0])},${fmtNum(p0[1])}:${fmtNum(p1[0])},${fmtNum(p1[1])}`);
    }
    if (layer.fontPx !== undefined) lp.push(`px=${layer.fontPx}`);
    if (layer.radius !== undefined) lp.push(`radius=${layer.radius}`);
    if (layer.stroke !== undefined) lp.push(`stroke=${layer.stroke}`);
    if (layer.alpha !== undefined) lp.push(`alpha=${fmtNum(layer.alpha)}`);
    if (layer.allowEdge !== undefined) lp.push(`edge=${layer.allowEdge ? 1 : 0}`);
    lp.push(`color=${layer.color ?? 1}`);
    if (layer.textColor !== undefined) lp.push(`text_color=${layer.textColor}`);
    stmts.push(lp.join(" "));
  }

  for (const sp of scene.springs ?? []) {
    stmts.push(
      [
        "spring",
        `target=${sp.target}`,
        `prop=${sp.prop}`,
        `from=${fmtNum(sp.from)}`,
        `to=${fmtNum(sp.to)}`,
        `at=${sp.at ?? 0}`,
        `stiff=${fmtNum(sp.stiffness ?? 140)}`,
        `damp=${fmtNum(sp.damping ?? 18)}`,
        `mass=${fmtNum(sp.mass ?? 1)}`,
      ].join(" ")
    );
  }

  for (const kf of scene.keyframes ?? []) {
    stmts.push(
      `keyframe target=${kf.target} prop=${kf.prop} frames=${kf.frames.join(",")} values=${kf.values
        .map(fmtNum)
        .join(",")}`
    );
  }

  const minReadable = scene.checks?.minReadableFrames ?? 60;
  const chkParts = ["check", `readable=${minReadable}`];
  if (scene.checks?.noOverlap && scene.checks.noOverlap.length > 0) {
    chkParts.push(
      `no_overlap=${scene.checks.noOverlap.map(([a, b]) => `${a}/${b}`).join(",")}`
    );
  }
  stmts.push(chkParts.join(" "));

  return `${stmts.join("; ")};`;
}

function parseRange(raw: string): [number, number] {
  const [a, b] = raw.split("..").map((v) => parseInt(v, 10));
  if (Number.isNaN(a) || Number.isNaN(b)) {
    throw new Error(`Invalid range: ${raw}`);
  }
  return [a, b];
}

function parseFloatRange(raw: string): [number, number] {
  const [a, b] = raw.split("..").map((v) => parseFloat(v));
  if (Number.isNaN(a) || Number.isNaN(b)) {
    throw new Error(`Invalid float range: ${raw}`);
  }
  return [a, b];
}

function parsePair(raw: string): [number, number] {
  const [a, b] = raw.split(",").map((v) => parseFloat(v));
  if (Number.isNaN(a) || Number.isNaN(b)) {
    throw new Error(`Invalid pair: ${raw}`);
  }
  return [a, b];
}

export function parseMfDsl(
  dslText: string,
  slots: Record<string, string> = {}
): SceneSpec {
  const normalized = dslText.trim().replace(/\s+/g, " ");
  const stmts = splitQuotesAware(normalized, ";");

  let fps = 30;
  let frames = 180;
  let size: [number, number] = [1920, 1080];
  let safe = 0.05;
  let theme: string | undefined;
  let style: string | undefined;
  let atmo: SceneAtmo | undefined;
  let cam: CameraSpec | undefined;
  const palette: string[] = [];
  const layers: LayerSpec[] = [];
  const springs: SpringSpec[] = [];
  const keyframes: KeyframeSpec[] = [];
  let checks: ChecksSpec = { minReadableFrames: 60, noOverlap: [] };

  for (const stmt of stmts) {
    const tokens = splitQuotesAware(stmt, " ");
    const head = tokens[0];
    if (head === "scene") {
      for (const tok of tokens.slice(1)) {
        const [k, v] = tok.split("=");
        if (k === "fps") fps = parseInt(v, 10);
        else if (k === "frames") frames = parseInt(v, 10);
        else if (k === "size") {
          const [w, h] = v.split("x").map((n) => parseInt(n, 10));
          size = [w, h];
        } else if (k === "safe") safe = parseFloat(v);
        else if (k === "theme") theme = v;
        else if (k === "style") style = v;
        else if (k === "atmo") atmo = v as SceneAtmo;
      }
    } else if (head === "palette") {
      for (const c of tokens.slice(1)) {
        const named = resolveNamedPalette(c);
        if (named) palette.push(...named);
        else palette.push(c.toUpperCase());
      }
    } else if (head === "cam") {
      const kv: Record<string, string> = {};
      for (const tok of tokens.slice(1)) {
        const [k, v] = tok.split("=");
        kv[k] = v;
      }
      cam = {
        zoom: kv.zoom ? parseFloatRange(kv.zoom) : [1, 1],
        rx: kv.rx ? parseFloatRange(kv.rx) : [0, 0],
        ry: kv.ry ? parseFloatRange(kv.ry) : [0, 0],
        pan: kv.pan
          ? (() => {
              const [p0, p1] = kv.pan.split(":");
              return [parsePair(p0), parsePair(p1)] as [[number, number], [number, number]];
            })()
          : [
              [0, 0],
              [0, 0],
            ],
      };
    } else if (head === "layer") {
      const id = tokens[1];
      const kv: Record<string, string> = {};
      for (const tok of tokens.slice(2)) {
        const eq = tok.indexOf("=");
        if (eq > 0) {
          kv[tok.slice(0, eq)] = unquote(tok.slice(eq + 1));
        }
      }
      const layer: LayerSpec = {
        id,
        kind: kv.kind as LayerKind,
        show: parseRange(kv.show),
        color: kv.color !== undefined ? parseInt(kv.color, 10) : 1,
      };
      if (kv.text) layer.text = kv.text;
      if (kv.sub) layer.sub = kv.sub;
      if (kv.slot) layer.slot = kv.slot;
      if (kv.sub_slot) layer.subSlot = kv.sub_slot;
      if (kv.icon) layer.icon = kv.icon;
      if (kv.shape) layer.shape = kv.shape as IconShape;
      if (kv.data) layer.data = kv.data.split(",").map((n) => parseFloat(n));
      if (kv.val !== undefined) layer.val = parseFloat(kv.val);
      if (kv.z !== undefined) layer.z = parseFloat(kv.z);
      if (kv.tilt) layer.tilt = parsePair(kv.tilt);
      if (kv.fade) layer.fade = parseRange(kv.fade);
      if (kv.fade_out) layer.fadeOut = parseRange(kv.fade_out);
      if (kv.pos) layer.center = parsePair(kv.pos);
      if (kv.size) layer.size = parsePair(kv.size);
      if (kv.move) {
        const [p0, p1] = kv.move.split(":");
        layer.path = [parsePair(p0), parsePair(p1)];
      }
      if (kv.px !== undefined) layer.fontPx = parseInt(kv.px, 10);
      if (kv.radius !== undefined) layer.radius = parseInt(kv.radius, 10);
      if (kv.stroke !== undefined) layer.stroke = parseInt(kv.stroke, 10);
      if (kv.alpha !== undefined) layer.alpha = parseFloat(kv.alpha);
      if (kv.edge !== undefined) layer.allowEdge = kv.edge === "1" || kv.edge === "true";
      if (kv.text_color !== undefined) layer.textColor = parseInt(kv.text_color, 10);
      layers.push(layer);
    } else if (head === "spring") {
      const kv: Record<string, string> = {};
      for (const tok of tokens.slice(1)) {
        const [k, v] = tok.split("=");
        kv[k] = v;
      }
      springs.push({
        target: kv.target,
        prop: kv.prop as MotionProp,
        from: parseFloat(kv.from),
        to: parseFloat(kv.to),
        at: kv.at !== undefined ? parseInt(kv.at, 10) : 0,
        stiffness: kv.stiff !== undefined ? parseFloat(kv.stiff) : 140,
        damping: kv.damp !== undefined ? parseFloat(kv.damp) : 18,
        mass: kv.mass !== undefined ? parseFloat(kv.mass) : 1,
      });
    } else if (head === "keyframe") {
      const kv: Record<string, string> = {};
      for (const tok of tokens.slice(1)) {
        const [k, v] = tok.split("=");
        kv[k] = v;
      }
      keyframes.push({
        target: kv.target,
        prop: kv.prop as MotionProp,
        frames: kv.frames.split(",").map((n) => parseInt(n, 10)),
        values: kv.values.split(",").map((n) => parseFloat(n)),
      });
    } else if (head === "check") {
      const kv: Record<string, string> = {};
      for (const tok of tokens.slice(1)) {
        const [k, v] = tok.split("=");
        kv[k] = v;
      }
      checks = {
        minReadableFrames: kv.readable !== undefined ? parseInt(kv.readable, 10) : 60,
        noOverlap:
          kv.no_overlap && !["none", "0", "auto"].includes(kv.no_overlap.toLowerCase())
            ? kv.no_overlap.split(",").map((pair) => {
                const [a, b] = pair.split("/");
                return [a, b];
              })
            : [],
      };
    }
  }

  return {
    fps,
    frames,
    size,
    safe,
    theme,
    style,
    atmo,
    cam,
    palette: palette.length ? palette : ["#081F47", "#408AEF", "#B6F7FF", "#FFFFFF"],
    slots: { ...slots },
    layers,
    springs: springs.length ? springs : undefined,
    keyframes: keyframes.length ? keyframes : undefined,
    checks,
  };
}
