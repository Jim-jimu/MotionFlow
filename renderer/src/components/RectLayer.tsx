import React from "react";

interface RectLayerProps {
  color: string;
  radius: number;
}

export const RectLayer: React.FC<RectLayerProps> = ({ color, radius }) => {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: color,
        borderRadius: `${radius}px`,
        boxShadow: "0 16px 40px rgba(0, 0, 0, 0.25)",
        border: "1px solid rgba(255, 255, 255, 0.16)",
      }}
    />
  );
};
