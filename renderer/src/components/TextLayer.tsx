import React from "react";

interface TextLayerProps {
  text: string;
  fontPx: number;
  color: string;
}

export const TextLayer: React.FC<TextLayerProps> = ({ text, fontPx, color }) => {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color,
        fontSize: `${fontPx}px`,
        fontFamily:
          '"Inter", "SF Pro Display", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", sans-serif',
        fontWeight: 800,
        fontStyle: "italic",
        letterSpacing: "0.02em",
        lineHeight: 1.1,
        whiteSpace: "nowrap",
        textShadow: "0 8px 28px rgba(4, 15, 38, 0.45)",
        userSelect: "none",
      }}
    >
      {text}
    </div>
  );
};
