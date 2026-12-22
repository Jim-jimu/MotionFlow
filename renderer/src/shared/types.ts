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
  | "filmstrip_stats";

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
