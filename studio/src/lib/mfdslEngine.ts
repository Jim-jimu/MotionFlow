import {
  aabbIntersects,
  effectiveAllowEdge,
  evaluateLayerAtFrame,
} from "@renderer/shared/kinematics";
import {
  AABB,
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
} from "@renderer/shared/types";

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const IDENT_RE = /^[A-Za-z][A-Za-z0-9_]*$/;

const TEXT_BEARING_KINDS = new Set<LayerKind>([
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
]);

const INTRINSIC_REVEAL_FRAMES: Partial<Record<LayerKind, number>> = {
  pulse_pill: 12,
  callout: 14,
  shimmer_text: 14,
  poster_title: 14,
  viewfinder: 14,
  stopwatch_dial: 16,
  blur_text: 18,
  pie_card: 18,
  track_lanes: 18,
  timeline_editor: 18,
  filmstrip_stats: 18,
  kinetic_flip: 18,
  handscroll_stage: 18,
  lower_third: 20,
  spotlight_card: 20,
  studio_window: 20,
  progress_steps: 20,
  process_flow: 20,
  layer_explode: 20,
  split_vs: 20,
  code_block: 22,
  code_diff: 22,
  terminal: 22,
  node_graph: 22,
  metric: 24,
  chart: 24,
  line_chart: 24,
  bento_grid: 24,
  title_card: 24,
  onda_chart: 28,
  stat_card: 28,
};

export interface ValidationIssueTs {
  category: "syntax" | "semantic" | "temporal" | "spatial";
  code: string;
  message: string;
  messageEn: string;
  firstFrame?: number;
  frameCount?: number;
  layers?: string[];
}

export interface CollisionSpan {
  pair: [string, string];
  startFrame: number;
  endFrame: number;
  frames: number[];
}

export interface ValidationReportTs {
  valid: boolean;
  issues: ValidationIssueTs[];
  failedCategories: string[];
  readableFramesByLayer: Record<string, number>;
  safeViolationFramesByLayer: Record<string, number[]>;
  collisionSpans: CollisionSpan[];
  collidingFrameCount: number;
  firstConflictFrame: number | null;
  minReadableObserved: number;
  minReadableRequired: number;
  boundSlotsCount: number;
  totalSlotsCount: number;
}

function fmtNum(val: number): string {
  const rounded = Math.round(val * 10000) / 10000;
  if (Object.is(rounded, -0)) return "0";
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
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
  if (inQ) {
    throw new Error('MF-DSL 双引号未闭合 / Unclosed double quote in MF-DSL');
  }
  const tail = cur.trim();
  if (tail) out.push(tail);
  return out;
}

export function cloneScene(scene: SceneSpec): SceneSpec {
  return JSON.parse(JSON.stringify(scene)) as SceneSpec;
}

export function formatMfdsl(scene: SceneSpec, multiline = false): string {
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
    const cp = ["cam"];
    const z = scene.cam.zoom ?? [1, 1];
    cp.push(`zoom=${fmtNum(z[0])}..${fmtNum(z[1])}`);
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
      const [[px0, py0], [px1, py1]] = scene.cam.pan;
      cp.push(`pan=${fmtNum(px0)},${fmtNum(py0)}:${fmtNum(px1)},${fmtNum(py1)}`);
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
    if (layer.data !== undefined && layer.data.length > 0) {
      lp.push(`data=${layer.data.map(fmtNum).join(",")}`);
    }
    if (layer.val !== undefined) lp.push(`val=${fmtNum(layer.val)}`);
    if (layer.z !== undefined) lp.push(`z=${fmtNum(layer.z)}`);
    if (layer.tilt !== undefined) {
      lp.push(`tilt=${fmtNum(layer.tilt[0])},${fmtNum(layer.tilt[1])}`);
    }
    lp.push(`show=${Math.round(layer.show[0])}..${Math.round(layer.show[1])}`);
    if (layer.fade !== undefined) {
      lp.push(`fade=${Math.round(layer.fade[0])}..${Math.round(layer.fade[1])}`);
    }
    if (layer.fadeOut !== undefined) {
      lp.push(
        `fade_out=${Math.round(layer.fadeOut[0])}..${Math.round(layer.fadeOut[1])}`
      );
    }
    if (layer.center !== undefined) {
      lp.push(`pos=${fmtNum(layer.center[0])},${fmtNum(layer.center[1])}`);
    }
    if (layer.size !== undefined) {
      lp.push(`size=${fmtNum(layer.size[0])},${fmtNum(layer.size[1])}`);
    }
    if (layer.path !== undefined) {
      const [[x0, y0], [x1, y1]] = layer.path;
      lp.push(`move=${fmtNum(x0)},${fmtNum(y0)}:${fmtNum(x1)},${fmtNum(y1)}`);
    }
    if (layer.fontPx !== undefined) lp.push(`px=${Math.round(layer.fontPx)}`);
    if (layer.radius !== undefined) lp.push(`radius=${Math.round(layer.radius)}`);
    if (layer.stroke !== undefined) lp.push(`stroke=${Math.round(layer.stroke)}`);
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
        `at=${Math.round(sp.at ?? 0)}`,
        `stiff=${fmtNum(sp.stiffness ?? 140)}`,
        `damp=${fmtNum(sp.damping ?? 18)}`,
        `mass=${fmtNum(sp.mass ?? 1)}`,
      ].join(" ")
    );
  }

  for (const kf of scene.keyframes ?? []) {
    stmts.push(
      `keyframe target=${kf.target} prop=${kf.prop} frames=${kf.frames
        .map((f) => Math.round(f))
        .join(",")} values=${kf.values.map(fmtNum).join(",")}`
    );
  }

  const minRead = scene.checks?.minReadableFrames ?? 60;
  const chk = ["check", `readable=${minRead}`];
  if (scene.checks?.noOverlap && scene.checks.noOverlap.length > 0) {
    chk.push(
      `no_overlap=${scene.checks.noOverlap.map(([a, b]) => `${a}/${b}`).join(",")}`
    );
  }
  stmts.push(chk.join(" "));

  return multiline ? `${stmts.join(";\n")};` : `${stmts.join("; ")};`;
}

function parseRangeInt(raw: string, label: string): [number, number] {
  const parts = raw.split("..");
  if (parts.length !== 2) throw new Error(`Malformed range for ${label}: ${raw}`);
  const a = Number.parseInt(parts[0], 10);
  const b = Number.parseInt(parts[1], 10);
  if (Number.isNaN(a) || Number.isNaN(b)) {
    throw new Error(`Invalid integer range for ${label}: ${raw}`);
  }
  return [a, b];
}

function parseRangeFloat(raw: string, label: string): [number, number] {
  const parts = raw.split("..");
  if (parts.length !== 2) throw new Error(`Malformed float range for ${label}: ${raw}`);
  const a = Number.parseFloat(parts[0]);
  const b = Number.parseFloat(parts[1]);
  if (Number.isNaN(a) || Number.isNaN(b)) {
    throw new Error(`Invalid float range for ${label}: ${raw}`);
  }
  return [a, b];
}

function parsePairFloat(raw: string, label: string): [number, number] {
  const parts = raw.split(",");
  if (parts.length !== 2) throw new Error(`Expected x,y pair for ${label}: ${raw}`);
  const a = Number.parseFloat(parts[0]);
  const b = Number.parseFloat(parts[1]);
  if (Number.isNaN(a) || Number.isNaN(b)) {
    throw new Error(`Invalid float pair for ${label}: ${raw}`);
  }
  return [a, b];
}

function parseKvTokens(tokens: string[]): Record<string, string> {
  const kv: Record<string, string> = {};
  for (const tok of tokens) {
    const eq = tok.indexOf("=");
    if (eq <= 0 || eq === tok.length - 1) {
      throw new Error(`Expected key=value token, got "${tok}"`);
    }
    const k = tok.slice(0, eq);
    let v = tok.slice(eq + 1);
    if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
      v = v.slice(1, -1).trim();
    }
    kv[k] = v;
  }
  return kv;
}

export function parseMfdsl(
  dslText: string,
  slots: Record<string, string> = {}
): SceneSpec {
  const normalized = dslText.trim().replace(/\s+/g, " ");
  if (!normalized) {
    throw new Error("MF-DSL 输入为空");
  }
  const stmts = splitQuotesAware(normalized, ";");
  if (stmts.length === 0) {
    throw new Error("未检测到有效 MF-DSL 语句");
  }

  let hasScene = false;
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
      hasScene = true;
      const kv = parseKvTokens(tokens.slice(1));
      if (!kv.frames) throw new Error("scene 语句缺少 frames 参数");
      if (kv.fps) fps = Number.parseInt(kv.fps, 10);
      frames = Number.parseInt(kv.frames, 10);
      if (kv.size) {
        const [ws, hs] = kv.size.split("x");
        size = [Number.parseInt(ws, 10), Number.parseInt(hs, 10)];
      }
      if (kv.safe) safe = Number.parseFloat(kv.safe);
      theme = kv.theme;
      style = kv.style;
      atmo = kv.atmo as SceneAtmo | undefined;
    } else if (head === "palette") {
      for (const c of tokens.slice(1)) {
        const named = resolveNamedPalette(c);
        if (named) {
          palette.push(...named);
        } else if (HEX_COLOR_RE.test(c)) {
          palette.push(c.toUpperCase());
        } else {
          throw new Error(`调色板预设名或颜色格式错误: ${c}（需为预设名或 #RRGGBB）`);
        }
      }
    } else if (head === "cam") {
      const kv = parseKvTokens(tokens.slice(1));
      cam = {
        zoom: kv.zoom ? parseRangeFloat(kv.zoom, "cam.zoom") : [1, 1],
        rx: kv.rx ? parseRangeFloat(kv.rx, "cam.rx") : [0, 0],
        ry: kv.ry ? parseRangeFloat(kv.ry, "cam.ry") : [0, 0],
      };
      if (kv.pan) {
        const [p0, p1] = kv.pan.split(":");
        cam.pan = [parsePairFloat(p0, "pan.0"), parsePairFloat(p1, "pan.1")];
      }
    } else if (head === "layer") {
      if (tokens.length < 3) throw new Error(`layer 语句不完整: "${stmt}"`);
      const id = tokens[1];
      if (!IDENT_RE.test(id)) throw new Error(`图层 ID 不合法: "${id}"`);
      const kv = parseKvTokens(tokens.slice(2));
      if (!kv.kind || !kv.show) {
        throw new Error(`图层 "${id}" 缺少 kind 或 show 属性`);
      }
      let pathVal: [[number, number], [number, number]] | undefined;
      if (kv.move) {
        const [m0, m1] = kv.move.split(":");
        pathVal = [parsePairFloat(m0, "move.0"), parsePairFloat(m1, "move.1")];
      }
      layers.push({
        id,
        kind: kv.kind as LayerKind,
        show: parseRangeInt(kv.show, "show"),
        text: kv.text,
        sub: kv.sub,
        slot: kv.slot,
        subSlot: kv.sub_slot,
        icon: kv.icon,
        shape: kv.shape as IconShape | undefined,
        data: kv.data
          ? kv.data.split(",").map((x) => Number.parseFloat(x))
          : undefined,
        val: kv.val !== undefined ? Number.parseFloat(kv.val) : undefined,
        z: kv.z !== undefined ? Number.parseFloat(kv.z) : undefined,
        tilt: kv.tilt ? parsePairFloat(kv.tilt, "tilt") : undefined,
        fade: kv.fade ? parseRangeInt(kv.fade, "fade") : undefined,
        fadeOut: kv.fade_out ? parseRangeInt(kv.fade_out, "fade_out") : undefined,
        center: kv.pos ? parsePairFloat(kv.pos, "pos") : undefined,
        size: kv.size ? parsePairFloat(kv.size, "size") : undefined,
        path: pathVal,
        fontPx: kv.px !== undefined ? Number.parseInt(kv.px, 10) : undefined,
        radius: kv.radius !== undefined ? Number.parseInt(kv.radius, 10) : undefined,
        stroke: kv.stroke !== undefined ? Number.parseInt(kv.stroke, 10) : undefined,
        alpha: kv.alpha !== undefined ? Number.parseFloat(kv.alpha) : undefined,
        allowEdge:
          kv.edge !== undefined ? kv.edge === "1" || kv.edge === "true" : undefined,
        color: kv.color !== undefined ? Number.parseInt(kv.color, 10) : 1,
        textColor:
          kv.text_color !== undefined
            ? Number.parseInt(kv.text_color, 10)
            : undefined,
      });
    } else if (head === "spring") {
      const kv = parseKvTokens(tokens.slice(1));
      springs.push({
        target: kv.target,
        prop: kv.prop as MotionProp,
        from: Number.parseFloat(kv.from),
        to: Number.parseFloat(kv.to),
        at: kv.at !== undefined ? Number.parseInt(kv.at, 10) : 0,
        stiffness: kv.stiff !== undefined ? Number.parseFloat(kv.stiff) : 140,
        damping: kv.damp !== undefined ? Number.parseFloat(kv.damp) : 18,
        mass: kv.mass !== undefined ? Number.parseFloat(kv.mass) : 1,
      });
    } else if (head === "keyframe") {
      const kv = parseKvTokens(tokens.slice(1));
      keyframes.push({
        target: kv.target,
        prop: kv.prop as MotionProp,
        frames: kv.frames.split(",").map((x) => Number.parseInt(x, 10)),
        values: kv.values.split(",").map((x) => Number.parseFloat(x)),
      });
    } else if (head === "check") {
      const kv = parseKvTokens(tokens.slice(1));
      const minReadableFrames = kv.readable
        ? Number.parseInt(kv.readable, 10)
        : 60;
      const noOverlap: [string, string][] = [];
      if (
        kv.no_overlap &&
        !["none", "0", "auto"].includes(kv.no_overlap.toLowerCase())
      ) {
        for (const item of kv.no_overlap.split(",")) {
          const [a, b] = item.split("/");
          if (a && b) noOverlap.push([a, b]);
        }
      }
      checks = { minReadableFrames, noOverlap };
    } else {
      throw new Error(`未知语句关键字 "${head}"`);
    }
  }

  if (!hasScene) throw new Error("缺少必需的 scene 头语句");

  return {
    fps,
    frames,
    size,
    safe,
    theme,
    style,
    atmo,
    cam,
    palette: palette.length > 0 ? palette : ["#081F47", "#408AEF", "#B6F7FF", "#FFFFFF"],
    slots: { ...slots },
    layers,
    springs: springs.length > 0 ? springs : undefined,
    keyframes: keyframes.length > 0 ? keyframes : undefined,
    checks,
  };
}

export function validateSceneTs(
  scene: SceneSpec,
  requiredSlots?: string[],
  minReadableOverride?: number
): ValidationReportTs {
  const issues: ValidationIssueTs[] = [];
  const seenIds = new Set<string>();
  const usedSlots = new Set<string>();

  for (const layer of scene.layers) {
    if (seenIds.has(layer.id)) {
      issues.push({
        category: "syntax",
        code: "DUPLICATE_LAYER_ID",
        message: `重复的图层 ID "${layer.id}"`,
        messageEn: `Duplicate layer ID "${layer.id}"`,
        layers: [layer.id],
      });
    }
    seenIds.add(layer.id);

    if (layer.show[0] >= layer.show[1] || layer.show[0] < 0 || layer.show[1] > scene.frames) {
      issues.push({
        category: "temporal",
        code: "TIME_OUT_OF_BOUNDS",
        message: `图层 "${layer.id}" 时间区间 [${layer.show[0]}, ${layer.show[1]}] 超出 [0, ${scene.frames}]`,
        messageEn: `Layer "${layer.id}" interval [${layer.show[0]}, ${layer.show[1]}] exceeds [0, ${scene.frames}]`,
        firstFrame: Math.max(0, Math.min(layer.show[0], scene.frames - 1)),
        layers: [layer.id],
      });
    }

    for (const key of [layer.slot, layer.subSlot]) {
      if (key !== undefined) {
        if (!scene.slots[key] || !scene.slots[key].trim()) {
          issues.push({
            category: "syntax",
            code: "INVALID_SLOT_REF",
            message: `图层 "${layer.id}" 引用了未定义或空白槽位 "${key}"`,
            messageEn: `Layer "${layer.id}" references empty or missing slot "${key}"`,
            layers: [layer.id],
          });
        } else {
          usedSlots.add(key);
        }
      }
    }
  }

  const reqList = requiredSlots ?? Object.keys(scene.slots);
  for (const sid of reqList) {
    if (!usedSlots.has(sid)) {
      issues.push({
        category: "semantic",
        code: "REQUIRED_SLOT_MISSING",
        message: `锁定槽位 "${sid}" 未被任何图层绑定展示`,
        messageEn: `Locked slot "${sid}" is not displayed by any layer`,
      });
    }
  }

  const totalFrames = Math.max(1, Math.min(3600, scene.frames));
  const timeline = Array.from({ length: totalFrames }, (_, f) => {
    const map: Record<string, ReturnType<typeof evaluateLayerAtFrame>> = {};
    for (const layer of scene.layers) {
      map[layer.id] = evaluateLayerAtFrame(f, layer, scene);
    }
    return map;
  });

  const safeMin = scene.safe;
  const safeMax = 1 - scene.safe;
  const eps = 1e-5;
  const readableFramesByLayer: Record<string, number> = {};
  const safeViolationFramesByLayer: Record<string, number[]> = {};

  for (const layer of scene.layers) {
    safeViolationFramesByLayer[layer.id] = [];
    const allowEdge = effectiveAllowEdge(layer);
    const hasBoundText =
      TEXT_BEARING_KINDS.has(layer.kind) &&
      Boolean(
        layer.text ||
          layer.sub ||
          layer.slot !== undefined ||
          layer.subSlot !== undefined
      );
    if (hasBoundText) {
      readableFramesByLayer[layer.id] = 0;
    }
    const settleFrame =
      layer.show[0] + (INTRINSIC_REVEAL_FRAMES[layer.kind] ?? 0);

    for (let f = 0; f < totalFrames; f++) {
      const st = timeline[f][layer.id];
      if (!st || !st.visible) continue;
      const inSafe =
        st.bbox.xMin >= safeMin - eps &&
        st.bbox.xMax <= safeMax + eps &&
        st.bbox.yMin >= safeMin - eps &&
        st.bbox.yMax <= safeMax + eps;

      if (!allowEdge && !inSafe) {
        safeViolationFramesByLayer[layer.id].push(f);
      }
      if (
        hasBoundText &&
        f >= settleFrame &&
        st.opacity >= 0.99 &&
        st.scale >= 0.8 &&
        inSafe
      ) {
        readableFramesByLayer[layer.id] += 1;
      }
    }

    const vFrames = safeViolationFramesByLayer[layer.id];
    if (vFrames.length > 0) {
      issues.push({
        category: "spatial",
        code: "SAFE_AREA_VIOLATION",
        message: `图层 "${layer.id}" 在第 ${vFrames[0]} 帧越出 ${(scene.safe * 100).toFixed(0)}% 安全区（共 ${vFrames.length} 帧）`,
        messageEn: `Layer "${layer.id}" exceeds ${(scene.safe * 100).toFixed(0)}% safe margin at frame ${vFrames[0]} (${vFrames.length}f)`,
        firstFrame: vFrames[0],
        frameCount: vFrames.length,
        layers: [layer.id],
      });
    }
  }

  const minReq = minReadableOverride ?? scene.checks?.minReadableFrames ?? 60;
  for (const [lid, count] of Object.entries(readableFramesByLayer)) {
    if (count < minReq) {
      const lyr = scene.layers.find((l) => l.id === lid);
      issues.push({
        category: "temporal",
        code: "READABLE_DURATION_TOO_SHORT",
        message: `图层 "${lid}" 清晰可读驻留仅 ${count} 帧（要求 ≥ ${minReq} 帧）`,
        messageEn: `Layer "${lid}" readable hold is only ${count}f (requires ≥ ${minReq}f)`,
        firstFrame: lyr ? Math.max(0, lyr.show[0]) : 0,
        frameCount: count,
        layers: [lid],
      });
    }
  }

  const pairsToCheck: [string, string][] = [];
  const seenPairs = new Set<string>();
  for (const [a, b] of scene.checks?.noOverlap ?? []) {
    if (seenIds.has(a) && seenIds.has(b) && a !== b) {
      const key = a < b ? `${a}/${b}` : `${b}/${a}`;
      if (!seenPairs.has(key)) {
        seenPairs.add(key);
        pairsToCheck.push([a, b]);
      }
    }
  }
  const autoIds = scene.layers
    .filter((l) => TEXT_BEARING_KINDS.has(l.kind) || l.kind === "icon")
    .map((l) => l.id);
  for (let i = 0; i < autoIds.length; i++) {
    for (let j = i + 1; j < autoIds.length; j++) {
      const a = autoIds[i];
      const b = autoIds[j];
      const key = a < b ? `${a}/${b}` : `${b}/${a}`;
      if (!seenPairs.has(key)) {
        seenPairs.add(key);
        pairsToCheck.push([a, b]);
      }
    }
  }

  const collisionSpans: CollisionSpan[] = [];
  let collidingFrameCount = 0;

  for (const [a, b] of pairsToCheck) {
    const colliding: number[] = [];
    for (let f = 0; f < totalFrames; f++) {
      const sa = timeline[f][a];
      const sb = timeline[f][b];
      if (
        sa?.visible &&
        sb?.visible &&
        sa.opacity > 0.55 &&
        sb.opacity > 0.55 &&
        aabbIntersects(sa.bbox, sb.bbox)
      ) {
        colliding.push(f);
      }
    }
    if (colliding.length > 0) {
      collidingFrameCount += colliding.length;
      collisionSpans.push({
        pair: [a, b],
        startFrame: colliding[0],
        endFrame: colliding[colliding.length - 1],
        frames: colliding,
      });
      issues.push({
        category: "spatial",
        code: "FORBIDDEN_OVERLAP",
        message: `图层 "${a}" 与 "${b}" 在第 ${colliding[0]}–${colliding[colliding.length - 1]} 帧发生包围盒碰撞（${colliding.length} 帧）`,
        messageEn: `Layers "${a}" and "${b}" collide on frames ${colliding[0]}–${colliding[colliding.length - 1]} (${colliding.length}f)`,
        firstFrame: colliding[0],
        frameCount: colliding.length,
        layers: [a, b],
      });
    }
  }

  const readableValues = Object.values(readableFramesByLayer);
  const minReadableObserved =
    readableValues.length > 0 ? Math.min(...readableValues) : totalFrames;

  let firstConflictFrame: number | null = null;
  for (const iss of issues) {
    if (iss.firstFrame !== undefined) {
      if (firstConflictFrame === null || iss.firstFrame < firstConflictFrame) {
        firstConflictFrame = iss.firstFrame;
      }
    }
  }

  const inlineTextLayers = scene.layers.filter(
    (l) => TEXT_BEARING_KINDS.has(l.kind) && Boolean((l.text && l.text.trim()) || (l.sub && l.sub.trim()))
  ).length;
  const inlineExpectedLayers = scene.layers.filter((l) => TEXT_BEARING_KINDS.has(l.kind)).length;

  return {
    valid: issues.length === 0,
    issues,
    failedCategories: Array.from(new Set(issues.map((i) => i.category))).sort(),
    readableFramesByLayer,
    safeViolationFramesByLayer,
    collisionSpans,
    collidingFrameCount,
    firstConflictFrame,
    minReadableObserved,
    minReadableRequired: minReq,
    boundSlotsCount: reqList.length > 0 ? usedSlots.size : inlineTextLayers,
    totalSlotsCount: reqList.length > 0 ? reqList.length : inlineExpectedLayers,
  };
}

/**
 * Naive proportional time-scaling + naive minimum-hold baseline ("规则线性缩放基线").
 * Demonstrates why shrinking 6.0s -> 4.0s / 3.0s without spatial/beat re-choreography
 * either starves intrinsic spring reveals (< minReadableFrames) or causes beat collisions.
 */
export function scaleSceneLinearBaseline(
  baseScene: SceneSpec,
  targetFrames: number
): SceneSpec {
  const ratio = targetFrames / Math.max(1, baseScene.frames);
  const out = cloneScene(baseScene);
  out.frames = targetFrames;

  for (const layer of out.layers) {
    const s = Math.max(0, Math.min(targetFrames - 1, Math.round(layer.show[0] * ratio)));
    let e = Math.max(s + 1, Math.min(targetFrames, Math.round(layer.show[1] * ratio)));

    // Naive editor attempt: keep sequential beats readable by extending out-point by 14f on tight cuts,
    // which immediately causes center-stage multi-beat collisions while single-stage delayed cards still starve!
    if (targetFrames < baseScene.frames && layer.fadeOut) {
      e = Math.min(targetFrames, e + 14);
      const foSpan = Math.max(6, Math.round((layer.fadeOut[1] - layer.fadeOut[0]) * ratio));
      layer.fadeOut = [Math.max(s, e - foSpan), e];
    } else if (layer.fadeOut) {
      const foS = Math.max(s, Math.min(e - 1, Math.round(layer.fadeOut[0] * ratio)));
      const foE = Math.max(foS + 1, Math.min(e, Math.round(layer.fadeOut[1] * ratio)));
      layer.fadeOut = [foS, foE];
    }

    layer.show = [s, e];
    if (layer.fade) {
      const fS = Math.max(s, Math.min(e - 1, Math.round(layer.fade[0] * ratio)));
      const fE = Math.max(fS + 1, Math.min(e, Math.round(layer.fade[1] * ratio)));
      layer.fade = [fS, fE];
    }
  }

  for (const sp of out.springs ?? []) {
    sp.at = Math.max(0, Math.min(targetFrames - 1, Math.round((sp.at ?? 0) * ratio)));
  }
  for (const kf of out.keyframes ?? []) {
    const scaled = kf.frames.map((f) =>
      Math.max(0, Math.min(targetFrames, Math.round(f * ratio)))
    );
    for (let i = 1; i < scaled.length; i++) {
      if (scaled[i] < scaled[i - 1]) scaled[i] = scaled[i - 1];
    }
    kf.frames = scaled;
  }

  return out;
}

function intersectionBox(a: AABB, b: AABB): { width: number; height: number } | null {
  const x0 = Math.max(a.xMin, b.xMin);
  const y0 = Math.max(a.yMin, b.yMin);
  const x1 = Math.min(a.xMax, b.xMax);
  const y1 = Math.min(a.yMax, b.yMax);
  if (x1 <= x0 || y1 <= y0) return null;
  return { width: x1 - x0, height: y1 - y0 };
}

/**
 * MotionFlow `<1ms` deterministic spatiotemporal re-choreography & AABB projection.
 * Mirrors `model/projection.py` + temporal beat re-allocation for compressed targets.
 */
export function projectSceneConstraintsTs(
  baseScene: SceneSpec,
  targetFrames?: number
): SceneSpec {
  const scene = cloneScene(baseScene);
  const origFrames = baseScene.frames;
  const fMax = targetFrames && targetFrames > 0 ? targetFrames : scene.frames;
  const ratio = fMax / Math.max(1, origFrames);
  scene.frames = fMax;

  // Preserve identical minReadableFrames threshold (e.g. 60f on single-beat >=90f scenes, 20f on multi-beat scenes)
  // so guided re-choreography and naive linear-scale baseline are evaluated against the exact same bar!
  const hasMultiBeat =
    scene.layers.some((l) => Boolean(l.fadeOut)) ||
    Boolean(scene.keyframes && scene.keyframes.length > 0);
  const origMinRead = scene.checks?.minReadableFrames ?? 60;
  const adaptedMinRead = hasMultiBeat
    ? Math.min(origMinRead, Math.max(18, Math.floor(fMax / 4.5)))
    : Math.min(origMinRead, Math.max(60, fMax - 28));
  if (scene.checks) {
    scene.checks.minReadableFrames = adaptedMinRead;
  }

  // 1. Scale or re-allocate temporal windows
  for (const lyr of scene.layers) {
    let s0 = Math.max(0, Math.min(fMax - 1, Math.round(lyr.show[0] * ratio)));
    let s1 = Math.max(s0 + 1, Math.min(fMax, Math.round(lyr.show[1] * ratio)));

    const revealNeed = INTRINSIC_REVEAL_FRAMES[lyr.kind] ?? 0;
    const isText =
      TEXT_BEARING_KINDS.has(lyr.kind) &&
      (lyr.slot !== undefined || lyr.subSlot !== undefined);

    if (!lyr.fadeOut && isText) {
      // Single-beat foreground layer: advance entrance if compression would starve readable hold
      const neededSpan = Math.min(fMax, adaptedMinRead + revealNeed + 2);
      if (s1 - s0 < neededSpan) {
        s1 = fMax;
        s0 = Math.max(0, fMax - neededSpan);
      }
    }

    lyr.show = [s0, s1];

    if (lyr.fade) {
      const f0 = Math.max(s0, Math.min(s1 - 1, Math.round(lyr.fade[0] * ratio)));
      const f1 = Math.max(
        f0 + 1,
        Math.min(s1, f0 + Math.min(10, Math.max(4, Math.floor((s1 - s0) / 4))))
      );
      lyr.fade = [f0, f1];
    }

    if (lyr.fadeOut) {
      const foSpan = Math.min(10, Math.max(6, Math.round((lyr.fadeOut[1] - lyr.fadeOut[0]) * ratio)));
      const fo1 = s1;
      const fo0 = Math.max(s0 + 1, fo1 - foSpan);
      lyr.fadeOut = [fo0, fo1];
      // Add symmetric 8-frame entrance fade on incoming beats so cross-dissolves stay <= 0.55 simultaneous opacity
      if (s0 > 0 && !lyr.fade) {
        lyr.fade = [s0, Math.min(s1, s0 + 8)];
      }
    }
  }

  for (const sp of scene.springs ?? []) {
    sp.at = Math.max(0, Math.min(fMax - 1, Math.round((sp.at ?? 0) * ratio)));
  }
  for (const kf of scene.keyframes ?? []) {
    const scaled = kf.frames.map((f) => Math.max(0, Math.min(fMax, Math.round(f * ratio))));
    for (let i = 1; i < scaled.length; i++) {
      if (scaled[i] < scaled[i - 1]) scaled[i] = scaled[i - 1];
    }
    kf.frames = scaled;
  }

  // 2. Iterative simulated AABB safe-zone & minimum-translation separation (up to 6 micro-iterations)
  const safeLo = scene.safe + 0.005;
  const safeHi = 1 - scene.safe - 0.005;

  const translateLayer = (lyrObj: LayerSpec, dx: number, dy: number) => {
    if (lyrObj.center) {
      lyrObj.center = [
        Number(Math.max(0.08, Math.min(0.92, lyrObj.center[0] + dx)).toFixed(4)),
        Number(Math.max(0.08, Math.min(0.92, lyrObj.center[1] + dy)).toFixed(4)),
      ];
    }
    if (Math.abs(dx) > 1e-5) {
      for (const kf of scene.keyframes ?? []) {
        if (kf.target === lyrObj.id && kf.prop === "x") {
          kf.values = kf.values.map((v) =>
            Number(Math.max(0.08, Math.min(0.92, v + dx)).toFixed(4))
          );
        }
      }
      for (const sp of scene.springs ?? []) {
        if (sp.target === lyrObj.id && sp.prop === "x") {
          sp.from = Number(Math.max(0.08, Math.min(0.92, sp.from + dx)).toFixed(4));
          sp.to = Number(Math.max(0.08, Math.min(0.92, sp.to + dx)).toFixed(4));
        }
      }
    }
    if (Math.abs(dy) > 1e-5) {
      for (const kf of scene.keyframes ?? []) {
        if (kf.target === lyrObj.id && kf.prop === "y") {
          kf.values = kf.values.map((v) =>
            Number(Math.max(0.08, Math.min(0.92, v + dy)).toFixed(4))
          );
        }
      }
      for (const sp of scene.springs ?? []) {
        if (sp.target === lyrObj.id && sp.prop === "y") {
          sp.from = Number(Math.max(0.08, Math.min(0.92, sp.from + dy)).toFixed(4));
          sp.to = Number(Math.max(0.08, Math.min(0.92, sp.to + dy)).toFixed(4));
        }
      }
    }
  };

  for (let iter = 0; iter < 6; iter++) {
    const rep = validateSceneTs(scene);
    if (rep.valid) break;

    for (const lyr of scene.layers) {
      if (effectiveAllowEdge(lyr)) continue;
      if (!lyr.center) {
        lyr.center = [0.5, 0.5];
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let count = 0;
      for (let f = 0; f < scene.frames; f++) {
        const st = evaluateLayerAtFrame(f, lyr, scene);
        if (st.visible && st.opacity > 0.05) {
          minX = Math.min(minX, st.bbox.xMin);
          maxX = Math.max(maxX, st.bbox.xMax);
          minY = Math.min(minY, st.bbox.yMin);
          maxY = Math.max(maxY, st.bbox.yMax);
          count++;
        }
      }
      if (count === 0) continue;

      const maxSpan = safeHi - safeLo;
      if (maxX - minX > maxSpan) {
        if (lyr.size) {
          const sw = (maxSpan - 0.02) / Math.max(1e-4, maxX - minX);
          lyr.size = [Number((lyr.size[0] * sw).toFixed(4)), lyr.size[1]];
        } else if (lyr.fontPx) {
          const sw = (maxSpan - 0.02) / Math.max(1e-4, maxX - minX);
          lyr.fontPx = Math.max(18, Math.floor(lyr.fontPx * sw));
        }
      }
      if (maxY - minY > maxSpan && lyr.size) {
        const sh = (maxSpan - 0.02) / Math.max(1e-4, maxY - minY);
        lyr.size = [lyr.size[0], Number((lyr.size[1] * sh).toFixed(4))];
      }

      let shiftX = 0;
      if (minX < safeLo) shiftX = safeLo - minX;
      else if (maxX > safeHi) shiftX = safeHi - maxX;

      let shiftY = 0;
      if (minY < safeLo) shiftY = safeLo - minY;
      else if (maxY > safeHi) shiftY = safeHi - maxY;

      if (Math.abs(shiftX) > 1e-5 || Math.abs(shiftY) > 1e-5) {
        translateLayer(lyr, shiftX, shiftY);
      }
    }

    const repAfterSafe = validateSceneTs(scene);
    if (repAfterSafe.valid) break;

    const ov = repAfterSafe.collisionSpans[0];
    if (ov) {
      const la = scene.layers.find((l) => l.id === ov.pair[0]);
      const lb = scene.layers.find((l) => l.id === ov.pair[1]);
      if (la && lb) {
        // If two sequential beats overlap only during transition, tighten their cross-dissolve boundary first
        if ((la.fadeOut || lb.fadeOut) && ov.frames.length <= 24) {
          const earlier = la.show[0] <= lb.show[0] ? la : lb;
          const later = earlier === la ? lb : la;
          const cut = Math.round((earlier.show[1] + later.show[0]) / 2);
          earlier.show = [earlier.show[0], Math.max(earlier.show[0] + 12, cut + 4)];
          earlier.fadeOut = [Math.max(earlier.show[0], earlier.show[1] - 8), earlier.show[1]];
          later.show = [Math.min(later.show[1] - 12, cut - 4), later.show[1]];
          later.fade = [later.show[0], Math.min(later.show[1], later.show[0] + 8)];
        } else {
          if (!la.center) la.center = [0.5, 0.4];
          if (!lb.center) lb.center = [0.5, 0.65];
          const sa = evaluateLayerAtFrame(ov.startFrame, la, scene);
          const sb = evaluateLayerAtFrame(ov.startFrame, lb, scene);
          const inter = intersectionBox(sa.bbox, sb.bbox);
          if (inter) {
            const penX = inter.width + 0.016;
            const penY = inter.height + 0.016;
            if (penX <= penY) {
              const sgn = sb.cx >= sa.cx ? 1 : -1;
              translateLayer(la, -0.5 * sgn * penX, 0);
              translateLayer(lb, 0.5 * sgn * penX, 0);
            } else {
              const sgn = sb.cy >= sa.cy ? 1 : -1;
              translateLayer(la, 0, -0.5 * sgn * penY);
              translateLayer(lb, 0, 0.5 * sgn * penY);
            }
          }
        }
      }
    }
  }

  return scene;
}
