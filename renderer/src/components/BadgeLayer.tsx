import React from "react";

interface BadgeLayerProps {
  text: string;
  fontPx: number;
  bgColor: string;
  textColor: string;
}

export const BadgeLayer: React.FC<BadgeLayerProps> = ({
  text,
  fontPx,
  bgColor,
  textColor,
}) => {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: bgColor,
        color: textColor,
        borderRadius: "999px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: `${fontPx}px`,
        fontFamily:
          '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", sans-serif',
        fontWeight: 700,
        letterSpacing: "0.03em",
        whiteSpace: "nowrap",
        boxShadow: "0 8px 20px rgba(0, 0, 0, 0.22)",
      }}
    >
      {text}
    </div>
  );
};
