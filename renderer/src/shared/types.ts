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
  | "lower_third";

export type SceneAtmo = "none" | "mesh" | "shift" | "grid";

export type MotionProp = "opacity" | "scale" | "x" | "y";
export type IconShape = "none" | "circle" | "hex" | "rounded" | "ring";

export interface LayerSpec {
  id: string;
  kind: LayerKind;
  show: [number, number];
  slot?: string;
  subSlot?: string;
  icon?: string;
  shape?: IconShape;
  data?: number[];
  val?: number;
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

export interface SceneSpec {
  fps: number;
  frames: number;
  size: [number, number];
  safe: number;
  theme?: string;
  style?: string;
  atmo?: SceneAtmo;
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
