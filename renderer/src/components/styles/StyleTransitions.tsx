import React from "react";
import { AbsoluteFill } from "remotion";
import {
  TransitionPresentation,
  TransitionPresentationComponentProps,
} from "@remotion/transitions";
import { ease, lerp } from "../bauhaus/bauhausUtils";
import {
  BLUEPRINT_LETTER_FONT,
  inkStrokeEase,
  keynoteSnap,
  swissSnap,
} from "./styleTokens";

/**
 * 1. `swiss-knife`: L33 Guillotine Knife-Cut Transition.
 * A razor signal-red line slashes horizontally/diagonally, then parts the sheet cleanly with zero bounce.
 */
export type SwissKnifeProps = {
  signalColor?: string;
  inkColor?: string;
};

const SwissKnifeComponent: React.FC<
  TransitionPresentationComponentProps<SwissKnifeProps>
> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const p = presentationProgress;
  const signal = passedProps.signalColor ?? "#E30613";

  if (presentationDirection === "exiting") {
    const split = swissSnap(0.24, 0.96, p) * 52;
    return (
      <AbsoluteFill style={{ zIndex: 1, pointerEvents: "none" }}>
        <AbsoluteFill
          style={{
            clipPath: "inset(0% 0% 50% 0%)",
            transform: `translateY(${-split.toFixed(2)}%)`,
          }}
        >
          {children}
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            clipPath: "inset(50% 0% 0% 0%)",
            transform: `translateY(${split.toFixed(2)}%)`,
          }}
        >
          {children}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (p >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 0 }}>{children}</AbsoluteFill>;
  }

  const lineDraw = swissSnap(0, 0.3, p);
  const split = swissSnap(0.24, 0.96, p) * 52;

  return (
    <AbsoluteFill style={{ zIndex: 2 }}>
      <AbsoluteFill
        style={{
          clipPath: `inset(${(50 - split).toFixed(2)}% 0% ${(50 - split).toFixed(2)}% 0%)`,
        }}
      >
        {children}
      </AbsoluteFill>
      {p < 0.94 && (
        <svg
          viewBox="0 0 1920 1080"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        >
          <line
            x1={0}
            y1={540 - (split / 100) * 1080}
            x2={1920 * lineDraw}
            y2={540 - (split / 100) * 1080}
            stroke={signal}
            strokeWidth={4}
          />
          {split > 0.5 && (
            <line
              x1={0}
              y1={540 + (split / 100) * 1080}
              x2={1920}
              y2={540 + (split / 100) * 1080}
              stroke={signal}
              strokeWidth={4}
            />
          )}
        </svg>
      )}
    </AbsoluteFill>
  );
};

export function swissKnife(
  props: SwissKnifeProps = {}
): TransitionPresentation<SwissKnifeProps> {
  return { component: SwissKnifeComponent, props };
}

/**
 * 2. `blueprint-fig`: L36 Cyanotype Tracing-Sheet Unroll & FIG. Rewrite Transition.
 */
export type BlueprintFigProps = {
  blueColor?: string;
  lineColor?: string;
};

const BlueprintFigComponent: React.FC<
  TransitionPresentationComponentProps<BlueprintFigProps>
> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const p = presentationProgress;
  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ zIndex: 0 }}>{children}</AbsoluteFill>;
  }
  if (p >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 1 }}>{children}</AbsoluteFill>;
  }

  const wipe = swissSnap(0, 1, p);
  const edgeX = wipe * 1920;
  const blue = passedProps.blueColor ?? "#1C4386";
  const line = passedProps.lineColor ?? "#E8F1FA";

  return (
    <AbsoluteFill style={{ zIndex: 1 }}>
      <AbsoluteFill
        style={{
          clipPath: `inset(0% ${(100 - wipe * 100).toFixed(2)}% 0% 0%)`,
        }}
      >
        {children}
      </AbsoluteFill>
      {p > 0.01 && p < 0.98 && (
        <svg
          viewBox="0 0 1920 1080"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        >
          {/* Unrolling cyanotype paper curl & drafting T-square rule */}
          <rect
            x={edgeX - 26}
            y={0}
            width={28}
            height={1080}
            fill={blue}
            stroke={line}
            strokeWidth={2.5}
          />
          <rect x={edgeX - 38} y={490} width={150} height={46} fill="#0D182E" stroke={line} strokeWidth={1.8} />
          <text
            x={edgeX + 37}
            y={519}
            textAnchor="middle"
            fill={line}
            fontFamily={BLUEPRINT_LETTER_FONT}
            fontSize={16}
            fontWeight={700}
          >
            FIG. REV →
          </text>
        </svg>
      )}
    </AbsoluteFill>
  );
};

export function blueprintFig(
  props: BlueprintFigProps = {}
): TransitionPresentation<BlueprintFigProps> {
  return { component: BlueprintFigComponent, props };
}

/**
 * 3. `keynote-expand`: L42 Frosted Liquid-Glass UI Portal Expand Transition.
 */
export type KeynoteExpandProps = {
  accentColor?: string;
};

const KeynoteExpandComponent: React.FC<
  TransitionPresentationComponentProps<KeynoteExpandProps>
> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const p = presentationProgress;
  const accent = passedProps.accentColor ?? "#B7F34A";

  if (presentationDirection === "exiting") {
    const dim = 1 - ease(0, 0.85, p) * 0.45;
    const scaleOut = 1 - keynoteSnap(0, 1, p) * 0.06;
    return (
      <AbsoluteFill
        style={{
          zIndex: 0,
          opacity: dim,
          transform: `scale(${scaleOut.toFixed(4)})`,
        }}
      >
        {children}
      </AbsoluteFill>
    );
  }
  if (p >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 1 }}>{children}</AbsoluteFill>;
  }

  const k = keynoteSnap(0, 1, p);
  const insetY = lerp(38, 0, k);
  const insetX = lerp(36, 0, k);
  const rad = lerp(28, 0, k);

  return (
    <AbsoluteFill style={{ zIndex: 1 }}>
      <AbsoluteFill
        style={{
          clipPath: `inset(${insetY.toFixed(2)}% ${insetX.toFixed(2)}% ${insetY.toFixed(2)}% ${insetX.toFixed(2)}% round ${rad.toFixed(1)}px)`,
        }}
      >
        {children}
      </AbsoluteFill>
      {p < 0.94 && (
        <div
          style={{
            position: "absolute",
            top: `${insetY.toFixed(2)}%`,
            bottom: `${insetY.toFixed(2)}%`,
            left: `${insetX.toFixed(2)}%`,
            right: `${insetX.toFixed(2)}%`,
            borderRadius: `${rad.toFixed(1)}px`,
            border: `1.5px solid ${accent}`,
            boxShadow: `0 0 28px ${accent}55, inset 0 1px 0 rgba(255,255,255,0.45)`,
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export function keynoteExpand(
  props: KeynoteExpandProps = {}
): TransitionPresentation<KeynoteExpandProps> {
  return { component: KeynoteExpandComponent, props };
}

/**
 * 4. `riso-roller`: L28 Dual-Plate Translucent Stencil Drum Roller Sweep.
 */
export type RisoRollerProps = {
  plateA?: string;
  plateB?: string;
};

const RisoRollerComponent: React.FC<
  TransitionPresentationComponentProps<RisoRollerProps>
> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const p = presentationProgress;
  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ zIndex: 0 }}>{children}</AbsoluteFill>;
  }
  if (p >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 1 }}>{children}</AbsoluteFill>;
  }

  const plateA = passedProps.plateA ?? "#007E86";
  const plateB = passedProps.plateB ?? "#FF555B";
  const u1 = ease(0, 0.56, p);
  const v1 = ease(0.42, 0.96, p);
  const u2 = ease(0.06, 0.62, p);
  const v2 = ease(0.48, 1.0, p);

  return (
    <AbsoluteFill style={{ zIndex: 1 }}>
      <AbsoluteFill
        style={{
          clipPath: `inset(0% ${(100 - u1 * 100).toFixed(2)}% 0% 0%)`,
        }}
      >
        {children}
      </AbsoluteFill>

      <svg
        viewBox="0 0 1920 1080"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        {/* Plate 1 Teal Roller Band */}
        <rect
          x={v1 * 1920}
          y={0}
          width={Math.max(0, (u1 - v1) * 1920)}
          height={1080}
          fill={plateA}
          fillOpacity={0.82}
        />
        {/* Plate 2 Coral Misregistered Overprint Roller Band */}
        <rect
          x={v2 * 1920}
          y={0}
          width={Math.max(0, (u2 - v2) * 1920)}
          height={1080}
          fill={plateB}
          fillOpacity={0.76}
          style={{ mixBlendMode: "multiply" }}
        />
      </svg>
    </AbsoluteFill>
  );
};

export function risoRoller(
  props: RisoRollerProps = {}
): TransitionPresentation<RisoRollerProps> {
  return { component: RisoRollerComponent, props };
}

/**
 * 5. `ink-bloom`: L19 Wet Ink-Drop Spreading Tide-Line Bloom Transition.
 */
export type InkBloomProps = {
  sealColor?: string;
};

const InkBloomComponent: React.FC<
  TransitionPresentationComponentProps<InkBloomProps>
> = ({ children, presentationDirection, presentationProgress }) => {
  const p = presentationProgress;
  if (presentationDirection === "exiting") {
    const fadeOut = 1 - ease(0.35, 1.0, p) * 0.28;
    const scaleOut = 1 + ease(0, 1, p) * 0.025;
    return (
      <AbsoluteFill
        style={{
          zIndex: 0,
          opacity: fadeOut,
          transform: `scale(${scaleOut.toFixed(4)})`,
        }}
      >
        {children}
      </AbsoluteFill>
    );
  }
  if (p >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 1 }}>{children}</AbsoluteFill>;
  }

  const k = inkStrokeEase(0, 1, p);
  const rPct = k * 146;
  const rPx = (rPct / 100) * 1920 * 0.78;
  const ringAlpha = Math.max(0, 1 - ease(0.62, 0.98, p));

  return (
    <AbsoluteFill style={{ zIndex: 1 }}>
      <AbsoluteFill
        style={{
          clipPath: `circle(${rPct.toFixed(2)}% at 50% 50%)`,
        }}
      >
        {children}
      </AbsoluteFill>
      {p > 0.01 && p < 0.97 && (
        <svg
          viewBox="0 0 1920 1080"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        >
          {/* Layered wet-ink tide rings (水墨晕染水痕) */}
          <circle
            cx={960}
            cy={540}
            r={Math.max(4, rPx - 14)}
            fill="none"
            stroke={`rgba(24, 21, 18, ${(0.22 * ringAlpha).toFixed(3)})`}
            strokeWidth={34}
          />
          <circle
            cx={960}
            cy={540}
            r={rPx}
            fill="none"
            stroke={`rgba(20, 18, 15, ${(0.46 * ringAlpha).toFixed(3)})`}
            strokeWidth={16}
            strokeDasharray="160 18 96 14 210 22"
          />
          <circle
            cx={960}
            cy={540}
            r={rPx + 16}
            fill="none"
            stroke={`rgba(176, 46, 34, ${(0.18 * ringAlpha).toFixed(3)})`}
            strokeWidth={6}
            strokeDasharray="48 36 82 28"
          />
        </svg>
      )}
    </AbsoluteFill>
  );
};

export function inkBloom(
  props: InkBloomProps = {}
): TransitionPresentation<InkBloomProps> {
  return { component: InkBloomComponent, props };
}
