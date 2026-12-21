import React from "react";

interface LineLayerProps {
  color: string;
}

export const LineLayer: React.FC<LineLayerProps> = ({ color }) => {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: color,
        borderRadius: "999px",
      }}
    />
  );
};
