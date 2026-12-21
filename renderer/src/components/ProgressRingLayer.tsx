import React from "react";
import { Circle, makePie } from "@remotion/shapes";
import { renderRegisteredIcon } from "./iconRegistry";

interface ProgressRingLayerProps {
  targetPercent: number;
  primaryText?: string;
  subText?: string;
  iconName?: string;
  localFrame: number;
  ringColor: string;
  textColor: string;
  darkBgColor: string;
  widthPx: number;
  heightPx: number;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const ProgressRingLayer: React.FC<ProgressRingLayerProps> = ({
  targetPercent,
  primaryText,
  subText,
  iconName,
  localFrame,
  ringColor,
  textColor,
  darkBgColor,
  widthPx,
  heightPx,
}) => {
  const side = Math.min(widthPx, heightPx);
  const stroke = Math.max(10, Math.round(side * 0.075));
  const radius = Math.max(24, Math.floor((side - stroke * 2 - 12) / 2));

  const clampedTarget = Math.max(0, Math.min(100, targetPercent));
  const currentPct = clampedTarget * easeOutCubic(localFrame / 30);
  const progress = Math.max(0.001, Math.min(0.9999, currentPct / 100));
  const pieArc = makePie({
    radius,
    progress,
    closePath: false,
  });

  const displayMain = primaryText ?? `${Math.round(currentPct)}%`;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: `${darkBgColor}99`,
        borderRadius: "50%",
        boxSizing: "border-box",
      }}
    >
      {/* Background track using @remotion/shapes Circle */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Circle
          radius={radius}
          fill="transparent"
          stroke="rgba(255, 255, 255, 0.14)"
          strokeWidth={stroke}
        />
      </div>

      {/* Foreground animated progress arc using @remotion/shapes makePie */}
      <svg
        width={pieArc.width}
        height={pieArc.height}
        viewBox={`0 0 ${pieArc.width} ${pieArc.height}`}
        style={{
          position: "absolute",
          overflow: "visible",
        }}
      >
        <path
          d={pieArc.path}
          fill="none"
          stroke={ringColor}
          strokeWidth={stroke}
          strokeLinecap="round"
        />
      </svg>

      {/* Center readout */}
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "4px",
        }}
      >
        {iconName &&
          renderRegisteredIcon(iconName, {
            size: Math.round(side * 0.13),
            color: ringColor,
            strokeWidth: 2.4,
          })}
        <span
          style={{
            color: textColor,
            fontSize: `${Math.round(side * 0.2)}px`,
            fontWeight: 800,
            fontFamily:
              '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
            fontVariantNumeric: "tabular-nums",
            lineHeight: 1.05,
          }}
        >
          {displayMain}
        </span>
        {subText && (
          <span
            style={{
              color: ringColor,
              fontSize: `${Math.max(13, Math.round(side * 0.068))}px`,
              fontWeight: 700,
              fontFamily:
                '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {subText}
          </span>
        )}
      </div>
    </div>
  );
};
