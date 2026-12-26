/**
 * 1:1 TypeScript mirror of `dsl/kinematics.py`.
 * Guarantees bit-exact alignment between Python constraint verification and Remotion rendering.
 */

import {
  AABB,
  FrameLayerState,
  KeyframeSpec,
  LayerKind,
  LayerSpec,
  resolveLayerSub,
  resolveLayerText,
  SceneSpec,
  SpringSpec,
} from "./types";

const DEFAULT_EDGE_ALLOWED = new Set<LayerKind>([
  "skyline",
  "train",
  "line",
  "cursor",
  "motif_band",
]);
const NARROW_CHARS = new Set(["i", "I", "l", "1", "|", ".", ",", ":", ";", "!", "'", "`"]);
export const PERSPECTIVE_PX = 1300;
export const Z_PLANE_PX = 90;

export function effectiveAllowEdge(layer: LayerSpec): boolean {
  if (typeof layer.allowEdge === "boolean") {
    return layer.allowEdge;
  }
  return DEFAULT_EDGE_ALLOWED.has(layer.kind);
}

export function evalSpringValue(frame: number, fps: number, sp: SpringSpec): number {
  const at = sp.at ?? 0;
  if (frame <= at) {
    return sp.from;
  }
  const t = (frame - at) / Math.max(1, fps);
  const m = Math.max(1e-4, sp.mass ?? 1.0);
  const k = Math.max(1e-4, sp.stiffness ?? 140.0);
  const c = Math.max(0.0, sp.damping ?? 18.0);

  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2.0 * Math.sqrt(k * m));

  let progress = 1.0;
  if (zeta < 1.0 - 1e-6) {
    const omegaD = omega0 * Math.sqrt(1.0 - zeta * zeta);
    const envelope = Math.exp(-zeta * omega0 * t);
    progress =
      1.0 -
      envelope *
        (Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
  } else if (zeta <= 1.0 + 1e-6) {
    progress = 1.0 - Math.exp(-omega0 * t) * (1.0 + omega0 * t);
  } else {
    const disc = Math.sqrt(zeta * zeta - 1.0);
    const r1 = -omega0 * (zeta - disc);
    const r2 = -omega0 * (zeta + disc);
    progress = 1.0 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
  }

  return sp.from + (sp.to - sp.from) * progress;
}

export function evalKeyframeValue(frame: number, kf: KeyframeSpec): number {
  const { frames, values } = kf;
  if (frame <= frames[0]) return values[0];
  if (frame >= frames[frames.length - 1]) return values[values.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    const f0 = frames[i];
    const f1 = frames[i + 1];
    if (frame >= f0 && frame <= f1) {
      if (f1 === f0) return values[i + 1];
      const alpha = (frame - f0) / (f1 - f0);
      return values[i] + (values[i + 1] - values[i]) * alpha;
    }
  }
  return values[values.length - 1];
}

export function estimateTextBoxNorm(
  text: string,
  fontPx: number,
  canvasSize: [number, number]
): [number, number] {
  const wCanvas = Math.max(1, canvasSize[0]);
  const hCanvas = Math.max(1, canvasSize[1]);
  let units = 0.42;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 0x2e80) {
      units += 1.04;
    } else if (ch === " ") {
      units += 0.34;
    } else if (NARROW_CHARS.has(ch)) {
      units += 0.38;
    } else if (ch >= "A" && ch <= "Z") {
      units += 0.73;
    } else {
      units += 0.6;
    }
  }
  const widthPx = Math.max(fontPx * 0.6, units * fontPx);
  const heightPx = fontPx * 1.24;
  return [widthPx / wCanvas, heightPx / hCanvas];
}

export function defaultLayerBaseSize(
  layer: LayerSpec,
  slots: Record<string, string>,
  canvasSize: [number, number]
): [number, number] {
  const wCanvas = Math.max(1, canvasSize[0]);
  const hCanvas = Math.max(1, canvasSize[1]);
  if (
    layer.kind === "text" ||
    layer.kind === "blur_text" ||
    layer.kind === "shimmer_text"
  ) {
    if (layer.size) return layer.size;
    const text = resolveLayerText(layer, slots, "");
    return estimateTextBoxNorm(text, layer.fontPx ?? 72, canvasSize);
  }
  if (layer.size) return layer.size;
  switch (layer.kind) {
    case "title_card": {
      const title = resolveLayerText(layer, slots, "Title");
      const sub = resolveLayerSub(layer, slots, "") ?? "";
      const tPx = layer.fontPx ?? 116;
      const sPx = Math.max(20, Math.round(tPx * 0.24));
      const [tw] = estimateTextBoxNorm(title, tPx, canvasSize);
      const [sw] = sub ? estimateTextBoxNorm(sub, sPx, canvasSize) : [0];
      const hPx = tPx * 1.25 + (sub ? sPx * 1.6 + 38 : 0) + 28;
      return [Math.max(tw, sw * 1.12, 0.22), hPx / hCanvas];
    }
    case "stat_card": {
      const affix = resolveLayerText(layer, slots, "");
      const numStr = `${Math.round(layer.val ?? 98)}${affix.replace("|", "")}`;
      const sub = resolveLayerSub(layer, slots, "METRIC") || "METRIC";
      const nPx = layer.fontPx ?? 156;
      const lPx = Math.max(20, Math.round(nPx * 0.16));
      const [nw] = estimateTextBoxNorm(numStr, nPx, canvasSize);
      const [lw] = estimateTextBoxNorm(sub, lPx, canvasSize);
      const hPx = nPx * 1.15 + lPx * 1.6 + 64;
      return [Math.max(nw, lw * 1.14, 0.24), hPx / hCanvas];
    }
    case "pulse_pill": {
      const label = resolveLayerText(layer, slots, "LIVE");
      const px = layer.fontPx ?? 20;
      const [tw] = estimateTextBoxNorm(label, px, canvasSize);
      return [tw * 1.16 + 56 / wCanvas, Math.max(44, px * 1.8) / hCanvas];
    }
    case "onda_chart": {
      const rows = layer.data ? layer.data.length : 3;
      const hPx = rows * 52 + 24;
      return [0.48, Math.max(0.22, hPx / hCanvas)];
    }
    case "bento_grid":
      return [0.58, 0.44];
    case "code_block":
      return [0.48, 0.36];
    case "spotlight_card":
      return [0.34, 0.3];
    case "lower_third":
      return [0.36, 0.12];
    case "node_graph":
      return [0.46, 0.48];
    case "line_chart":
      return [0.46, 0.42];
    case "terminal":
      return [0.48, 0.38];
    case "code_diff":
      return [0.48, 0.38];
    case "studio_window":
      return [0.58, 0.54];
    case "progress_steps":
      return [0.62, 0.14];
    case "pie_card":
      return [0.28, 0.34];
    case "cursor":
      return [0.04, 0.06];
    case "callout": {
      const label = resolveLayerText(layer, slots, "NOTE");
      const px = layer.fontPx ?? 20;
      const [tw] = estimateTextBoxNorm(label, px, canvasSize);
      return [Math.max(0.14, tw + 40 / wCanvas), Math.max(46, px * 2.1) / hCanvas];
    }
    case "motif_band":
      return [1.0, 240 / hCanvas];
    case "poster_title": {
      const rawTitle = resolveLayerText(layer, slots, "TITLE");
      const lines = rawTitle
        .split("|")
        .map((ln) => ln.trim())
        .filter(Boolean);
      const safeLines = lines.length > 0 ? lines : ["TITLE"];
      const sub = resolveLayerSub(layer, slots, "") ?? "";
      const tPx = layer.fontPx ?? 136;
      const sPx = Math.max(24, Math.round(tPx * 0.28));
      const maxLw = Math.max(
        ...safeLines.map((ln) => estimateTextBoxNorm(ln, tPx, canvasSize)[0])
      );
      const [sw] = sub ? estimateTextBoxNorm(sub, sPx, canvasSize) : [0];
      const extraRule = layer.shape === "rounded" ? 44 : 16;
      const hPx =
        safeLines.length * (tPx * 1.18) +
        (sub ? sPx * 1.65 + 24 : 0) +
        extraRule;
      return [Math.min(0.9, Math.max(maxLw, sw * 1.08, 0.2)), hPx / hCanvas];
    }
    case "viewfinder":
      return [880 / wCanvas, 880 / hCanvas];
    case "track_lanes":
      return [0.88, 0.72];
    case "stopwatch_dial":
      return [868 / wCanvas, 868 / hCanvas];
    case "timeline_editor":
      return [0.88, 0.84];
    case "filmstrip_stats":
      return [0.9, 0.86];
    case "kinetic_flip":
      return [0.76, 0.42];
    case "process_flow":
      return [0.84, 0.44];
    case "layer_explode":
      return [0.82, 0.5];
    case "split_vs":
      return [0.84, 0.46];
    case "handscroll_stage":
      return [0.88, 0.5];
    case "skyline":
      return [1.0, 0.56];
    case "train":
      return [0.42, 0.14];
    case "rect":
      return [0.36, 0.22];
    case "metric":
      return [0.36, 0.3];
    case "chart":
      return [0.44, 0.38];
    case "ring":
      return [260 / wCanvas, 260 / hCanvas];
    case "icon":
      return [168 / wCanvas, 168 / hCanvas];
    case "badge": {
      const text = resolveLayerText(layer, slots, "TAG");
      const px = layer.fontPx ?? 28;
      const iconExtra = layer.icon ? (px * 1.15) / wCanvas : 0;
      const [tw, th] = estimateTextBoxNorm(text, px, canvasSize);
      const padW = (px * 1.5) / wCanvas;
      return [tw + padW + iconExtra, th * 1.55];
    }
    case "line": {
      const thickness = Math.max(4, layer.stroke ?? 4) / hCanvas;
      return [0.4, thickness];
    }
    default:
      return [0.25, 0.15];
  }
}

export function defaultLayerCenter(layer: LayerSpec): [number, number] {
  if (layer.center) return layer.center;
  if (layer.kind === "skyline") return [0.5, 0.72];
  if (layer.kind === "train") return [0.5, 0.75];
  if (layer.kind === "badge") return [0.5, 0.14];
  if (layer.kind === "lower_third") return [0.26, 0.84];
  if (layer.kind === "motif_band") return [0.5, 120 / 1080];
  return [0.5, 0.5];
}

export function aabbIntersects(a: AABB, b: AABB, eps = 1e-6): boolean {
  return (
    a.xMin < b.xMax - eps &&
    a.xMax > b.xMin + eps &&
    a.yMin < b.yMax - eps &&
    a.yMax > b.yMin + eps
  );
}

export interface EvaluatedCameraState {
  zoom: number;
  rx: number;
  ry: number;
  panX: number;
  panY: number;
}

export function evaluateCameraAtFrame(
  frame: number,
  scene: SceneSpec
): EvaluatedCameraState {
  if (!scene.cam) {
    return { zoom: 1, rx: 0, ry: 0, panX: 0, panY: 0 };
  }
  const zoomRange = scene.cam.zoom ?? [1, 1];
  const rxRange = scene.cam.rx ?? [0, 0];
  const ryRange = scene.cam.ry ?? [0, 0];
  const panRange = scene.cam.pan ?? [
    [0, 0],
    [0, 0],
  ];
  const prog = Math.max(0, Math.min(1, frame / Math.max(1, scene.frames - 1)));
  const rotProg = 1 - Math.pow(1 - prog, 2.2);
  const dollyProg = 0.35 * prog + 0.65 * rotProg;
  return {
    zoom: zoomRange[0] + (zoomRange[1] - zoomRange[0]) * dollyProg,
    rx: rxRange[0] + (rxRange[1] - rxRange[0]) * rotProg,
    ry: ryRange[0] + (ryRange[1] - ryRange[0]) * rotProg,
    panX: panRange[0][0] + (panRange[1][0] - panRange[0][0]) * dollyProg,
    panY: panRange[0][1] + (panRange[1][1] - panRange[0][1]) * dollyProg,
  };
}

export function project25dAabb(
  cx: number,
  cy: number,
  effW: number,
  effH: number,
  layer: LayerSpec,
  scene: SceneSpec,
  frame: number
): AABB {
  if (!scene.cam && layer.z === undefined && !layer.tilt) {
    return {
      xMin: cx - effW / 2,
      yMin: cy - effH / 2,
      xMax: cx + effW / 2,
      yMax: cy + effH / 2,
    };
  }
  const wPx = Math.max(1, scene.size[0]);
  const hPx = Math.max(1, scene.size[1]);
  const cam = evaluateCameraAtFrame(frame, scene);
  const totRx = ((cam.rx + (layer.tilt?.[0] ?? 0)) * Math.PI) / 180;
  const totRy = ((cam.ry + (layer.tilt?.[1] ?? 0)) * Math.PI) / 180;
  const zPx = (layer.z ?? 0) * Z_PLANE_PX;
  const panXPx = cam.panX * wPx;
  const panYPx = cam.panY * hPx;

  const cosX = Math.cos(totRx);
  const sinX = Math.sin(totRx);
  const cosY = Math.cos(totRy);
  const sinY = Math.sin(totRy);

  const x0Px = (cx - effW / 2) * wPx - wPx / 2;
  const x1Px = (cx + effW / 2) * wPx - wPx / 2;
  const y0Px = (cy - effH / 2) * hPx - hPx / 2;
  const y1Px = (cy + effH / 2) * hPx - hPx / 2;

  const corners: [number, number][] = [
    [x0Px, y0Px],
    [x1Px, y0Px],
    [x1Px, y1Px],
    [x0Px, y1Px],
  ];
  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;
  for (const [u, v] of corners) {
    const rx1 = u * cosY;
    const ry1 = v;
    const rz1 = -u * sinY;
    const rx2 = rx1;
    const ry2 = ry1 * cosX - rz1 * sinX;
    const rz2 = ry1 * sinX + rz1 * cosX;
    const tx = rx2 * cam.zoom + panXPx;
    const ty = ry2 * cam.zoom + panYPx;
    const tz = rz2 + zPx;
    const wDiv = Math.max(0.2, 1 - tz / PERSPECTIVE_PX);
    const sx = (wPx / 2 + tx / wDiv) / wPx;
    const sy = (hPx / 2 + ty / wDiv) / hPx;
    if (sx < xMin) xMin = sx;
    if (sx > xMax) xMax = sx;
    if (sy < yMin) yMin = sy;
    if (sy > yMax) yMax = sy;
  }
  return { xMin, yMin, xMax, yMax };
}

export function evaluateLayerAtFrame(
  frame: number,
  layer: LayerSpec,
  scene: SceneSpec
): FrameLayerState {
  const [start, end] = layer.show;
  if (frame < start || frame >= end) {
    return {
      frame,
      layerId: layer.id,
      kind: layer.kind,
      visible: false,
      opacity: 0,
      scale: 1,
      cx: 0,
      cy: 0,
      baseWidth: 0,
      baseHeight: 0,
      bbox: { xMin: 0, yMin: 0, xMax: 0, yMax: 0 },
      safeViolation: false,
    };
  }

  let [cx, cy] = defaultLayerCenter(layer);
  if (layer.path) {
    const [[x0, y0], [x1, y1]] = layer.path;
    let prog: number;
    if (layer.kind === "cursor") {
      const rawP = Math.min(1, Math.max(0, (frame - start) / 22));
      prog = 1 - Math.pow(1 - rawP, 3);
    } else {
      const span = Math.max(1, end - start);
      prog = (frame - start) / span;
    }
    cx = x0 + (x1 - x0) * prog;
    cy = y0 + (y1 - y0) * prog;
  }

  let opacity = layer.alpha ?? 1.0;
  const ondaKinds = new Set<LayerKind>([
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
  ]);
  if (layer.fade) {
    const [fi0, fi1] = layer.fade;
    if (frame <= fi0) opacity *= 0;
    else if (frame < fi1) opacity *= (frame - fi0) / Math.max(1, fi1 - fi0);
  } else if (ondaKinds.has(layer.kind)) {
    const rampEnd = Math.min(end, start + 16);
    if (frame < rampEnd) {
      opacity *= (frame - start + 1) / Math.max(1, rampEnd - start + 1);
    }
  }
  if (layer.fadeOut) {
    const [fo0, fo1] = layer.fadeOut;
    if (frame >= fo1) opacity *= 0;
    else if (frame > fo0) opacity *= 1.0 - (frame - fo0) / Math.max(1, fo1 - fo0);
  }

  let scale = 1.0;
  for (const kf of scene.keyframes ?? []) {
    if (kf.target !== layer.id) continue;
    const v = evalKeyframeValue(frame, kf);
    if (kf.prop === "opacity") opacity = v;
    else if (kf.prop === "scale") scale = v;
    else if (kf.prop === "x") cx = v;
    else if (kf.prop === "y") cy = v;
  }

  for (const sp of scene.springs ?? []) {
    if (sp.target !== layer.id) continue;
    const v = evalSpringValue(frame, scene.fps, sp);
    if (sp.prop === "opacity") opacity = v;
    else if (sp.prop === "scale") scale = v;
    else if (sp.prop === "x") cx = v;
    else if (sp.prop === "y") cy = v;
  }

  opacity = Math.max(0, Math.min(1, opacity));
  const [baseW, baseH] = defaultLayerBaseSize(layer, scene.slots, scene.size);
  const effW = Math.max(0, baseW * Math.max(0, scale));
  const effH = Math.max(0, baseH * Math.max(0, scale));
  const bbox: AABB = project25dAabb(cx, cy, effW, effH, layer, scene, frame);
  const visible = opacity > 0.05 && effW > 0 && effH > 0;
  const safeMin = scene.safe;
  const safeMax = 1.0 - scene.safe;
  const inSafe =
    bbox.xMin >= safeMin - 1e-5 &&
    bbox.xMax <= safeMax + 1e-5 &&
    bbox.yMin >= safeMin - 1e-5 &&
    bbox.yMax <= safeMax + 1e-5;

  return {
    frame,
    layerId: layer.id,
    kind: layer.kind,
    visible,
    opacity,
    scale,
    cx,
    cy,
    baseWidth: baseW,
    baseHeight: baseH,
    bbox,
    safeViolation: visible && !effectiveAllowEdge(layer) && !inSafe,
  };
}
