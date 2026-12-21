import React from "react";
import { renderRegisteredIcon } from "./iconRegistry";

interface BadgeLayerProps {
  text: string;
  fontPx: number;
  bgColor: string;
  textColor: string;
  iconName?: string;
}

export const BadgeLayer: React.FC<BadgeLayerProps> = ({
  text,
  fontPx,
  bgColor,
  textColor,
  iconName,
}) => {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: `${bgColor}33`,
        border: `2px solid ${bgColor}`,
        color: textColor,
        borderRadius: "999px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: `${Math.round(fontPx * 0.36)}px`,
        fontSize: `${fontPx}px`,
        fontFamily:
          '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
        fontWeight: 700,
        letterSpacing: "0.05em",
        whiteSpace: "nowrap",
        boxSizing: "border-box",
      }}
    >
      {iconName &&
        renderRegisteredIcon(iconName, {
          size: Math.round(fontPx * 0.95),
          color: textColor,
          strokeWidth: 2.4,
        })}
      <span>{text}</span>
    </div>
  );
};
