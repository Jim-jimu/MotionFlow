import React from "react";
import { BauhausTrainGroup } from "./bauhaus/BauhausCityVectors";
import { resolveBauhausInks } from "./bauhaus/bauhausUtils";

interface TrainLayerProps {
  color: string;
  accentColor: string;
  darkColor: string;
  isBauhaus?: boolean;
  palette?: string[];
}

export const TrainLayer: React.FC<TrainLayerProps> = ({
  color,
  accentColor,
  darkColor,
  isBauhaus = false,
  palette,
}) => {
  if (isBauhaus) {
    const inks = resolveBauhausInks(
      palette ?? ["#F7F1DF", "#11141A", "#163FD2", "#F3462B", "#FFCC18"]
    );
    return (
      <svg
        viewBox="-355 -70 710 146"
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          overflow: "visible",
        }}
      >
        <BauhausTrainGroup inks={inks} />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 806 151"
      preserveAspectRatio="none"
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}
    >
      <defs>
        <linearGradient id="mf-train-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor={color} />
          <stop offset="100%" stopColor={accentColor} />
        </linearGradient>
        <linearGradient id="mf-train-streak" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={color} stopOpacity={0} />
          <stop offset="100%" stopColor={color} stopOpacity={0.65} />
        </linearGradient>
      </defs>

      {/* Speed motion streaks trailing behind */}
      <rect x="-130" y="26" width="180" height="5" rx="2.5" fill="url(#mf-train-streak)" />
      <rect x="-90" y="72" width="130" height="4" rx="2" fill="url(#mf-train-streak)" />
      <rect x="-150" y="116" width="190" height="5" rx="2.5" fill="url(#mf-train-streak)" />

      {/* Undercarriage shadow / bogie skirt */}
      <path
        d="M 16 124 L 758 124 Q 785 124 794 134 L 16 134 Z"
        fill={darkColor}
        fillOpacity={0.75}
      />

      {/* Aerodynamic bullet train hull */}
      <path
        d="M 14 26 Q 14 16 26 16 L 635 16 Q 718 16 776 78 Q 802 106 798 120 Q 795 128 776 128 L 14 128 Z"
        fill="url(#mf-train-body)"
      />

      {/* Accent stripe along lower hull */}
      <path
        d="M 14 102 L 786 102 Q 796 112 794 116 L 14 116 Z"
        fill={accentColor}
        fillOpacity={0.88}
      />

      {/* Car articulation seams */}
      <line x1="255" y1="18" x2="242" y2="126" stroke={darkColor} strokeOpacity={0.35} strokeWidth={3} />
      <line x1="510" y1="18" x2="497" y2="126" stroke={darkColor} strokeOpacity={0.35} strokeWidth={3} />

      {/* Panoramic passenger window band */}
      <g fill={darkColor} fillOpacity={0.88}>
        <polygon points="34,42 232,42 224,78 28,78" />
        <polygon points="274,42 486,42 478,78 266,78" />
        <polygon points="528,42 645,42 664,78 520,78" />
        {/* Tapered cockpit windshield */}
        <path d="M 664 40 Q 716 42 756 80 L 682 80 Z" />
      </g>

      {/* Window glass highlights */}
      <g fill={color} fillOpacity={0.35}>
        <polygon points="58,45 86,45 76,75 48,75" />
        <polygon points="310,45 340,45 330,75 300,75" />
        <polygon points="558,45 585,45 575,75 548,75" />
      </g>

      {/* Luminous front LED headlight */}
      <ellipse cx="782" cy="108" rx="10" ry="5" fill="#FFFFFF" />
    </svg>
  );
};
