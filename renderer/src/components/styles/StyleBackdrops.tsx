import React from "react";
import { AbsoluteFill } from "remotion";
import { SceneSpec } from "../../shared/types";
import {
  BLUEPRINT_LETTER_FONT,
  INK_SERIF_FONT,
  KEYNOTE_UI_FONT,
  resolveBlueprintTokens,
  resolveInkTokens,
  resolveKeynoteTokens,
  resolveRisoTokens,
  resolveSwissTokens,
  risoPlateOffset,
  SWISS_MONO_FONT,
} from "./styleTokens";

/**
 * 1. L33 Swiss International Typographic Grid Backdrop
 */
export const SwissBackdrop: React.FC<{ scene: SceneSpec; frame: number }> = ({
  scene,
  frame,
}) => {
  const tk = resolveSwissTokens(scene.palette);
  const beat = Math.floor(frame / 15) % 4 + 1;
  const bar = Math.floor(frame / 60) + 1;
  const colW = (1920 - 192 - 11 * 24) / 12; // 122px columns, 24px gutters, 96px margins

  return (
    <AbsoluteFill style={{ backgroundColor: tk.page, pointerEvents: "none" }}>
      <svg
        viewBox="0 0 1920 1080"
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        {/* Inner crisp Swiss spread sheet */}
        <rect x={72} y={48} width={1776} height={984} fill={tk.paper} />

        {/* 12-column modular architectural grid */}
        {Array.from({ length: 12 }, (_, i) => {
          const x = 96 + i * (colW + 24);
          return (
            <g key={i}>
              <line
                x1={x}
                y1={72}
                x2={x}
                y2={1008}
                stroke={tk.rule}
                strokeWidth={1}
                strokeOpacity={0.62}
              />
              <line
                x1={x + colW}
                y1={72}
                x2={x + colW}
                y2={1008}
                stroke={tk.rule}
                strokeWidth={1}
                strokeOpacity={0.32}
              />
            </g>
          );
        })}

        {/* Horizontal modular baseline divisions */}
        {[72, 264, 540, 816, 1008].map((y, idx) => (
          <line
            key={y}
            x1={96}
            y1={y}
            x2={1824}
            y2={y}
            stroke={idx === 0 || idx === 4 ? tk.ink : tk.rule}
            strokeWidth={idx === 0 || idx === 4 ? 1.5 : 1}
            strokeOpacity={idx === 0 || idx === 4 ? 0.85 : 0.65}
          />
        ))}

        {/* Museum-grade technical programme notes */}
        <text
          x={96}
          y={62}
          fill={tk.ink}
          fontFamily={SWISS_MONO_FONT}
          fontSize={13}
          fontWeight={700}
          letterSpacing="0.08em"
        >
          PROGRAMME // 12-COLUMN GRID · MODULE 122PX
        </text>
        <text
          x={1824}
          y={62}
          textAnchor="end"
          fill={tk.muted}
          fontFamily={SWISS_MONO_FONT}
          fontSize={13}
          fontWeight={600}
          letterSpacing="0.08em"
        >
          {`BAR 0${bar} · BEAT 0${beat} · 120 BPM`}
        </text>
        <circle cx={96} cy={1022} r={4.5} fill={tk.signal} />
        <text
          x={110}
          y={1026}
          fill={tk.muted}
          fontFamily={SWISS_MONO_FONT}
          fontSize={12}
          fontWeight={600}
          letterSpacing="0.06em"
        >
          ZÜRICH CONSTRUCTIVIST SYSTEM · MOTIONFLOW
        </text>
      </svg>
    </AbsoluteFill>
  );
};

/**
 * 2. L36 Cyanotype Engineering Blueprint Sheet Backdrop
 */
export const BlueprintBackdrop: React.FC<{ scene: SceneSpec; frame: number }> = ({
  scene,
  frame,
}) => {
  const tk = resolveBlueprintTokens(scene.palette);
  const rev = Math.min(9, Math.floor(frame / 45) + 1);

  return (
    <AbsoluteFill style={{ backgroundColor: tk.table, pointerEvents: "none" }}>
      <svg
        viewBox="0 0 1920 1080"
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        <defs>
          <radialGradient id="bp-cyanotype-grad" cx="48%" cy="44%" r="68%">
            <stop offset="0%" stopColor={tk.blueLight} />
            <stop offset="58%" stopColor={tk.blueMid} />
            <stop offset="100%" stopColor={tk.blueDeep} />
          </radialGradient>
          <pattern
            id="bp-mm-grid"
            width={40}
            height={40}
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke={tk.lineFaint}
              strokeWidth={0.9}
            />
          </pattern>
          <pattern
            id="bp-major-grid"
            width={200}
            height={200}
            patternUnits="userSpaceOnUse"
          >
            <rect width={200} height={200} fill="url(#bp-mm-grid)" />
            <path
              d="M 200 0 L 0 0 0 200"
              fill="none"
              stroke={tk.lineDim}
              strokeWidth={1.3}
            />
          </pattern>
        </defs>

        {/* Sheet shadow on dark drafting table */}
        <rect
          x={28}
          y={26}
          width={1872}
          height={1036}
          rx={3}
          fill="rgba(0,0,0,0.55)"
        />
        {/* Cyanotype coated paper sheet */}
        <rect
          x={22}
          y={20}
          width={1876}
          height={1040}
          rx={2}
          fill="url(#bp-cyanotype-grad)"
        />
        <rect x={44} y={40} width={1832} height={1000} fill="url(#bp-major-grid)" />

        {/* Subtle paper fold creases (quarter-folded engineering drawing) */}
        <line
          x1={960}
          y1={20}
          x2={960}
          y2={1060}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth={1.5}
        />
        <line
          x1={962}
          y1={20}
          x2={962}
          y2={1060}
          stroke="rgba(6,16,38,0.34)"
          strokeWidth={1.5}
        />
        <line
          x1={22}
          y1={540}
          x2={1898}
          y2={540}
          stroke="rgba(255,255,255,0.13)"
          strokeWidth={1.5}
        />

        {/* Double white technical sheet border + L36 centering arrows */}
        <rect
          x={36}
          y={32}
          width={1848}
          height={1016}
          fill="none"
          stroke={tk.line}
          strokeWidth={2.2}
        />
        <rect
          x={46}
          y={42}
          width={1828}
          height={996}
          fill="none"
          stroke={tk.lineDim}
          strokeWidth={1.1}
        />

        {/* Midpoint drafting alignment marks */}
        {[
          [960, 32, 0],
          [960, 1048, 180],
          [36, 540, -90],
          [1884, 540, 90],
        ].map(([mx, my, rot], i) => (
          <g key={i} transform={`translate(${mx}, ${my}) rotate(${rot})`}>
            <path
              d="M -10 -10 L 0 4 L 10 -10 M 0 -14 L 0 12"
              fill="none"
              stroke={tk.line}
              strokeWidth={1.6}
            />
          </g>
        ))}

        {/* Coordinate border indices (A-H, 1-5) */}
        {["A", "B", "C", "D", "E", "F", "G", "H"].map((ch, i) => (
          <text
            key={ch}
            x={155 + i * 230}
            y={27}
            textAnchor="middle"
            fill={tk.lineDim}
            fontFamily={BLUEPRINT_LETTER_FONT}
            fontSize={11}
            fontWeight={700}
          >
            {ch}
          </text>
        ))}

        {/* Authentic bottom-right Engineering Title Block */}
        <g transform="translate(1414, 958)">
          <rect
            x={0}
            y={0}
            width={460}
            height={80}
            fill={tk.blueDeep}
            fillOpacity={0.84}
            stroke={tk.line}
            strokeWidth={1.8}
          />
          <line x1={0} y1={38} x2={460} y2={38} stroke={tk.lineDim} strokeWidth={1.1} />
          <line x1={270} y1={0} x2={270} y2={80} stroke={tk.lineDim} strokeWidth={1.1} />
          <line x1={370} y1={38} x2={370} y2={80} stroke={tk.lineDim} strokeWidth={1.1} />
          <text
            x={14}
            y={24}
            fill={tk.line}
            fontFamily={BLUEPRINT_LETTER_FONT}
            fontSize={13}
            fontWeight={700}
          >
            MOTIONFLOW · CYANOTYPE SPEC
          </text>
          <text
            x={284}
            y={24}
            fill={tk.line}
            fontFamily={BLUEPRINT_LETTER_FONT}
            fontSize={13}
            fontWeight={700}
          >
            {`DWG MF-036 · REV.0${rev}`}
          </text>
          <text
            x={14}
            y={63}
            fill={tk.lineDim}
            fontFamily={BLUEPRINT_LETTER_FONT}
            fontSize={12}
          >
            PROJ: ORTHO 2D · TOL ±0.00MM
          </text>
          <text
            x={284}
            y={63}
            fill={tk.lineDim}
            fontFamily={BLUEPRINT_LETTER_FONT}
            fontSize={12}
          >
            SCALE 1:1
          </text>
          <text
            x={384}
            y={63}
            fill={tk.line}
            fontFamily={BLUEPRINT_LETTER_FONT}
            fontSize={12}
            fontWeight={700}
          >
            {`F${String(frame).padStart(3, "0")}`}
          </text>
        </g>
      </svg>
    </AbsoluteFill>
  );
};

/**
 * 3. L42 + V10 Dark Tech Keynote & Liquid-Glass Stage Backdrop
 */
export const KeynoteBackdrop: React.FC<{ scene: SceneSpec; frame: number }> = ({
  scene,
  frame,
}) => {
  const tk = resolveKeynoteTokens(scene.palette);
  const t = frame / Math.max(1, scene.fps);
  const sweepX = -25 + ((t * 26) % 150);

  return (
    <AbsoluteFill style={{ backgroundColor: tk.stage, pointerEvents: "none" }}>
      {/* Slow-drifting Aurora / Liquid-Glass ambient glow */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 68% 48% at 50% 12%, rgba(56, 89, 150, 0.24) 0%, transparent 72%), radial-gradient(circle 520px at ${(38 + Math.sin(t * 0.45) * 12).toFixed(1)}% ${(44 + Math.cos(t * 0.35) * 10).toFixed(1)}%, ${tk.accent}19 0%, transparent 72%)`,
        }}
      />

      {/* L42 48px Hairline Grid (3% minor, 6.5% every 4th line) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `
            linear-gradient(to right, rgba(255,255,255,0.065) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.065) 1px, transparent 1px),
            linear-gradient(to right, rgba(255,255,255,0.026) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.026) 1px, transparent 1px)
          `,
          backgroundSize: "192px 192px, 192px 192px, 48px 48px, 48px 48px",
        }}
      />

      {/* Moving Light-Reveal diagonal beam */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `linear-gradient(108deg, transparent ${sweepX - 18}%, rgba(255,255,255,0.045) ${sweepX}%, transparent ${sweepX + 18}%)`,
        }}
      />

      {/* 52% Cinema Corner Vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse 78% 76% at 50% 50%, transparent 46%, rgba(3, 4, 8, 0.64) 100%)",
        }}
      />

      {/* Subtle Keynote Stage Telemetry */}
      <div
        style={{
          position: "absolute",
          left: 56,
          right: 56,
          top: 32,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: KEYNOTE_UI_FONT,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.12em",
          color: "rgba(138, 149, 169, 0.46)",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              backgroundColor: tk.accent,
              boxShadow: `0 0 10px ${tk.accent}`,
            }}
          />
          MOTIONFLOW KEYNOTE STAGE
        </span>
        <span>SNAP-GRID 48PX · 120 BPM</span>
      </div>
    </AbsoluteFill>
  );
};

/**
 * 4. L28 + L40 Risograph Stencil Overprint & Cotton Paper Backdrop
 */
export const RisoBackdrop: React.FC<{ scene: SceneSpec; frame: number }> = ({
  scene,
  frame,
}) => {
  const tk = resolveRisoTokens(scene.palette);
  const { dx, dy } = risoPlateOffset(frame, scene.fps);

  return (
    <AbsoluteFill style={{ backgroundColor: tk.paper, pointerEvents: "none" }}>
      <svg
        viewBox="0 0 1920 1080"
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        <defs>
          <pattern
            id="riso-halftone-bg"
            width={10}
            height={10}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(18)"
          >
            <circle cx={5} cy={5} r={1.05} fill={tk.plateA} fillOpacity={0.11} />
          </pattern>
          <pattern
            id="riso-dot-grid"
            width={36}
            height={36}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={18} cy={18} r={1.15} fill={tk.ink} fillOpacity={0.15} />
          </pattern>
        </defs>

        {/* Paper dot-grid & faint stencil halftone screen */}
        <rect x={44} y={36} width={1832} height={1008} fill="url(#riso-dot-grid)" />
        <rect x={44} y={36} width={1832} height={220} fill="url(#riso-halftone-bg)" />

        {/* Double-plate misregistered print frame */}
        <rect
          x={52}
          y={44}
          width={1816}
          height={992}
          fill="none"
          stroke={tk.plateA}
          strokeWidth={2}
          strokeOpacity={0.38}
        />
        <rect
          x={52 + dx}
          y={44 + dy}
          width={1816}
          height={992}
          fill="none"
          stroke={tk.plateB}
          strokeWidth={2}
          strokeOpacity={0.34}
        />

        {/* Corner print registration targets (⊕) */}
        {[
          [52, 44],
          [1868, 44],
          [52, 1036],
          [1868, 1036],
        ].map(([cx, cy], idx) => (
          <g key={idx}>
            <circle
              cx={cx}
              cy={cy}
              r={10}
              fill="none"
              stroke={tk.plateA}
              strokeWidth={1.6}
            />
            <line
              x1={cx - 15}
              y1={cy}
              x2={cx + 15}
              y2={cy}
              stroke={tk.plateA}
              strokeWidth={1.4}
            />
            <line
              x1={cx}
              y1={cy - 15}
              x2={cx}
              y2={cy + 15}
              stroke={tk.plateA}
              strokeWidth={1.4}
            />
            <circle
              cx={cx + dx}
              cy={cy + dy}
              r={10}
              fill="none"
              stroke={tk.plateB}
              strokeWidth={1.5}
              strokeOpacity={0.85}
            />
          </g>
        ))}

        {/* Edition colophon */}
        <text
          x={82}
          y={1020}
          fill={tk.plateA}
          fontFamily={SWISS_MONO_FONT}
          fontSize={13}
          fontWeight={700}
          letterSpacing="0.08em"
        >
          STENCIL DUPLICATOR · 2-PLATE OVERPRINT
        </text>
      </svg>
    </AbsoluteFill>
  );
};

/**
 * 5. L19 Chinese Xieyi Ink Wash (宣纸留白与墨晕) Backdrop
 */
export const InkBackdrop: React.FC<{ scene: SceneSpec; frame: number }> = ({
  scene,
  frame,
}) => {
  const tk = resolveInkTokens(scene.palette);
  const t = frame / Math.max(1, scene.fps);

  return (
    <AbsoluteFill style={{ backgroundColor: tk.paper, pointerEvents: "none" }}>
      <svg
        viewBox="0 0 1920 1080"
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        <defs>
          <radialGradient id="ink-xuan-wash" cx="50%" cy="46%" r="70%">
            <stop offset="0%" stopColor={tk.paper} />
            <stop offset="76%" stopColor={tk.paper} />
            <stop offset="100%" stopColor={tk.paperWarm} />
          </radialGradient>
          <linearGradient id="ink-far-mist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(36, 34, 30, 0.08)" />
            <stop offset="65%" stopColor="rgba(36, 34, 30, 0.02)" />
            <stop offset="100%" stopColor="rgba(242, 236, 222, 0)" />
          </linearGradient>
        </defs>

        <rect x={0} y={0} width={1920} height={1080} fill="url(#ink-xuan-wash)" />

        {/* Subtle far-distance清墨 (qing-ink) mountain mist silhouette leaving 75% blank paper */}
        <path
          d={`M -40 430 Q ${340 + Math.sin(t * 0.3) * 14} 330 760 405 T 1560 365 T 1960 415 L 1960 560 L -40 560 Z`}
          fill="url(#ink-far-mist)"
        />

        {/* Delicate handmade Xuan paper fibres */}
        {Array.from({ length: 18 }, (_, i) => {
          const fx = ((i * 197 + 83) % 1780) + 70;
          const fy = ((i * 131 + 61) % 940) + 70;
          return (
            <path
              key={i}
              d={`M ${fx} ${fy} Q ${fx + 14} ${fy - 4} ${fx + 26} ${fy + 3}`}
              fill="none"
              stroke="rgba(120, 106, 84, 0.16)"
              strokeWidth={1.1}
              strokeLinecap="round"
            />
          );
        })}

        {/* Classical scroll colophon corner mark */}
        <g transform="translate(1828, 76)">
          <rect
            x={-14}
            y={-14}
            width={28}
            height={28}
            rx={2}
            fill="none"
            stroke={tk.seal}
            strokeWidth={1.6}
            strokeOpacity={0.62}
          />
          <text
            x={0}
            y={5}
            textAnchor="middle"
            fill={tk.seal}
            fillOpacity={0.75}
            fontFamily={INK_SERIF_FONT}
            fontSize={14}
            fontWeight={700}
          >
            墨
          </text>
        </g>
      </svg>
    </AbsoluteFill>
  );
};
