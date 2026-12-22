import { hasCjk, lim, norm, relativeLuminance } from "../bauhaus/bauhausUtils";

export const SWISS_SANS_FONT =
  '"Helvetica Neue", "Inter", "PingFang SC", "Noto Sans CJK SC", sans-serif';
export const SWISS_MONO_FONT =
  '"SF Mono", "Menlo", "IBM Plex Mono", ui-monospace, monospace';

export const BLUEPRINT_LETTER_FONT =
  '"Menlo", "SF Mono", "PingFang SC", "Hiragino Sans GB", monospace';

export const KEYNOTE_DISPLAY_FONT =
  '"Clash Display", "Helvetica Neue", "PingFang SC", sans-serif';
export const KEYNOTE_UI_FONT =
  '"Inter", "SF Pro Display", "PingFang SC", "Helvetica Neue", sans-serif';

export const RISO_DISPLAY_FONT =
  '"Helvetica Neue", "Clash Display", "PingFang SC", sans-serif';
export const RISO_SERIF_FONT =
  '"Georgia", "Songti SC", "STSong", "Noto Serif CJK SC", serif';

export const INK_CALLIGRAPHY_FONT =
  '"Kaiti SC", "STKaiti", "Songti SC", "STSong", "Noto Serif CJK SC", serif';
export const INK_SERIF_FONT =
  '"Songti SC", "STSong", "Georgia", "Noto Serif CJK SC", serif';

/**
 * Swiss printing-press snap: fast acceleration, crisp stop, ZERO overshoot (approximates cubic-bezier(0.7, 0, 0.2, 1)).
 */
export function swissSnap(a: number, b: number, t: number): number {
  const x = norm(a, b, t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x < 0.5
    ? 4 * Math.pow(x, 3)
    : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Blueprint linear-with-gentle-settle pen stroke draw-on progress.
 */
export function blueprintStroke(a: number, b: number, t: number): number {
  const x = norm(a, b, t);
  return 0.72 * x + 0.28 * (1 - Math.pow(1 - x, 2));
}

/**
 * Keynote fast-out with crisp micro-settle.
 */
export function keynoteSnap(a: number, b: number, t: number): number {
  const x = norm(a, b, t);
  return 1 - Math.pow(1 - x, 3.4);
}

/**
 * Deterministic L42 glyph-scramble number lock: scrambles digits rapidly then locks left-to-right.
 */
export function scrambleNumberText(
  finalText: string,
  progress: number,
  frame: number
): string {
  if (progress >= 0.98) return finalText;
  const glyphs = "0123456789842793";
  let out = "";
  for (let i = 0; i < finalText.length; i++) {
    const ch = finalText[i];
    const lockAt = 0.22 + (i / Math.max(1, finalText.length)) * 0.68;
    if (progress >= lockAt || ch === "." || ch === "%" || ch === "+" || ch === " " || hasCjk(ch)) {
      out += ch;
    } else {
      const idx = Math.abs((frame * 7 + i * 13) % glyphs.length);
      out += glyphs[idx];
    }
  }
  return out;
}

/**
 * Risograph plate misregistration: fixed per-shot offset + beat-accent registration kick (120 BPM = 15f/beat).
 */
export function risoPlateOffset(frame: number, fps = 30): { dx: number; dy: number } {
  const framesPerBeat = Math.max(1, Math.round(fps * 0.5));
  const beatPhase = (frame % framesPerBeat) / framesPerBeat;
  const barKick = frame % (framesPerBeat * 4) < framesPerBeat ? 1 : 0.35;
  const kick =
    barKick * Math.exp(-beatPhase * 7.5) * Math.cos(beatPhase * Math.PI * 3) * 5.2;
  return {
    dx: 3.4 + kick,
    dy: -2.4 - kick * 0.55,
  };
}

/**
 * Ink brush gesture: stillness before decisive fast wet/dry sweep.
 */
export function inkStrokeEase(a: number, b: number, t: number): number {
  const x = norm(a, b, t);
  return 1 - Math.pow(1 - x, 4.0);
}

export interface SwissTokens {
  page: string;
  paper: string;
  ink: string;
  muted: string;
  rule: string;
  signal: string;
}

export function resolveSwissTokens(palette: string[]): SwissTokens {
  const bg = palette[0] ?? "#EAE9E5";
  const isLight = relativeLuminance(bg) > 0.4;
  return {
    page: isLight ? bg : "#EAE9E5",
    paper: "#F7F6F2",
    ink: "#111111",
    muted: "#7D7B74",
    rule: "#CFCBC2",
    signal: palette[2] && relativeLuminance(palette[2]) < 0.55 ? palette[2] : "#E30613",
  };
}

export interface BlueprintTokens {
  table: string;
  blueDeep: string;
  blueMid: string;
  blueLight: string;
  line: string;
  lineDim: string;
  lineFaint: string;
  stamp: string;
}

export function resolveBlueprintTokens(palette: string[]): BlueprintTokens {
  return {
    table: "#0A0F16",
    blueDeep: palette[0] && relativeLuminance(palette[0]) < 0.18 ? palette[0] : "#142E63",
    blueMid: "#1F498F",
    blueLight: "#2B5DA8",
    line: "#E8F1FA",
    lineDim: "rgba(232, 241, 250, 0.48)",
    lineFaint: "rgba(232, 241, 250, 0.16)",
    stamp: palette[3] ?? "#D93829",
  };
}

export interface KeynoteTokens {
  stage: string;
  surf1: string;
  surf2: string;
  surf3: string;
  border: string;
  specular: string;
  text: string;
  dim: string;
  accent: string;
}

export function resolveKeynoteTokens(palette: string[]): KeynoteTokens {
  const candidate = palette[1] ?? "#B7F34A";
  const accent =
    relativeLuminance(candidate) > 0.12 ? candidate : "#B7F34A";
  return {
    stage: "#07090F",
    surf1: "rgba(17, 23, 36, 0.78)",
    surf2: "rgba(25, 33, 50, 0.84)",
    surf3: "rgba(35, 46, 68, 0.90)",
    border: "rgba(255, 255, 255, 0.10)",
    specular: "rgba(255, 255, 255, 0.32)",
    text: "#F4F7FB",
    dim: "#8A95A9",
    accent,
  };
}

export interface RisoTokens {
  paper: string;
  plateA: string;
  plateB: string;
  plateC: string;
  ink: string;
}

export function resolveRisoTokens(palette: string[]): RisoTokens {
  return {
    paper: "#F4EEE2",
    plateA: palette[1] && relativeLuminance(palette[1]) < 0.7 ? palette[1] : "#007E86",
    plateB: palette[2] && relativeLuminance(palette[2]) < 0.7 ? palette[2] : "#FF555B",
    plateC: palette[3] && relativeLuminance(palette[3]) < 0.85 ? palette[3] : "#FFB400",
    ink: "#1E252B",
  };
}

export interface InkTokens {
  paper: string;
  paperWarm: string;
  jiao: string;
  nong: string;
  zhong: string;
  dan: string;
  qing: string;
  seal: string;
}

export function resolveInkTokens(_palette: string[]): InkTokens {
  return {
    paper: "#F2ECDE",
    paperWarm: "#E7DFCD",
    jiao: "rgba(21, 19, 17, 0.96)",
    nong: "rgba(25, 23, 20, 0.82)",
    zhong: "rgba(30, 28, 24, 0.58)",
    dan: "rgba(35, 33, 29, 0.33)",
    qing: "rgba(40, 38, 34, 0.15)",
    seal: "#B02E22",
  };
}

export { lim, norm };
