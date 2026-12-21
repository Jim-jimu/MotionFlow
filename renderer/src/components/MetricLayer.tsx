import React from "react";
import { renderRegisteredIcon } from "./iconRegistry";

interface MetricLayerProps {
  valueText: string;
  labelText?: string;
  iconName?: string;
  progressVal?: number;
  localFrame: number;
  accentColor: string;
  textColor: string;
  darkBgColor: string;
  fontPx?: number;
  radius?: number;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const MetricLayer: React.FC<MetricLayerProps> = ({
  valueText,
  labelText,
  iconName,
  progressVal,
  localFrame,
  accentColor,
  textColor,
  darkBgColor,
  fontPx = 104,
  radius = 28,
}) => {
  const animRatio = easeOutCubic(localFrame / 28);
  const barTarget = progressVal !== undefined ? Math.max(0, Math.min(100, progressVal)) : undefined;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: `${darkBgColor}CC`,
        backgroundImage: `radial-gradient(circle at 88% 16%, ${accentColor}38 0%, transparent 62%)`,
        border: `2px solid ${accentColor}66`,
        borderRadius: `${radius}px`,
        padding: "28px 34px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
      }}
    >
      {/* Top icon & accent tag row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {iconName ? (
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              backgroundColor: `${accentColor}26`,
              border: `1.5px solid ${accentColor}88`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {renderRegisteredIcon(iconName, {
              size: 28,
              color: accentColor,
              strokeWidth: 2.3,
            })}
          </div>
        ) : (
          <div
            style={{
              width: "36px",
              height: "6px",
              borderRadius: "999px",
              backgroundColor: accentColor,
            }}
          />
        )}

        <div
          style={{
            width: "10px",
            height: "10px",
            borderRadius: "50%",
            backgroundColor: accentColor,
            boxShadow: `0 0 14px ${accentColor}`,
          }}
        />
      </div>

      {/* Hero figure + unit caption */}
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div
          style={{
            color: textColor,
            fontSize: `${fontPx}px`,
            fontFamily:
              '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
            fontWeight: 900,
            lineHeight: 1.0,
            letterSpacing: "-0.03em",
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {valueText}
        </div>
        {labelText && (
          <div
            style={{
              color: accentColor,
              fontSize: `${Math.max(20, Math.round(fontPx * 0.25))}px`,
              fontFamily:
                '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              whiteSpace: "nowrap",
            }}
          >
            {labelText}
          </div>
        )}
      </div>

      {/* Optional deterministic energy/progress bar */}
      {barTarget !== undefined && (
        <div
          style={{
            width: "100%",
            height: "10px",
            borderRadius: "999px",
            backgroundColor: "rgba(255, 255, 255, 0.12)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${(barTarget * animRatio).toFixed(2)}%`,
              height: "100%",
              borderRadius: "999px",
              backgroundColor: accentColor,
            }}
          />
        </div>
      )}
    </div>
  );
};
