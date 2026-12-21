import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { aabbIntersects, evaluateLayerAtFrame } from "../shared/kinematics";
import {
  FrameLayerState,
  LayerSpec,
  MotionFlowCompositionProps,
} from "../shared/types";
import { BadgeLayer } from "./BadgeLayer";
import { ChartLayer } from "./ChartLayer";
import { IconLayer } from "./IconLayer";
import { LineLayer } from "./LineLayer";
import { MetricLayer } from "./MetricLayer";
import { ProgressRingLayer } from "./ProgressRingLayer";
import { RectLayer } from "./RectLayer";
import { SkylineLayer } from "./SkylineLayer";
import { TextLayer } from "./TextLayer";
import { TrainLayer } from "./TrainLayer";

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
  const frame = useCurrentFrame();
  const [W, H] = scene.size;
  const bgColor = resolveColor(scene.palette, 0, "#081F47");
  const primaryColor = resolveColor(scene.palette, 1, "#408AEF");
  const accentColor = resolveColor(scene.palette, 2, "#B6F7FF");

  const states: Record<string, FrameLayerState> = {};
  for (const layer of scene.layers) {
    states[layer.id] = evaluateLayerAtFrame(frame, layer, scene);
  }

  const collidingIds = new Set<string>();
  const activePairs: string[] = [];
  for (const [a, b] of scene.checks?.noOverlap ?? []) {
    const sa = states[a];
    const sb = states[b];
    if (sa?.visible && sb?.visible && aabbIntersects(sa.bbox, sb.bbox)) {
      collidingIds.add(a);
      collidingIds.add(b);
      activePairs.push(`${a}×${b}`);
    }
  }

  const renderLayerContent = (layer: LayerSpec, st: FrameLayerState) => {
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
      style={{
        backgroundColor: bgColor,
        backgroundImage: `radial-gradient(circle at 52% 34%, ${primaryColor}44 0%, ${bgColor} 72%)`,
        overflow: "hidden",
      }}
    >
      {/* Subtle geometric diagonal accent beams matching MotionFlow Studio identity */}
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

      {/* Deterministic scene layers */}
      {scene.layers.map((layer) => {
        const st = states[layer.id];
        if (!st || !st.visible) return null;

        return (
          <div
            key={layer.id}
            style={{
              position: "absolute",
              left: `${st.cx * W}px`,
              top: `${st.cy * H}px`,
              width: `${st.baseWidth * W}px`,
              height: `${st.baseHeight * H}px`,
              transform: `translate(-50%, -50%) scale(${st.scale})`,
              transformOrigin: "center center",
              opacity: st.opacity,
              pointerEvents: "none",
            }}
          >
            {renderLayerContent(layer, st)}
          </div>
        );
      })}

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
              border: "2px dashed rgba(182, 247, 255, 0.55)",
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
              backgroundColor: "rgba(4, 16, 38, 0.84)",
              border: "1px solid rgba(182, 247, 255, 0.35)",
              color: "#E2F2FF",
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
