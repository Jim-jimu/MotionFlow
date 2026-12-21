import React from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { HOUSE_EASE } from "../onda/lib/easing";
import { ONDA_BODY_STACK, ONDA_DISPLAY_STACK, useOndaFonts } from "../onda/fonts";
import {
  DynamicGrid,
  dynamicGridSchema,
} from "../onda/registry/components/dynamic-grid/DynamicGrid";
import {
  GradientShift,
  gradientShiftSchema,
} from "../onda/registry/components/gradient-shift/GradientShift";
import {
  MeshGradient,
  meshGradientSchema,
} from "../onda/registry/components/mesh-gradient/MeshGradient";
import {
  Vignette,
  vignetteSchema,
} from "../onda/registry/components/vignette/Vignette";
import { aabbIntersects, evaluateLayerAtFrame } from "../shared/kinematics";
import {
  FrameLayerState,
  LayerKind,
  LayerSpec,
  MotionFlowCompositionProps,
} from "../shared/types";
import { BadgeLayer } from "./BadgeLayer";
import { ChartLayer } from "./ChartLayer";
import { IconLayer } from "./IconLayer";
import { LineLayer } from "./LineLayer";
import { MetricLayer } from "./MetricLayer";
import { OndaLayerAdapter } from "./OndaLayerAdapter";
import { ProgressRingLayer } from "./ProgressRingLayer";
import { RectLayer } from "./RectLayer";
import { SkylineLayer } from "./SkylineLayer";
import { TextLayer } from "./TextLayer";
import { TrainLayer } from "./TrainLayer";

const ONDA_KINDS = new Set<LayerKind>([
  "title_card",
  "stat_card",
  "blur_text",
  "pulse_pill",
  "onda_chart",
  "bento_grid",
  "code_block",
  "spotlight_card",
  "lower_third",
]);

function resolveColor(palette: string[], index: number | undefined, fallback: string): string {
  if (index === undefined || index < 0 || index >= palette.length) {
    return fallback;
  }
  return palette[index];
}

export const MotionFlowCanvas: React.FC<MotionFlowCompositionProps> = ({
  scene,
  showDebugOverlay = false,
}) => {
  useOndaFonts();
  const frame = useCurrentFrame();
  const [W, H] = scene.size;

  const isOndaScene =
    Boolean(scene.atmo) || scene.layers.some((l) => ONDA_KINDS.has(l.kind));

  const bgColor = resolveColor(scene.palette, 0, isOndaScene ? "#08080A" : "#081F47");
  const primaryColor = resolveColor(scene.palette, 1, isOndaScene ? "#D96B82" : "#408AEF");
  const accentColor = resolveColor(scene.palette, 2, isOndaScene ? "#F2F2F4" : "#B6F7FF");
  const dimTextColor = resolveColor(scene.palette, 3, "#8E8E98");

  const states: Record<string, FrameLayerState> = {};
  for (const layer of scene.layers) {
    states[layer.id] = evaluateLayerAtFrame(frame, layer, scene);
  }

  const collidingIds = new Set<string>();
  const activePairs: string[] = [];
  for (const [a, b] of scene.checks?.noOverlap ?? []) {
    const sa = states[a];
    const sb = states[b];
    if (
      sa?.visible &&
      sb?.visible &&
      sa.opacity > 0.55 &&
      sb.opacity > 0.55 &&
      aabbIntersects(sa.bbox, sb.bbox)
    ) {
      collidingIds.add(a);
      collidingIds.add(b);
      activePairs.push(`${a}×${b}`);
    }
  }

  const renderLegacyLayerContent = (layer: LayerSpec, st: FrameLayerState) => {
    const color = resolveColor(scene.palette, layer.color, primaryColor);
    const textColor = resolveColor(scene.palette, layer.textColor, "#FFFFFF");
    const slotText = layer.slot ? scene.slots[layer.slot] ?? layer.slot : undefined;
    const subSlotText = layer.subSlot
      ? scene.slots[layer.subSlot] ?? layer.subSlot
      : undefined;
    const localFrame = Math.max(0, frame - layer.show[0]);
    const widthPx = st.baseWidth * W;
    const heightPx = st.baseHeight * H;

    switch (layer.kind) {
      case "skyline":
        return (
          <SkylineLayer
            color={color}
            accentColor={accentColor}
            bgColor={bgColor}
          />
        );
      case "train":
        return (
          <TrainLayer
            color={color}
            accentColor={primaryColor}
            darkColor={bgColor}
          />
        );
      case "text":
        return (
          <TextLayer
            text={slotText ?? ""}
            fontPx={layer.fontPx ?? 72}
            color={color}
          />
        );
      case "rect":
        return <RectLayer color={color} radius={layer.radius ?? 16} />;
      case "badge":
        return (
          <BadgeLayer
            text={slotText ?? ""}
            fontPx={layer.fontPx ?? 28}
            bgColor={color}
            textColor={textColor}
            iconName={layer.icon}
          />
        );
      case "line":
        return <LineLayer color={color} />;
      case "icon":
        return (
          <IconLayer
            iconName={layer.icon ?? "sparkles"}
            shape={layer.shape}
            color={color}
            iconColor={layer.textColor !== undefined ? textColor : color}
            widthPx={widthPx}
            heightPx={heightPx}
          />
        );
      case "metric":
        return (
          <MetricLayer
            valueText={slotText ?? ""}
            labelText={subSlotText}
            iconName={layer.icon}
            progressVal={layer.val}
            localFrame={localFrame}
            accentColor={color}
            textColor={textColor}
            darkBgColor={bgColor}
            fontPx={layer.fontPx ?? 104}
            radius={layer.radius ?? 28}
          />
        );
      case "chart":
        return (
          <ChartLayer
            series={layer.data ?? [25, 50, 75, 100]}
            titleText={slotText}
            subText={subSlotText}
            iconName={layer.icon}
            localFrame={localFrame}
            barColor={color}
            peakColor={accentColor}
            textColor={textColor}
            darkBgColor={bgColor}
            radius={layer.radius ?? 28}
          />
        );
      case "ring":
        return (
          <ProgressRingLayer
            targetPercent={layer.val ?? 85}
            primaryText={slotText}
            subText={subSlotText}
            iconName={layer.icon}
            localFrame={localFrame}
            ringColor={color}
            textColor={textColor}
            darkBgColor={bgColor}
            widthPx={widthPx}
            heightPx={heightPx}
          />
        );
      default:
        return null;
    }
  };

  return (
    <AbsoluteFill
      style={
        {
          backgroundColor: bgColor,
          backgroundImage: isOndaScene
            ? undefined
            : `radial-gradient(circle at 52% 34%, ${primaryColor}44 0%, ${bgColor} 72%)`,
          overflow: "hidden",
          "--onda-bg": bgColor,
          "--onda-surface": "#0E0E12",
          "--onda-surface-2": "#121217",
          "--onda-border": "#1C1C22",
          "--onda-border-lit": "#26262E",
          "--onda-text": isOndaScene ? accentColor : "#F2F2F4",
          "--onda-dim": dimTextColor,
          "--onda-faint": "#56565F",
          "--onda-accent": primaryColor,
          "--onda-font-display": ONDA_DISPLAY_STACK,
          "--onda-font-body": ONDA_BODY_STACK,
        } as React.CSSProperties
      }
    >
      {/* Onda atmospheric canvas backdrop */}
      {scene.atmo === "mesh" && (
        <MeshGradient
          {...meshGradientSchema.parse({
            colors: [primaryColor, "#26262E", "#121217"],
            background: bgColor,
            opacity: 0.24,
            speed: 0.55,
            seed: 7,
          })}
        />
      )}
      {scene.atmo === "shift" && (
        <GradientShift
          {...gradientShiftSchema.parse({
            from: bgColor,
            to: "#11141D",
            angle: 135,
            speed: 0.18,
          })}
        />
      )}
      {scene.atmo === "grid" && (
        <>
          <MeshGradient
            {...meshGradientSchema.parse({
              colors: [primaryColor, "#1C1F2B", "#101015"],
              background: bgColor,
              opacity: 0.18,
              speed: 0.45,
              seed: 11,
            })}
          />
          <DynamicGrid
            {...dynamicGridSchema.parse({
              cellSize: 72,
              lineColor: "rgba(255, 255, 255, 0.045)",
              speed: 0.25,
            })}
          />
        </>
      )}

      {/* Legacy decorative beams only when non-Onda classic scene */}
      {!isOndaScene && (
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
          <polygon
            points="320,140 435,140 295,540 180,540"
            fill={primaryColor}
            fillOpacity={0.15}
          />
          <polygon
            points="465,140 535,140 395,540 325,540"
            fill={primaryColor}
            fillOpacity={0.09}
          />
        </svg>
      )}

      {/* Deterministic scene layers (supports multi-beat <Sequence> remapping + optical exit dissolve) */}
      {scene.layers.map((layer) => {
        const st = states[layer.id];
        if (!st || !st.visible) return null;

        const isOnda = ONDA_KINDS.has(layer.kind);
        let exitBlurPx = 0;
        let exitDropPx = 0;
        let wrapperOpacity = st.opacity;

        if (isOnda && layer.fadeOut) {
          const [fo0, fo1] = layer.fadeOut;
          if (frame > fo0) {
            const exitProg = interpolate(frame, [fo0, fo1], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: HOUSE_EASE,
            });
            wrapperOpacity = 1 - exitProg;
            exitBlurPx = exitProg * 8;
            exitDropPx = exitProg * 12;
          } else {
            // Let Onda's internal SPRING_SMOOTH / BlurReveal own the entrance opacity!
            wrapperOpacity = layer.alpha ?? 1;
          }
        } else if (isOnda && !layer.fade && !layer.fadeOut) {
          wrapperOpacity = layer.alpha ?? 1;
        }

        const boxNode = (
          <div
            style={{
              position: "absolute",
              left: `${st.cx * W}px`,
              top: `${st.cy * H}px`,
              width: `${st.baseWidth * W}px`,
              height: `${st.baseHeight * H}px`,
              transform: `translate(-50%, calc(-50% + ${exitDropPx.toFixed(2)}px)) scale(${st.scale})`,
              transformOrigin: "center center",
              opacity: wrapperOpacity,
              filter: exitBlurPx > 0.05 ? `blur(${exitBlurPx.toFixed(2)}px)` : undefined,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            {isOnda ? (
              <OndaLayerAdapter
                layer={layer}
                scene={scene}
                accentColor={primaryColor}
                primaryTextColor={isOndaScene ? accentColor : "#F2F2F4"}
                dimTextColor={dimTextColor}
                widthPx={st.baseWidth * W}
              />
            ) : (
              renderLegacyLayerContent(layer, st)
            )}
          </div>
        );

        if (isOnda) {
          return (
            <Sequence
              key={layer.id}
              from={layer.show[0]}
              durationInFrames={Math.max(1, layer.show[1] - layer.show[0])}
              layout="none"
            >
              {boxNode}
            </Sequence>
          );
        }

        return <React.Fragment key={layer.id}>{boxNode}</React.Fragment>;
      })}

      {/* Onda edge vignette for cinematic framing */}
      {isOndaScene && (
        <Vignette {...vignetteSchema.parse({ intensity: 0.52, innerRadius: 42 })} />
      )}

      {/* Optional verification & bounding-box overlay */}
      {showDebugOverlay && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <div
            style={{
              position: "absolute",
              left: `${scene.safe * W}px`,
              top: `${scene.safe * H}px`,
              width: `${(1 - 2 * scene.safe) * W}px`,
              height: `${(1 - 2 * scene.safe) * H}px`,
              border: "2px dashed rgba(242, 242, 244, 0.42)",
              boxSizing: "border-box",
            }}
          />

          {scene.layers.map((layer) => {
            const st = states[layer.id];
            if (!st || !st.visible) return null;
            const hasError = st.safeViolation || collidingIds.has(layer.id);
            const strokeColor = hasError ? "#FF4D6D" : "#38BDF8";

            return (
              <div
                key={`dbg-${layer.id}`}
                style={{
                  position: "absolute",
                  left: `${st.bbox.xMin * W}px`,
                  top: `${st.bbox.yMin * H}px`,
                  width: `${(st.bbox.xMax - st.bbox.xMin) * W}px`,
                  height: `${(st.bbox.yMax - st.bbox.yMin) * H}px`,
                  border: `2px solid ${strokeColor}`,
                  backgroundColor: hasError
                    ? "rgba(255, 77, 109, 0.16)"
                    : "transparent",
                  boxSizing: "border-box",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: "-24px",
                    left: 0,
                    backgroundColor: strokeColor,
                    color: "#041026",
                    fontSize: "14px",
                    fontWeight: 700,
                    fontFamily: "monospace",
                    padding: "2px 6px",
                    borderRadius: "4px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {layer.id} ({layer.kind}) α={st.opacity.toFixed(2)}
                </span>
              </div>
            );
          })}

          <div
            style={{
              position: "absolute",
              left: "24px",
              bottom: "20px",
              backgroundColor: "rgba(8, 8, 10, 0.88)",
              border: "1px solid rgba(255, 255, 255, 0.22)",
              color: "#F2F2F4",
              padding: "8px 14px",
              borderRadius: "8px",
              fontFamily: "monospace",
              fontSize: "16px",
            }}
          >
            Frame {frame}/{scene.frames} ({(frame / scene.fps).toFixed(2)}s) | Safe{" "}
            {(scene.safe * 100).toFixed(0)}% |{" "}
            {activePairs.length > 0
              ? `OVERLAP: ${activePairs.join(", ")}`
              : "CONSTRAINTS OK"}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
