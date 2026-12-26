/**
 * Canonical Scene JSON AST types shared across Remotion renderer and MotionFlow Studio.
 */

export type LayerKind =
  | "skyline"
  | "text"
  | "train"
  | "rect"
  | "line"
  | "badge"
  | "icon"
  | "metric"
  | "chart"
  | "ring"
  | "title_card"
  | "stat_card"
  | "blur_text"
  | "pulse_pill"
  | "onda_chart"
  | "bento_grid"
  | "code_block"
  | "spotlight_card"
  | "lower_third"
  | "node_graph"
  | "line_chart"
  | "terminal"
  | "code_diff"
  | "studio_window"
  | "progress_steps"
  | "pie_card"
  | "cursor"
  | "callout"
  | "shimmer_text"
  | "motif_band"
  | "poster_title"
  | "viewfinder"
  | "track_lanes"
  | "stopwatch_dial"
  | "timeline_editor"
  | "filmstrip_stats"
  | "kinetic_flip"
  | "process_flow"
  | "layer_explode"
  | "split_vs"
  | "handscroll_stage";

export type SceneStyle =
  | "classic"
  | "vox"
  | "onda"
  | "bauhaus"
  | "swiss"
  | "blueprint"
  | "keynote"
  | "riso"
  | "ink";

export type SceneAtmo =
  | "none"
  | "mesh"
  | "shift"
  | "grid"
  | "stage3d"
  | "bauhaus"
  | "swiss"
  | "blueprint"
  | "keynote"
  | "riso"
  | "ink";

export type MotionProp = "opacity" | "scale" | "x" | "y";
export type IconShape = "none" | "circle" | "hex" | "rounded" | "ring";

export interface LayerSpec {
  id: string;
  kind: LayerKind;
  show: [number, number];
  slot?: string;
  subSlot?: string;
  text?: string;
  sub?: string;
  icon?: string;
  shape?: IconShape;
  data?: number[];
  val?: number;
  z?: number;
  tilt?: [number, number];
  fade?: [number, number];
  fadeOut?: [number, number];
  center?: [number, number];
  size?: [number, number];
  path?: [[number, number], [number, number]];
  fontPx?: number;
  radius?: number;
  stroke?: number;
  alpha?: number;
  allowEdge?: boolean;
  color?: number;
  textColor?: number;
}

export interface SpringSpec {
  target: string;
  prop: MotionProp;
  from: number;
  to: number;
  at?: number;
  stiffness?: number;
  damping?: number;
  mass?: number;
}

export interface KeyframeSpec {
  target: string;
  prop: MotionProp;
  frames: number[];
  values: number[];
}

export interface ChecksSpec {
  minReadableFrames?: number;
  noOverlap?: [string, string][];
}

export interface CameraSpec {
  zoom?: [number, number];
  rx?: [number, number];
  ry?: [number, number];
  pan?: [[number, number], [number, number]];
}

export interface SceneSpec {
  fps: number;
  frames: number;
  size: [number, number];
  safe: number;
  theme?: string;
  style?: string;
  atmo?: SceneAtmo;
  cam?: CameraSpec;
  palette: string[];
  slots: Record<string, string>;
  layers: LayerSpec[];
  springs?: SpringSpec[];
  keyframes?: KeyframeSpec[];
  checks?: ChecksSpec;
}

export interface AABB {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export interface FrameLayerState {
  frame: number;
  layerId: string;
  kind: LayerKind;
  visible: boolean;
  opacity: number;
  scale: number;
  cx: number;
  cy: number;
  baseWidth: number;
  baseHeight: number;
  bbox: AABB;
  safeViolation: boolean;
}

export type MotionFlowCompositionProps = {
  scene: SceneSpec;
  showDebugOverlay?: boolean;
};

export type TransitionKind =
  | "none"
  | "blur"
  | "depth-push"
  | "glass-wipe"
  | "zoom"
  | "cross-fade"
  | "wipe"
  | "slide"
  | "dip-to-color"
  | "bauhaus-curtain"
  | "bauhaus-lanes"
  | "iris-circle"
  | "swiss-knife"
  | "blueprint-fig"
  | "keynote-expand"
  | "riso-roller"
  | "ink-bloom";

export interface ShotSpec {
  id: string;
  title?: string;
  transition?: TransitionKind;
  transitionFrames?: number;
  scene: SceneSpec;
}

export interface StoryboardSpec {
  fps: number;
  size: [number, number];
  title?: string;
  theme?: string;
  style?: string;
  palette: string[];
  shots: ShotSpec[];
}

export type MotionFlowStoryboardProps = {
  storyboard: StoryboardSpec;
  showDebugOverlay?: boolean;
};

export function resolveLayerText(
  layer: LayerSpec,
  slots?: Record<string, string>,
  fallback = ""
): string {
  if (layer.text !== undefined && layer.text !== "") {
    return layer.text;
  }
  if (layer.slot !== undefined) {
    return slots?.[layer.slot] ?? layer.slot;
  }
  return fallback;
}

export function resolveLayerSub(
  layer: LayerSpec,
  slots?: Record<string, string>,
  fallback?: string
): string | undefined {
  if (layer.sub !== undefined && layer.sub !== "") {
    return layer.sub;
  }
  if (layer.subSlot !== undefined) {
    return slots?.[layer.subSlot] ?? layer.subSlot;
  }
  return fallback;
}

export function computeStoryboardTotalFrames(storyboard: StoryboardSpec): number {
  if (!storyboard.shots || storyboard.shots.length === 0) {
    return 30;
  }
  let rawSum = 0;
  let overlapSum = 0;
  storyboard.shots.forEach((shot, idx) => {
    rawSum += shot.scene.frames;
    const isLast = idx === storyboard.shots.length - 1;
    const kind = shot.transition ?? "blur";
    if (!isLast && kind !== "none") {
      overlapSum += Math.max(0, shot.transitionFrames ?? 18);
    }
  });
  return Math.max(1, rawSum - overlapSum);
}

export const NAMED_PALETTES: Record<string, readonly string[]> = {
  bauhaus_primary: ["#F7F1DF", "#11141A", "#163FD2", "#F3462B", "#FFCC18"],
  bauhaus_night: ["#11141A", "#F7F1DF", "#163FD2", "#F3462B", "#FFCC18"],
  bauhaus_amber: ["#FFCC18", "#11141A", "#163FD2", "#F3462B", "#F7F1DF"],
  bauhaus_atelier: ["#F3EDE0", "#141820", "#0E7C66", "#E8482D", "#F4B41A"],
  swiss_vermilion: ["#EAE9E5", "#111111", "#E30613", "#7D7B74"],
  swiss_orange: ["#F2F0EA", "#141414", "#FF5A00", "#7A7770"],
  swiss_cobalt: ["#E9ECEF", "#0B0B0B", "#1F3FFF", "#737A82"],
  swiss_emerald: ["#ECEEE9", "#111312", "#008F5A", "#727873"],
  blueprint_navy: ["#142E63", "#E8F1FA", "#2B5DA8", "#D93829"],
  blueprint_deep: ["#0F2350", "#E7F0F9", "#1D3F80", "#E04030"],
  blueprint_royal: ["#1D427A", "#F0F6FC", "#3564A8", "#CC3324"],
  blueprint_indigo: ["#102752", "#E5EFFA", "#244E92", "#D63B2C"],
  keynote_lime: ["#07090F", "#B7F34A", "#F4F7FB", "#8A95A9"],
  keynote_violet: ["#080710", "#8B7CFF", "#F3F2FA", "#8D89A6"],
  keynote_amber: ["#0A0807", "#FF7A1A", "#F7F4F0", "#9E9288"],
  keynote_cyan: ["#060A10", "#38BDF8", "#F0F7FC", "#8699AD"],
  riso_teal_coral: ["#F4EEE2", "#007E86", "#FF555B", "#FFB400", "#1E252B"],
  riso_blue_pink: ["#F5EFE4", "#0078BF", "#FF48B0", "#FFE000", "#1C222A"],
  riso_pine_flame: ["#F3EDE0", "#136F63", "#EE4B2B", "#F4A261", "#1E2424"],
  riso_navy_mint: ["#F4EFE6", "#3D5588", "#FF665E", "#2EC4B6", "#1D212B"],
  ink_xuan_seal: ["#F2ECDE", "#161412", "#B02E22", "#5A554C"],
  ink_aged_scroll: ["#EAE0C8", "#1A1714", "#A62B1F", "#635B4E"],
  ink_mist_stone: ["#F0EEE9", "#141618", "#B83227", "#555A60"],
  ink_warm_cinnabar: ["#F4EBD9", "#181512", "#C03628", "#60574A"],
  onda_obsidian_rose: ["#08080A", "#D96B82", "#F2F2F4", "#8E8E98"],
  onda_carbon_mint: ["#070909", "#10B981", "#F2F4F3", "#8A9691"],
  onda_midnight_blue: ["#080B12", "#4F8CFF", "#F2F5FA", "#8C96A8"],
  onda_velvet_violet: ["#09080E", "#9B7BFF", "#F3F1F8", "#908BA0"],
  classic_navy: ["#081F47", "#408AEF", "#B6F7FF", "#FFFFFF"],
  vox_editorial: ["#F7F5EE", "#18181B", "#EAB308", "#52525B"],
};

const PALETTE_KEY_TO_NAME: Record<string, string> = Object.fromEntries(
  Object.entries(NAMED_PALETTES).map(([name, cols]) => [
    cols.map((c) => c.toUpperCase()).join("|"),
    name,
  ])
);

export function resolveNamedPalette(rawToken: string): string[] | undefined {
  const cleaned =
    rawToken.includes("=") &&
    (rawToken.startsWith("preset=") || rawToken.startsWith("name="))
      ? rawToken.split("=", 2)[1]
      : rawToken;
  const cols = NAMED_PALETTES[cleaned.toLowerCase()];
  return cols ? [...cols] : undefined;
}

export function lookupNamedPalette(palette: string[]): string | undefined {
  const key = palette.map((c) => c.toUpperCase()).join("|");
  return PALETTE_KEY_TO_NAME[key];
}
