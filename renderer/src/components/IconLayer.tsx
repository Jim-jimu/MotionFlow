import React from "react";
import { Circle, Polygon, Rect } from "@remotion/shapes";
import { IconShape } from "../shared/types";
import { renderRegisteredIcon } from "./iconRegistry";

interface IconLayerProps {
  iconName: string;
  shape?: IconShape;
  color: string;
  iconColor: string;
  widthPx: number;
  heightPx: number;
}

export const IconLayer: React.FC<IconLayerProps> = ({
  iconName,
  shape = "rounded",
  color,
  iconColor,
  widthPx,
  heightPx,
}) => {
  const side = Math.min(widthPx, heightPx);
  const r = Math.max(16, Math.floor(side * 0.46));
  const iconSize = Math.round(side * (shape === "none" ? 0.72 : 0.46));

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxSizing: "border-box",
      }}
    >
      {shape === "hex" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Polygon
            points={6}
            radius={r}
            cornerRadius={Math.round(side * 0.08)}
            fill={`${color}2E`}
            stroke={color}
            strokeWidth={3}
          />
        </div>
      )}

      {shape === "circle" && (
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
            radius={r}
            fill={`${color}2B`}
            stroke={color}
            strokeWidth={3}
          />
        </div>
      )}

      {shape === "ring" && (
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
            radius={r}
            fill="transparent"
            stroke={color}
            strokeWidth={5}
          />
        </div>
      )}

      {shape === "rounded" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Rect
            width={Math.round(side * 0.9)}
            height={Math.round(side * 0.9)}
            cornerRadius={Math.round(side * 0.24)}
            fill={`${color}2B`}
            stroke={color}
            strokeWidth={3}
          />
        </div>
      )}

      <div style={{ position: "relative", display: "flex" }}>
        {renderRegisteredIcon(iconName, {
          size: iconSize,
          color: iconColor,
          strokeWidth: 2.2,
        })}
      </div>
    </div>
  );
};
