import React from "react";
import { renderRegisteredIcon } from "./iconRegistry";

interface ChartLayerProps {
  series: number[];
  titleText?: string;
  subText?: string;
  iconName?: string;
  localFrame: number;
  barColor: string;
  peakColor: string;
  textColor: string;
  darkBgColor: string;
  radius?: number;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export const ChartLayer: React.FC<ChartLayerProps> = ({
  series,
  titleText,
  subText,
  iconName,
  localFrame,
  barColor,
  peakColor,
  textColor,
  darkBgColor,
  radius = 28,
}) => {
  const safeSeries = series.length > 0 ? series : [25, 50, 75, 100];
  const maxVal = Math.max(1e-3, ...safeSeries);
  const peakIdx = safeSeries.indexOf(Math.max(...safeSeries));

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: `${darkBgColor}CC`,
        border: `2px solid ${barColor}55`,
        borderRadius: `${radius}px`,
        padding: "26px 32px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
      }}
    >
      {/* Header row */}
      {(titleText || subText || iconName) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {iconName &&
              renderRegisteredIcon(iconName, {
                size: 24,
                color: peakColor,
                strokeWidth: 2.3,
              })}
            {titleText && (
              <span
                style={{
                  color: textColor,
                  fontSize: "24px",
                  fontWeight: 700,
                  fontFamily:
                    '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
                  letterSpacing: "0.02em",
                }}
              >
                {titleText}
              </span>
            )}
          </div>
          {subText && (
            <span
              style={{
                backgroundColor: `${peakColor}29`,
                color: peakColor,
                border: `1px solid ${peakColor}77`,
                padding: "4px 12px",
                borderRadius: "999px",
                fontSize: "18px",
                fontWeight: 700,
                fontFamily:
                  '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
              }}
            >
              {subText}
            </span>
          )}
        </div>
      )}

      {/* Plot area with reference gridlines & staggered bars */}
      <div
        style={{
          position: "relative",
          flex: 1,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: "18px",
          paddingTop: "28px",
          borderBottom: "2px solid rgba(255, 255, 255, 0.16)",
        }}
      >
        {[0.25, 0.5, 0.75].map((lvl) => (
          <div
            key={lvl}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: `${lvl * 100}%`,
              borderTop: "1px dashed rgba(255, 255, 255, 0.12)",
              pointerEvents: "none",
            }}
          />
        ))}

        {safeSeries.map((val, idx) => {
          const staggerFrame = Math.max(0, localFrame - idx * 4);
          const grow = easeOutCubic(staggerFrame / 22);
          const normH = Math.max(0.06, (val / maxVal) * 0.84) * grow;
          const isPeak = idx === peakIdx;
          const fill = isPeak ? peakColor : barColor;

          return (
            <div
              key={idx}
              style={{
                flex: 1,
                height: "100%",
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                alignItems: "center",
                position: "relative",
              }}
            >
              <span
                style={{
                  color: isPeak ? peakColor : "rgba(255, 255, 255, 0.78)",
                  fontSize: "18px",
                  fontWeight: 700,
                  fontFamily:
                    '"Inter", "SF Pro Display", "Helvetica Neue", monospace',
                  fontVariantNumeric: "tabular-nums",
                  marginBottom: "6px",
                  opacity: grow,
                }}
              >
                {Number.isInteger(val) ? val : val.toFixed(1)}
              </span>
              <div
                style={{
                  width: "100%",
                  maxWidth: "74px",
                  height: `${(normH * 100).toFixed(2)}%`,
                  background: isPeak
                    ? `linear-gradient(180deg, ${peakColor} 0%, ${barColor} 100%)`
                    : `linear-gradient(180deg, ${fill}DD 0%, ${fill}66 100%)`,
                  borderTopLeftRadius: "10px",
                  borderTopRightRadius: "10px",
                  boxShadow: isPeak ? `0 0 22px ${peakColor}55` : "none",
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
