import React from "react";
import { BauhausSkylineGroup } from "./bauhaus/BauhausCityVectors";
import { outCubic, resolveBauhausInks } from "./bauhaus/bauhausUtils";

interface SkylineLayerProps {
  color: string;
  accentColor: string;
  bgColor: string;
  isBauhaus?: boolean;
  palette?: string[];
  timeSec?: number;
}

export const SkylineLayer: React.FC<SkylineLayerProps> = ({
  color,
  accentColor,
  bgColor,
  isBauhaus = false,
  palette,
  timeSec = 2,
}) => {
  if (isBauhaus) {
    const inks = resolveBauhausInks(
      palette ?? ["#F7F1DF", "#11141A", "#163FD2", "#F3462B", "#FFCC18"]
    );
    const reveal = outCubic(0, 0.42, timeSec);
    return (
      <svg
        viewBox="0 475 1920 605"
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          overflow: "visible",
        }}
      >
        <g transform={`translate(0, ${((1 - reveal) * 260).toFixed(1)})`}>
          <BauhausSkylineGroup
            timeSec={timeSec}
            reveal={reveal}
            inks={inks}
            uid="main-sky"
          />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 1920 605"
      preserveAspectRatio="none"
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}
    >
      <defs>
        <linearGradient id="mf-sky-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.32} />
          <stop offset="100%" stopColor={bgColor} stopOpacity={0.85} />
        </linearGradient>
        <linearGradient id="mf-sky-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.68} />
          <stop offset="100%" stopColor={bgColor} stopOpacity={0.95} />
        </linearGradient>
        <linearGradient id="mf-viaduct" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={color} stopOpacity={0.75} />
          <stop offset="55%" stopColor={accentColor} stopOpacity={0.85} />
          <stop offset="100%" stopColor={color} stopOpacity={0.75} />
        </linearGradient>
      </defs>

      {/* Sweeping transit light arc */}
      <path
        d="M 920 390 Q 1440 40 1940 140"
        fill="none"
        stroke={accentColor}
        strokeWidth={4}
        strokeOpacity={0.45}
      />

      {/* Distant skyline silhouette */}
      <g fill="url(#mf-sky-back)">
        <rect x="40" y="210" width="110" height="395" rx="3" />
        <rect x="170" y="150" width="135" height="455" rx="3" />
        <rect x="330" y="240" width="95" height="365" rx="3" />
        <rect x="980" y="170" width="125" height="435" rx="3" />
        <rect x="1130" y="120" width="150" height="485" rx="3" />
        <rect x="1310" y="185" width="115" height="420" rx="3" />
        <rect x="1630" y="110" width="130" height="495" rx="3" />
        <rect x="1785" y="160" width="110" height="445" rx="3" />
      </g>

      {/* Midground architectural towers + signature spire */}
      <g fill="url(#mf-sky-mid)">
        <rect x="95" y="265" width="125" height="340" rx="4" />
        <rect x="255" y="220" width="140" height="385" rx="4" />
        <rect x="1060" y="230" width="130" height="375" rx="4" />
        <rect x="1220" y="165" width="135" height="440" rx="4" />
        {/* Spire skyscraper */}
        <rect x="1450" y="20" width="6" height="85" fill={accentColor} opacity={0.85} />
        <rect x="1418" y="105" width="70" height="50" rx="2" />
        <rect x="1390" y="155" width="126" height="450" rx="4" />
        <rect x="1550" y="210" width="135" height="395" rx="4" />
        <rect x="1715" y="240" width="145" height="365" rx="4" />
      </g>

      {/* Subtle lit office window accents */}
      <g fill={accentColor} fillOpacity={0.55}>
        <rect x="1418" y="185" width="14" height="22" rx="2" />
        <rect x="1442" y="185" width="14" height="22" rx="2" />
        <rect x="1418" y="220" width="14" height="22" rx="2" />
        <rect x="1466" y="220" width="14" height="22" rx="2" />
        <rect x="1580" y="245" width="12" height="20" rx="2" />
        <rect x="1604" y="245" width="12" height="20" rx="2" />
        <rect x="1250" y="200" width="12" height="18" rx="2" />
        <rect x="1274" y="200" width="12" height="18" rx="2" />
      </g>

      {/* Elevated rail viaduct deck & pillars aligned beneath train track */}
      <g>
        <rect x="-40" y="408" width="2000" height="18" fill="url(#mf-viaduct)" />
        <rect x="-40" y="404" width="2000" height="4" fill={accentColor} fillOpacity={0.85} />
        {[140, 420, 700, 980, 1260, 1540, 1800].map((px) => (
          <rect
            key={px}
            x={px}
            y="426"
            width="28"
            height="180"
            fill={color}
            fillOpacity={0.45}
          />
        ))}
      </g>
    </svg>
  );
};
