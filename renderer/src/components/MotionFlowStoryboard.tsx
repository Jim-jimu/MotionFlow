import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import {
  linearTiming,
  TransitionPresentation,
  TransitionSeries,
} from "@remotion/transitions";
import { HOUSE_EASE } from "../onda/lib/easing";
import { useOndaFonts } from "../onda/fonts";
import { blur } from "../onda/registry/transitions/blur/blur";
import { crossFade } from "../onda/registry/transitions/cross-fade/crossFade";
import { depthPush } from "../onda/registry/transitions/depth-push/depthPush";
import { dipToColor } from "../onda/registry/transitions/dip-to-color/dipToColor";
import { glassWipe } from "../onda/registry/transitions/glass-wipe/glassWipe";
import { slide } from "../onda/registry/transitions/slide/slide";
import { wipe } from "../onda/registry/transitions/wipe/wipe";
import { zoom } from "../onda/registry/transitions/zoom/zoom";
import {
  computeStoryboardTotalFrames,
  MotionFlowStoryboardProps,
  TransitionKind,
} from "../shared/types";
import { MotionFlowCanvas } from "./MotionFlowCanvas";
import {
  bauhausCurtain,
  bauhausLanes,
  irisCircle,
} from "./bauhaus/bauhausTransitions";
import { resolveBauhausInks } from "./bauhaus/bauhausUtils";
import {
  blueprintFig,
  inkBloom,
  keynoteExpand,
  risoRoller,
  swissKnife,
} from "./styles/StyleTransitions";
import {
  resolveBlueprintTokens,
  resolveKeynoteTokens,
  resolveRisoTokens,
  resolveSwissTokens,
} from "./styles/styleTokens";

function resolveOndaPresentation(
  kind: TransitionKind,
  dipBg: string,
  palette: string[]
): TransitionPresentation<any> {
  const inks = resolveBauhausInks(palette);
  switch (kind) {
    case "bauhaus-curtain":
      return bauhausCurtain({
        primaryColor: inks.blue,
        secondaryColor: inks.red,
      });
    case "bauhaus-lanes":
      return bauhausLanes({
        colors: [inks.blue, inks.yellow, inks.red],
        arrowColor: inks.ink,
      });
    case "iris-circle":
      return irisCircle({
        accentColor: inks.yellow,
        cxPercent: 50,
        cyPercent: 50,
      });
    case "swiss-knife": {
      const sw = resolveSwissTokens(palette);
      return swissKnife({ signalColor: sw.signal, inkColor: sw.ink });
    }
    case "blueprint-fig": {
      const bp = resolveBlueprintTokens(palette);
      return blueprintFig({ blueColor: bp.blueMid, lineColor: bp.line });
    }
    case "keynote-expand": {
      const kn = resolveKeynoteTokens(palette);
      return keynoteExpand({ accentColor: kn.accent });
    }
    case "riso-roller": {
      const rs = resolveRisoTokens(palette);
      return risoRoller({ plateA: rs.plateA, plateB: rs.plateB });
    }
    case "ink-bloom":
      return inkBloom();
    case "depth-push":
      return depthPush({ direction: "left", scaleAmount: 0.06 });
    case "glass-wipe":
      return glassWipe({ direction: "left", frost: 12 });
    case "zoom":
      return zoom({ direction: "in", scaleAmount: 0.14 });
    case "cross-fade":
      return crossFade({ shouldFadeOutExitingScene: true });
    case "wipe":
      return wipe({ direction: "left" });
    case "slide":
      return slide({ direction: "left" });
    case "dip-to-color":
      return dipToColor({ color: dipBg });
    case "blur":
    default:
      return blur({ blurAmount: 10 });
  }
}

export const MotionFlowStoryboard: React.FC<MotionFlowStoryboardProps> = ({
  storyboard,
  showDebugOverlay = false,
}) => {
  useOndaFonts();
  const globalFrame = useCurrentFrame();
  const totalFrames = computeStoryboardTotalFrames(storyboard);
  const bgColor = storyboard.palette?.[0] ?? "#08080A";

  const seriesItems: React.ReactNode[] = [];
  storyboard.shots.forEach((shot, idx) => {
    const isLast = idx === storyboard.shots.length - 1;
    const kind: TransitionKind = shot.transition ?? "blur";
    const tFrames = !isLast && kind !== "none" ? Math.max(0, shot.transitionFrames ?? 18) : 0;

    seriesItems.push(
      <TransitionSeries.Sequence
        key={`seq-${shot.id}`}
        durationInFrames={Math.max(1, shot.scene.frames)}
      >
        <MotionFlowCanvas scene={shot.scene} showDebugOverlay={showDebugOverlay} />
      </TransitionSeries.Sequence>
    );

    if (tFrames > 0) {
      seriesItems.push(
        <TransitionSeries.Transition
          key={`trans-${shot.id}-${idx}`}
          presentation={resolveOndaPresentation(
            kind,
            shot.scene.palette?.[0] ?? bgColor,
            shot.scene.palette?.length ? shot.scene.palette : storyboard.palette
          )}
          timing={linearTiming({
            durationInFrames: tFrames,
            easing: HOUSE_EASE,
          })}
        />
      );
    }
  });

  return (
    <AbsoluteFill style={{ backgroundColor: bgColor }}>
      <TransitionSeries>{seriesItems}</TransitionSeries>
      {showDebugOverlay && (
        <div
          style={{
            position: "absolute",
            right: "24px",
            top: "20px",
            backgroundColor: "rgba(8, 8, 10, 0.88)",
            border: "1px solid rgba(255, 255, 255, 0.22)",
            color: "#F2F2F4",
            padding: "8px 14px",
            borderRadius: "8px",
            fontFamily: "monospace",
            fontSize: "15px",
            pointerEvents: "none",
          }}
        >
          Storyboard {storyboard.shots.length} Shots | Global Frame {globalFrame}/
          {totalFrames} ({(globalFrame / storyboard.fps).toFixed(2)}s)
        </div>
      )}
    </AbsoluteFill>
  );
};
