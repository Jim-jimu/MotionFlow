import React from "react";
import { AbsoluteFill } from "remotion";
import {
  TransitionPresentation,
  TransitionPresentationComponentProps,
} from "@remotion/transitions";
import { BauhausArrowSvg, ease, lerp, outCubic } from "./bauhausUtils";

export type BauhausCurtainProps = {
  primaryColor?: string;
  secondaryColor?: string;
};

const BauhausCurtainComponent: React.FC<
  TransitionPresentationComponentProps<BauhausCurtainProps>
> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const p = presentationProgress;
  const primary = passedProps.primaryColor ?? "#163FD2";
  const secondary = passedProps.secondaryColor ?? "#F3462B";

  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ zIndex: 0 }}>{children}</AbsoluteFill>;
  }
  if (p >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 1 }}>{children}</AbsoluteFill>;
  }

  const clipId = `bh-curtain-clip-${Math.round(p * 10000)}`;
  const cols = Array.from({ length: 8 }, (_, i) => {
    const dt = p - 0.5 - (i - 3.5) * 0.024;
    const enterA = outCubic(-0.41, -0.04, dt);
    const exitB = ease(0.04, 0.41, dt);
    return {
      i,
      enterA,
      curtainY: -1 + enterA + exitB,
      color: i % 4 === 1 ? secondary : primary,
    };
  });

  return (
    <AbsoluteFill style={{ zIndex: 1 }}>
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            {cols.map((c) => (
              <rect
                key={c.i}
                x={c.i / 8 - 0.001}
                y={0}
                width={1 / 8 + 0.003}
                height={c.enterA}
              />
            ))}
          </clipPath>
        </defs>
      </svg>

      <AbsoluteFill style={{ clipPath: `url(#${clipId})` }}>
        {children}
      </AbsoluteFill>

      <svg
        viewBox="0 0 1920 1080"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      >
        {cols.map((c) => (
          <rect
            key={c.i}
            x={c.i * 240}
            y={c.curtainY * 1080}
            width={241}
            height={1080}
            fill={c.color}
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export function bauhausCurtain(
  props: BauhausCurtainProps = {}
): TransitionPresentation<BauhausCurtainProps> {
  return {
    component: BauhausCurtainComponent,
    props,
  };
}

export type BauhausLanesProps = {
  colors?: [string, string, string];
  arrowColor?: string;
};

const BauhausLanesComponent: React.FC<
  TransitionPresentationComponentProps<BauhausLanesProps>
> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const p = presentationProgress;
  const laneColors = passedProps.colors ?? ["#163FD2", "#FFCC18", "#F3462B"];
  const arrowColor = passedProps.arrowColor ?? "#11141A";

  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ zIndex: 0 }}>{children}</AbsoluteFill>;
  }
  if (p >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 1 }}>{children}</AbsoluteFill>;
  }

  const clipId = `bh-lanes-clip-${Math.round(p * 10000)}`;
  const lanes = [0, 1, 2].map((i) => {
    const dt = p - 0.5 - (i - 1) * 0.06;
    const enterU = ease(-0.43, -0.04, dt);
    const exitV = ease(0.04, 0.43, dt);
    return {
      i,
      enterU,
      laneX: lerp(-1920, 0, enterU) + 1920 * exitV,
      color: laneColors[i],
    };
  });

  return (
    <AbsoluteFill style={{ zIndex: 1 }}>
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            {lanes.map((ln) => (
              <rect
                key={ln.i}
                x={0}
                y={ln.i / 3 - 0.001}
                width={ln.enterU}
                height={1 / 3 + 0.003}
              />
            ))}
          </clipPath>
        </defs>
      </svg>

      <AbsoluteFill style={{ clipPath: `url(#${clipId})` }}>
        {children}
      </AbsoluteFill>

      <svg
        viewBox="0 0 1920 1080"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      >
        {lanes.map((ln) => (
          <g key={ln.i}>
            <rect
              x={ln.laneX}
              y={ln.i * 360}
              width={1922}
              height={361}
              fill={ln.color}
            />
            <BauhausArrowSvg
              x={ln.laneX + 1551}
              y={ln.i * 360 + 180}
              scale={3}
              color={arrowColor}
              angle={0}
            />
          </g>
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export function bauhausLanes(
  props: BauhausLanesProps = {}
): TransitionPresentation<BauhausLanesProps> {
  return {
    component: BauhausLanesComponent,
    props,
  };
}

export type IrisCircleProps = {
  accentColor?: string;
  cxPercent?: number;
  cyPercent?: number;
};

const IrisCircleComponent: React.FC<
  TransitionPresentationComponentProps<IrisCircleProps>
> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ zIndex: 0 }}>{children}</AbsoluteFill>;
  }
  if (presentationProgress >= 0.999) {
    return <AbsoluteFill style={{ zIndex: 1 }}>{children}</AbsoluteFill>;
  }

  const cx = passedProps.cxPercent ?? 50;
  const cy = passedProps.cyPercent ?? 50;
  const accent = passedProps.accentColor ?? "#FFCC18";
  const rPct = ease(0, 1, presentationProgress) * 142;

  return (
    <AbsoluteFill style={{ zIndex: 1 }}>
      <AbsoluteFill
        style={{
          clipPath: `circle(${rPct.toFixed(2)}% at ${cx}% ${cy}%)`,
        }}
      >
        {children}
      </AbsoluteFill>
      {presentationProgress > 0.01 && presentationProgress < 0.96 && (
        <svg
          viewBox="0 0 1920 1080"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
          }}
        >
          <circle
            cx={(cx / 100) * 1920}
            cy={(cy / 100) * 1080}
            r={(rPct / 100) * 1920 * 0.78}
            fill="none"
            stroke={accent}
            strokeWidth={18}
          />
        </svg>
      )}
    </AbsoluteFill>
  );
};

export function irisCircle(
  props: IrisCircleProps = {}
): TransitionPresentation<IrisCircleProps> {
  return {
    component: IrisCircleComponent,
    props,
  };
}
