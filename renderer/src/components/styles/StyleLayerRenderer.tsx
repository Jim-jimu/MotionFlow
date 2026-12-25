import React from "react";
import { LayerSpec, resolveLayerSub, resolveLayerText, SceneSpec } from "../../shared/types";
import { hasCjk, lerp, outCubic } from "../bauhaus/bauhausUtils";
import {
  BLUEPRINT_LETTER_FONT,
  blueprintStroke,
  INK_CALLIGRAPHY_FONT,
  INK_SERIF_FONT,
  inkStrokeEase,
  KEYNOTE_DISPLAY_FONT,
  KEYNOTE_UI_FONT,
  keynoteSnap,
  lim,
  resolveBlueprintTokens,
  resolveInkTokens,
  resolveKeynoteTokens,
  resolveRisoTokens,
  resolveSwissTokens,
  RISO_DISPLAY_FONT,
  RISO_SERIF_FONT,
  risoPlateOffset,
  scrambleNumberText,
  SWISS_MONO_FONT,
  SWISS_SANS_FONT,
  swissSnap,
} from "./styleTokens";

export interface StyleLayerRendererProps {
  styleName: "swiss" | "blueprint" | "keynote" | "riso" | "ink";
  layer: LayerSpec;
  scene: SceneSpec;
  frame: number;
  cxNorm: number;
  cyNorm: number;
  widthPx: number;
  heightPx: number;
}

function getLayerLines(scene: SceneSpec, layer: LayerSpec, fallback = "MOTIONFLOW"): string[] {
  const raw = resolveLayerText(layer, scene.slots, fallback);
  const parts = raw
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [raw];
}

function getLayerSub(scene: SceneSpec, layer: LayerSpec): string | undefined {
  return resolveLayerSub(layer, scene.slots);
}

/* ============================================================================
 * 1. L33 SWISS INTERNATIONAL TYPOGRAPHIC STYLE
 * ========================================================================== */
const SwissLayerView: React.FC<StyleLayerRendererProps> = ({
  layer,
  scene,
  frame,
  cxNorm,
}) => {
  const tk = resolveSwissTokens(scene.palette);
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const lines = getLayerLines(scene, layer, "01");
  const sub = getLayerSub(scene, layer);

  if (
    layer.kind === "poster_title" ||
    layer.kind === "title_card" ||
    layer.kind === "text" ||
    layer.kind === "blur_text" ||
    layer.kind === "shimmer_text"
  ) {
    const fontPx = layer.fontPx ?? 116;
    const ruleP = swissSnap(0, 0.35, localSec);
    const isLeft = cxNorm <= 0.54;
    const isSignalAccent = layer.shape === "rounded" || layer.color === 2;

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: isLeft ? "flex-start" : "flex-end",
          textAlign: isLeft ? "left" : "right",
        }}
      >
        {/* 1.5px top Swiss programme rule */}
        <div
          style={{
            width: `${(ruleP * 100).toFixed(1)}%`,
            height: 2,
            backgroundColor: tk.ink,
            marginBottom: 14,
          }}
        />
        {sub && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: Math.round(fontPx * 0.14),
              overflow: "hidden",
            }}
          >
            <span
              style={{
                width: 11,
                height: 11,
                backgroundColor: tk.signal,
                display: "inline-block",
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontFamily: hasCjk(sub) ? SWISS_SANS_FONT : SWISS_MONO_FONT,
                fontSize: Math.max(17, Math.round(fontPx * 0.2)),
                fontWeight: 700,
                letterSpacing: "0.08em",
                color: tk.muted,
                transform: `translateY(${((1 - swissSnap(0.04, 0.4, localSec)) * 110).toFixed(1)}%)`,
              }}
            >
              {sub}
            </span>
          </div>
        )}

        {lines.map((ln, idx) => {
          const p = swissSnap(0.08 + idx * 0.12, 0.46 + idx * 0.12, localSec);
          const cjk = hasCjk(ln);
          return (
            <div key={idx} style={{ overflow: "hidden", paddingBottom: 4 }}>
              <div
                style={{
                  fontFamily: SWISS_SANS_FONT,
                  fontSize: fontPx,
                  fontWeight: cjk ? 700 : 800,
                  lineHeight: 1.04,
                  letterSpacing: "-0.035em",
                  color: isSignalAccent && idx === lines.length - 1 ? tk.signal : tk.ink,
                  whiteSpace: "nowrap",
                  transform: `translateY(${((1 - p) * 112).toFixed(1)}%)`,
                }}
              >
                {ln}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (
    layer.kind === "metric" ||
    layer.kind === "stat_card" ||
    layer.kind === "stopwatch_dial" ||
    layer.kind === "ring" ||
    layer.kind === "viewfinder"
  ) {
    const targetVal =
      layer.data && layer.data.length >= 2
        ? layer.data[1]
        : layer.val !== undefined
          ? layer.val
          : 98;
    const startVal =
      layer.data && layer.data.length >= 2 ? layer.data[0] : 0;
    const stepP = swissSnap(0.08, 0.85, localSec);
    // Stepped modular count ("one module at a time")
    const stepped = Math.round(lerp(startVal, targetVal, Math.floor(stepP * 8) / 8));
    const rawTxt = resolveLayerText(layer, scene.slots, "");
    const affix = rawTxt
      .replace(/\|/g, "")
      .replace(new RegExp(`^${targetVal}\\s*`), "")
      .replace(/^([%xXtTsShHmMgGkK])\1+$/, "$1")
      .trim();
    const label = sub ?? (rawTxt.length > 5 ? rawTxt : "MODULE SPEC");
    const beatPulse = Math.exp(-(((localSec * 2) % 1) * 5.0));

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: tk.paper,
          borderTop: `3px solid ${tk.ink}`,
          borderBottom: `1px solid ${tk.rule}`,
          padding: "20px 24px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontFamily: SWISS_MONO_FONT,
            fontSize: 15,
            fontWeight: 700,
            color: tk.muted,
            letterSpacing: "0.06em",
          }}
        >
          <span>{label}</span>
          <span style={{ color: tk.signal, opacity: 0.65 + 0.35 * beatPulse }}>● ON-GRID</span>
        </div>

        <div
          style={{
            fontFamily: SWISS_SANS_FONT,
            fontSize: layer.fontPx ?? 164,
            fontWeight: 800,
            lineHeight: 0.92,
            letterSpacing: "-0.05em",
            color: tk.ink,
            marginLeft: -6,
          }}
        >
          {`${stepped}`}
          <span style={{ fontSize: "0.34em", color: tk.signal, marginLeft: 8 }}>
            {affix.length <= 5 ? affix : ""}
          </span>
        </div>

        <div
          style={{
            height: 8,
            width: "100%",
            backgroundColor: "#E2DFD7",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${(swissSnap(0.1, 0.9, localSec) * 100).toFixed(1)}%`,
              backgroundColor: tk.signal,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${((localSec * 42) % 100).toFixed(1)}%`,
              width: 10,
              backgroundColor: tk.ink,
              opacity: 0.45,
            }}
          />
        </div>
      </div>
    );
  }

  if (
    layer.kind === "chart" ||
    layer.kind === "onda_chart" ||
    layer.kind === "line_chart" ||
    layer.kind === "track_lanes" ||
    layer.kind === "bento_grid"
  ) {
    const rawVals = layer.data && layer.data.length >= 2 ? layer.data : [32, 54, 72, 96];
    const vals = rawVals.map((v) => (v > 0 && v < 2 ? Math.round(v * 100) : v));
    const maxV = Math.max(1, ...vals);
    const maxIdx = vals.indexOf(Math.max(...vals));
    const activeBeatIdx = Math.floor(localSec * 2) % vals.length;
    const labels = lines.length >= vals.length ? lines : vals.map((_, i) => `M.0${i + 1}`);
    const header =
      sub ??
      (lines.length > 1
        ? hasCjk(lines.join(""))
          ? "样本对比序列"
          : "COMPARATIVE SERIES"
        : lines[0] ?? "CONSTRUCTIVIST MASS BARS");

    return (
      <svg viewBox="0 0 920 520" style={{ width: "100%", height: "100%", display: "block" }}>
        <line x1={0} y1={42} x2={920} y2={42} stroke={tk.ink} strokeWidth={2} />
        <text
          x={0}
          y={26}
          fill={tk.ink}
          fontFamily={hasCjk(header) ? SWISS_SANS_FONT : SWISS_MONO_FONT}
          fontSize={22}
          fontWeight={700}
        >
          {header}
        </text>
        <text
          x={920}
          y={26}
          textAnchor="end"
          fill={tk.signal}
          fontFamily={SWISS_MONO_FONT}
          fontSize={16}
          fontWeight={700}
        >
          RULE 05 // ONE EXCEPTION
        </text>

        {vals.map((v, i) => {
          const isException = i === maxIdx;
          const p = swissSnap(0.1 + i * 0.1, 0.55 + i * 0.1, localSec);
          const colW = 860 / vals.length;
          const bx = i * (colW + 14);
          const barH = (v / maxV) * 340 * p;
          // L33: The one signal-colored exception sits slightly off-grid with a coordinate tag!
          const offShift = isException ? -10 * swissSnap(0.55, 0.9, localSec) : 0;

          return (
            <g key={i} transform={`translate(${offShift.toFixed(1)}, 0)`}>
              {/* Light-grey secondary shadow block */}
              <rect
                x={bx}
                y={442 - (v / maxV) * 340}
                width={colW - 6}
                height={(v / maxV) * 340}
                fill="#E2DFD8"
              />
              {/* Crisp flat graphic mass bar (1px overdraw) */}
              <rect
                x={bx}
                y={442 - barH}
                width={colW - 5}
                height={Math.max(0, barH)}
                fill={isException ? tk.signal : tk.ink}
              />
              {localSec > 0.7 && i === activeBeatIdx && (
                <rect
                  x={bx}
                  y={448}
                  width={colW - 5}
                  height={4}
                  fill={tk.signal}
                />
              )}
              <text
                x={bx}
                y={430 - barH}
                fill={isException ? tk.signal : tk.ink}
                fontFamily={SWISS_SANS_FONT}
                fontSize={34}
                fontWeight={800}
              >
                {Math.round(v * p)}
              </text>
              {isException && p > 0.7 && (
                <text
                  x={bx + colW - 10}
                  y={426 - barH}
                  textAnchor="end"
                  fill={tk.signal}
                  fontFamily={SWISS_MONO_FONT}
                  fontSize={13}
                  fontWeight={700}
                >
                  OFF-GRID ▲
                </text>
              )}
              <line
                x1={bx}
                y1={454}
                x2={bx + colW - 6}
                y2={454}
                stroke={tk.ink}
                strokeWidth={1.5}
              />
              <text
                x={bx}
                y={484}
                fill={tk.ink}
                fontFamily={hasCjk(labels[i] ?? "") ? SWISS_SANS_FONT : SWISS_MONO_FONT}
                fontSize={20}
                fontWeight={700}
              >
                {labels[i] ?? `0${i + 1}`}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  if (layer.kind === "skyline") {
    const heights = [180, 290, 220, 380, 150, 330, 420, 250, 310, 195, 360, 275];
    const colW = (1920 - 192 - 11 * 24) / 12;
    return (
      <svg viewBox="0 475 1920 605" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        {heights.map((h, i) => {
          const p = swissSnap(i * 0.03, 0.38 + i * 0.03, localSec);
          const x = 96 + i * (colW + 24);
          const bh = h * p;
          const isSignalTower = i === 6;
          return (
            <g key={i}>
              <rect x={x} y={840 - bh} width={colW + 1} height={bh} fill={isSignalTower ? "#D8D5CD" : tk.ink} />
              {isSignalTower && (
                <circle cx={x + colW / 2} cy={840 - bh - 36} r={22 * p} fill={tk.signal} />
              )}
            </g>
          );
        })}
        <rect x={96} y={840} width={1728} height={10} fill={tk.ink} />
        <rect x={96} y={862} width={1728} height={2} fill={tk.ink} />
      </svg>
    );
  }

  if (layer.kind === "train") {
    return (
      <svg viewBox="0 0 720 130" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <rect x={0} y={24} width={680} height={82} fill={tk.ink} />
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={28 + i * 72} y={42} width={52} height={26} fill={tk.paper} />
        ))}
        {/* Iconic Swiss SBB red railway disc accent */}
        <circle cx={632} cy={65} r={22} fill={tk.signal} />
        <rect x={0} y={110} width={695} height={6} fill={tk.signal} />
      </svg>
    );
  }

  // Fallback Swiss editorial badge / viewfinder / box
  const badgeLabel = lines.join(" · ");
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        border: `2px solid ${tk.ink}`,
        backgroundColor: tk.paper,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 22px",
        boxSizing: "border-box",
        fontFamily: hasCjk(badgeLabel) ? SWISS_SANS_FONT : SWISS_MONO_FONT,
        fontSize: layer.fontPx ?? 24,
        fontWeight: 700,
        color: tk.ink,
      }}
    >
      <span>{badgeLabel}</span>
      <span style={{ width: 12, height: 12, backgroundColor: tk.signal }} />
    </div>
  );
};

/* ============================================================================
 * 2. L36 CYANOTYPE ENGINEERING BLUEPRINT STYLE
 * ========================================================================== */
const BlueprintLayerView: React.FC<StyleLayerRendererProps> = ({
  layer,
  scene,
  frame,
}) => {
  const tk = resolveBlueprintTokens(scene.palette);
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const totalSec = Math.max(1.2, (layer.show[1] - layer.show[0]) / Math.max(1, scene.fps));
  const lines = getLayerLines(scene, layer, "FIG. 01 · ASSEMBLY");
  const sub = getLayerSub(scene, layer);

  // L36 Drafting Order phases: 1. Centre lines -> 2. Outlines -> 3. Hatching -> 4. Dimensions -> 5. Red Stamp
  const pCenter = blueprintStroke(0.0, 0.35, localSec);
  const pOutline = blueprintStroke(0.18, 0.85, localSec);
  const pHatch = blueprintStroke(0.55, 1.15, localSec);
  const pDim = blueprintStroke(0.85, 1.45, localSec);
  const pStamp = outCubic(totalSec * 0.55, totalSec * 0.68, localSec);

  if (
    layer.kind === "poster_title" ||
    layer.kind === "title_card" ||
    layer.kind === "text" ||
    layer.kind === "callout" ||
    layer.kind === "badge" ||
    layer.kind === "pulse_pill"
  ) {
    const fontPx = layer.fontPx ?? (layer.kind === "badge" || layer.kind === "pulse_pill" ? 24 : 84);
    const writeP = blueprintStroke(0.08, 0.72, localSec);

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: "rgba(15, 36, 78, 0.76)",
          border: `2px solid ${tk.line}`,
          outline: `1px solid ${tk.lineDim}`,
          outlineOffset: "-6px",
          padding: "16px 26px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderBottom: `1px solid ${tk.lineDim}`,
            paddingBottom: 6,
            marginBottom: 10,
            fontFamily: BLUEPRINT_LETTER_FONT,
            fontSize: Math.max(13, Math.round(fontPx * 0.2)),
            fontWeight: 700,
            color: tk.line,
            letterSpacing: "0.08em",
          }}
        >
          <span>{sub ?? "NOTE / 01 · DRAFTING SPEC"}</span>
          <span>FIG. 1A</span>
        </div>

        <div style={{ position: "relative", overflow: "hidden" }}>
          <div
            style={{
              clipPath: `inset(0% ${((1 - writeP) * 100).toFixed(1)}% 0% 0%)`,
              fontFamily: BLUEPRINT_LETTER_FONT,
              fontSize: fontPx,
              fontWeight: 700,
              lineHeight: 1.15,
              color: tk.line,
              letterSpacing: "0.01em",
            }}
          >
            {lines.map((ln, i) => (
              <div key={i} style={{ whiteSpace: "nowrap" }}>
                {ln}
              </div>
            ))}
          </div>
          {/* Glowing drafting pen nib riding the text draw-on edge */}
          {writeP > 0.02 && writeP < 0.98 && (
            <div
              style={{
                position: "absolute",
                left: `${(writeP * 96).toFixed(1)}%`,
                top: "48%",
                width: 10,
                height: 10,
                borderRadius: "50%",
                backgroundColor: "#FFFFFF",
                boxShadow: "0 0 16px 5px rgba(232, 241, 250, 0.95)",
              }}
            />
          )}
        </div>
      </div>
    );
  }

  if (
    layer.kind === "viewfinder" ||
    layer.kind === "stopwatch_dial" ||
    layer.kind === "ring" ||
    layer.kind === "metric" ||
    layer.kind === "stat_card"
  ) {
    const valNum =
      layer.data && layer.data.length >= 2
        ? layer.data[1]
        : layer.val !== undefined
          ? layer.val
          : 48;
    const gearStep = Math.floor(frame / 15) * 15 + outCubic(0, 0.25, (frame % 15) / 30) * 15;
    const circ = 2 * Math.PI * 250;

    return (
      <svg viewBox="-380 -380 760 760" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <defs>
          <pattern
            id={`bp-hatch-${layer.id}`}
            width={12}
            height={12}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1={0} y1={0} x2={0} y2={12} stroke={tk.lineDim} strokeWidth={1.1} />
          </pattern>
        </defs>

        {/* Phase 1: Long-short centre crosshairs */}
        <line
          x1={-350 * pCenter}
          y1={0}
          x2={350 * pCenter}
          y2={0}
          stroke={tk.lineDim}
          strokeWidth={1.3}
          strokeDasharray="26 7 6 7"
        />
        <line
          x1={0}
          y1={-350 * pCenter}
          x2={0}
          y2={350 * pCenter}
          stroke={tk.lineDim}
          strokeWidth={1.3}
          strokeDasharray="26 7 6 7"
        />

        {/* Phase 3: 45-degree section hatching annulus */}
        {pHatch > 0.02 && (
          <circle
            cx={0}
            cy={0}
            r={215}
            fill={`url(#bp-hatch-${layer.id})`}
            fillOpacity={pHatch * 0.55}
            stroke={tk.lineDim}
            strokeWidth={1.2}
          />
        )}

        {/* Phase 2: Precision Escapement Gear Outer Outline (stroke draw-on + step rotation) */}
        <g transform={`rotate(${gearStep.toFixed(2)})`}>
          <circle
            cx={0}
            cy={0}
            r={250}
            fill={tk.blueDeep}
            fillOpacity={0.55}
            stroke={tk.line}
            strokeWidth={3.0}
            strokeDasharray={`${(circ * pOutline).toFixed(1)} ${circ.toFixed(1)}`}
          />
          {Array.from({ length: 24 }, (_, i) => (
            <rect
              key={i}
              x={-8}
              y={-272}
              width={16}
              height={22 * pOutline}
              fill="none"
              stroke={tk.line}
              strokeWidth={2.0}
              transform={`rotate(${i * 15})`}
            />
          ))}
        </g>

        {/* Inner technical readout core */}
        <circle cx={0} cy={0} r={148} fill={tk.blueDeep} stroke={tk.line} strokeWidth={2.2} />
        <text
          x={0}
          y={28}
          textAnchor="middle"
          fill={tk.line}
          fontFamily={BLUEPRINT_LETTER_FONT}
          fontSize={106}
          fontWeight={700}
        >
          {valNum}
        </text>
        <text
          x={0}
          y={76}
          textAnchor="middle"
          fill={tk.lineDim}
          fontFamily={BLUEPRINT_LETTER_FONT}
          fontSize={18}
          fontWeight={700}
        >
          {sub ?? lines[0]}
        </text>

        {/* Phase 4: Dimension arrows & numbered part balloons (1) (2) */}
        {pDim > 0.05 && (
          <g opacity={pDim}>
            <line x1={-250} y1={318} x2={250} y2={318} stroke={tk.line} strokeWidth={1.4} />
            <line x1={-250} y1={296} x2={-250} y2={332} stroke={tk.line} strokeWidth={1.4} />
            <line x1={250} y1={296} x2={250} y2={332} stroke={tk.line} strokeWidth={1.4} />
            <rect x={-78} y={303} width={156} height={28} fill={tk.blueDeep} />
            <text
              x={0}
              y={323}
              textAnchor="middle"
              fill={tk.line}
              fontFamily={BLUEPRINT_LETTER_FONT}
              fontSize={16}
              fontWeight={700}
            >
              Ø 500.0 MM
            </text>

            {/* Part Balloon (1) */}
            <polyline
              points="182,-182 256,-256 306,-256"
              fill="none"
              stroke={tk.line}
              strokeWidth={1.5}
            />
            <circle cx={328} cy={-256} r={22} fill={tk.blueDeep} stroke={tk.line} strokeWidth={2} />
            <text
              x={328}
              y={-250}
              textAnchor="middle"
              fill={tk.line}
              fontFamily={BLUEPRINT_LETTER_FONT}
              fontSize={17}
              fontWeight={700}
            >
              1
            </text>
          </g>
        )}

        {/* Phase 5: The ONE non-blue colour — Crimson APPROVED Rubber Stamp (placed in clean margin) */}
        {pStamp > 0.02 && (
          <g
            transform={`translate(215, 248) rotate(-8) scale(${(1.55 - 0.55 * pStamp).toFixed(3)})`}
            opacity={lim(pStamp * 1.25)}
          >
            <rect
              x={-118}
              y={-36}
              width={236}
              height={72}
              rx={4}
              fill="rgba(217, 56, 41, 0.14)"
              stroke={tk.stamp}
              strokeWidth={4}
            />
            <rect
              x={-110}
              y={-28}
              width={220}
              height={56}
              rx={2}
              fill="none"
              stroke={tk.stamp}
              strokeWidth={1.5}
            />
            <text
              x={0}
              y={9}
              textAnchor="middle"
              fill={tk.stamp}
              fontFamily={BLUEPRINT_LETTER_FONT}
              fontSize={26}
              fontWeight={800}
              letterSpacing="0.12em"
            >
              APPROVED
            </text>
          </g>
        )}
      </svg>
    );
  }

  if (layer.kind === "skyline") {
    const towers = [190, 300, 225, 390, 260, 340, 210, 365, 280, 230];
    return (
      <svg viewBox="0 475 1920 605" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <defs>
          <pattern
            id="bp-sky-hatch"
            width={10}
            height={10}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1={0} y1={0} x2={0} y2={10} stroke={tk.lineFaint} strokeWidth={1} />
          </pattern>
        </defs>
        {towers.map((h, i) => {
          const x = 110 + i * 172;
          const drawH = h * pOutline;
          return (
            <g key={i}>
              <line
                x1={x + 68}
                y1={830 + 30}
                x2={x + 68}
                y2={830 - h - 55}
                stroke={tk.lineFaint}
                strokeWidth={1.1}
                strokeDasharray="22 6 5 6"
              />
              <rect
                x={x}
                y={830 - drawH}
                width={136}
                height={drawH}
                fill={pHatch > 0.1 ? "url(#bp-sky-hatch)" : "none"}
                stroke={tk.line}
                strokeWidth={2.2}
              />
            </g>
          );
        })}
        {/* Orthographic Viaduct Truss Deck */}
        <line x1={40} y1={830} x2={1880 * pOutline} y2={830} stroke={tk.line} strokeWidth={3} />
        <line x1={40} y1={866} x2={1880 * pOutline} y2={866} stroke={tk.line} strokeWidth={2} />
        {Array.from({ length: 10 }, (_, i) => {
          const ax = 136 + i * 180;
          return (
            <path
              key={i}
              d={`M ${ax - 65} 1020 L ${ax - 65} 935 A 65 65 0 0 1 ${ax + 65} 935 L ${ax + 65} 1020`}
              fill="none"
              stroke={tk.line}
              strokeWidth={2}
              strokeOpacity={pOutline}
            />
          );
        })}
      </svg>
    );
  }

  if (layer.kind === "train") {
    return (
      <svg viewBox="-360 -80 720 165" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <path
          d="M -335 50 L -335 -48 L 195 -48 C 242 -48 286 -12 332 42 L 332 50 Z"
          fill={tk.blueDeep}
          stroke={tk.line}
          strokeWidth={2.8}
        />
        {Array.from({ length: 8 }, (_, i) => (
          <rect
            key={i}
            x={-305 + i * 58}
            y={-28}
            width={42}
            height={30}
            fill="none"
            stroke={tk.line}
            strokeWidth={1.6}
          />
        ))}
        {[-210, 0, 210].map((bx) => (
          <g key={bx}>
            <circle cx={bx - 26} cy={58} r={13} fill={tk.blueDeep} stroke={tk.line} strokeWidth={2} />
            <circle cx={bx + 26} cy={58} r={13} fill={tk.blueDeep} stroke={tk.line} strokeWidth={2} />
          </g>
        ))}
        <line x1={-335} y1={-68} x2={332} y2={-68} stroke={tk.lineDim} strokeWidth={1.2} />
        <text
          x={0}
          y={-73}
          textAnchor="middle"
          fill={tk.line}
          fontFamily={BLUEPRINT_LETTER_FONT}
          fontSize={13}
          fontWeight={700}
        >
          L = 680.0 · AERO CARRIAGE
        </text>
      </svg>
    );
  }

  // Blueprint schematic bar chart / table
  const vals = layer.data && layer.data.length >= 2 ? layer.data : [40, 65, 82, 98];
  const maxV = Math.max(1, ...vals);
  return (
    <svg viewBox="0 0 900 500" style={{ width: "100%", height: "100%", overflow: "visible" }}>
      <defs>
        <pattern
          id={`bp-bar-h-${layer.id}`}
          width={10}
          height={10}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1={0} y1={0} x2={0} y2={10} stroke={tk.line} strokeWidth={1.2} strokeOpacity={0.5} />
        </pattern>
      </defs>
      <rect x={0} y={0} width={900} height={500} fill="rgba(14,32,70,0.55)" stroke={tk.line} strokeWidth={2} />
      <text x={24} y={38} fill={tk.line} fontFamily={BLUEPRINT_LETTER_FONT} fontSize={20} fontWeight={700}>
        {`FIG. 02 // ${sub ?? (lines.length > 1 ? "SPECIFICATION SERIES" : lines[0])}`}
      </text>
      <line x1={24} y1={430} x2={876} y2={430} stroke={tk.line} strokeWidth={2} />
      {vals.map((v, i) => {
        const bw = 140;
        const gap = (820 - vals.length * bw) / Math.max(1, vals.length);
        const bx = 48 + i * (bw + gap);
        const bh = (v / maxV) * 310 * pOutline;
        return (
          <g key={i}>
            <rect
              x={bx}
              y={430 - bh}
              width={bw}
              height={bh}
              fill={pHatch > 0.1 ? `url(#bp-bar-h-${layer.id})` : "none"}
              stroke={tk.line}
              strokeWidth={2.4}
            />
            <text
              x={bx + bw / 2}
              y={416 - bh}
              textAnchor="middle"
              fill={tk.line}
              fontFamily={BLUEPRINT_LETTER_FONT}
              fontSize={24}
              fontWeight={700}
            >
              {`${v.toFixed(0)}`}
            </text>
            <text
              x={bx + bw / 2}
              y={464}
              textAnchor="middle"
              fill={tk.lineDim}
              fontFamily={BLUEPRINT_LETTER_FONT}
              fontSize={16}
            >
              {lines[i] ?? `SEC.0${i + 1}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/* ============================================================================
 * 3. L42 + V10 DARK TECH KEYNOTE & LIQUID-GLASS STYLE
 * ========================================================================== */
const KeynoteLayerView: React.FC<StyleLayerRendererProps> = ({
  layer,
  scene,
  frame,
  cxNorm,
}) => {
  const tk = resolveKeynoteTokens(scene.palette);
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const lines = getLayerLines(scene, layer, "MotionFlow");
  const sub = getLayerSub(scene, layer);
  const enterP = keynoteSnap(0, 0.55, localSec);
  const glintPos = -40 + keynoteSnap(0.05, 1.15, localSec) * 180;

  if (
    layer.kind === "poster_title" ||
    layer.kind === "title_card" ||
    layer.kind === "text" ||
    layer.kind === "blur_text" ||
    layer.kind === "shimmer_text"
  ) {
    const fontPx = layer.fontPx ?? 108;
    const align = cxNorm < 0.44 ? "flex-start" : cxNorm > 0.56 ? "flex-end" : "center";
    const textAlign = cxNorm < 0.44 ? "left" : cxNorm > 0.56 ? "right" : "center";

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: align,
          textAlign,
          transform: `translateY(${((1 - enterP) * 14).toFixed(1)}px)`,
          opacity: lim(localSec * 5),
        }}
      >
        {sub && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "7px 16px",
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.055)",
              border: `1px solid ${tk.border}`,
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.22)",
              marginBottom: 18,
              fontFamily: KEYNOTE_UI_FONT,
              fontSize: Math.max(15, Math.round(fontPx * 0.18)),
              fontWeight: 600,
              color: tk.dim,
              letterSpacing: "0.06em",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                backgroundColor: tk.accent,
                boxShadow: `0 0 12px ${tk.accent}`,
              }}
            />
            <span>{sub}</span>
          </div>
        )}

        {lines.map((ln, idx) => (
          <div
            key={idx}
            style={{
              fontFamily: hasCjk(ln) ? KEYNOTE_UI_FONT : KEYNOTE_DISPLAY_FONT,
              fontSize: fontPx,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.035em",
              backgroundImage: `linear-gradient(105deg, ${tk.text} ${glintPos - 25}%, #FFFFFF ${glintPos}%, #B8C4D9 ${glintPos + 35}%)`,
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              whiteSpace: "nowrap",
            }}
          >
            {ln}
          </div>
        ))}
      </div>
    );
  }

  if (
    layer.kind === "stat_card" ||
    layer.kind === "metric" ||
    layer.kind === "stopwatch_dial" ||
    layer.kind === "ring" ||
    layer.kind === "viewfinder"
  ) {
    const rawNum =
      layer.data && layer.data.length >= 2
        ? layer.data[1]
        : layer.val !== undefined
          ? layer.val
          : 99.4;
    const affix = resolveLayerText(layer, scene.slots, "%").replace("|", "");
    const numTarget = `${Number.isInteger(rawNum) ? rawNum : rawNum.toFixed(1)}${affix.length <= 4 ? affix : ""}`;
    const scrambled = scrambleNumberText(
      numTarget,
      keynoteSnap(0.06, 0.78, localSec),
      frame
    );
    const label = sub ?? (affix.length > 4 ? affix : "KEYNOTE TELEMETRY");

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: 28,
          backgroundColor: tk.surf1,
          backdropFilter: "blur(28px)",
          WebkitBackdropFilter: "blur(28px)",
          border: `1px solid ${tk.border}`,
          boxShadow: `inset 0 1px 0 ${tk.specular}, 0 24px 60px rgba(0, 0, 0, 0.52), 0 0 42px ${tk.accent}14`,
          padding: "26px 32px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Light-reveal diagonal specular sweep across glass card */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(112deg, transparent ${glintPos - 22}%, rgba(255,255,255,0.11) ${glintPos}%, transparent ${glintPos + 22}%)`,
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            fontFamily: KEYNOTE_UI_FONT,
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: "0.08em",
            color: tk.dim,
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontFamily: KEYNOTE_DISPLAY_FONT,
            fontSize: layer.fontPx ?? 138,
            fontWeight: 700,
            letterSpacing: "-0.045em",
            lineHeight: 0.95,
            color: tk.accent,
            textShadow: `0 0 34px ${tk.accent}44`,
          }}
        >
          {scrambled}
        </div>
        <div
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: "rgba(255,255,255,0.08)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${(enterP * 100).toFixed(1)}%`,
              backgroundColor: tk.accent,
              boxShadow: `0 0 12px ${tk.accent}`,
            }}
          />
        </div>
      </div>
    );
  }

  // Keynote Glass Panel Chart / Track Lanes / Viewfinder
  const vals = layer.data && layer.data.length >= 2 ? layer.data : [28, 49, 71, 96];
  const maxV = Math.max(1, ...vals);
  const heroIdx = vals.indexOf(Math.max(...vals));

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        borderRadius: 28,
        backgroundColor: tk.surf1,
        backdropFilter: "blur(28px)",
        WebkitBackdropFilter: "blur(28px)",
        border: `1px solid ${tk.border}`,
        boxShadow: `inset 0 1px 0 ${tk.specular}, 0 28px 64px rgba(0, 0, 0, 0.56)`,
        padding: "28px 34px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span
          style={{
            fontFamily: KEYNOTE_UI_FONT,
            fontSize: 22,
            fontWeight: 700,
            color: tk.text,
          }}
        >
          {sub ??
            (lines.length > 1
              ? hasCjk(lines.join(""))
                ? "性能实测对比"
                : "BENCHMARK TELEMETRY"
              : lines[0])}
        </span>
        <span
          style={{
            padding: "4px 12px",
            borderRadius: 999,
            backgroundColor: `${tk.accent}1F`,
            border: `1px solid ${tk.accent}66`,
            color: tk.accent,
            fontFamily: SWISS_MONO_FONT,
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          LIVE SNAP
        </span>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: 18,
          height: "72%",
          paddingTop: 16,
        }}
      >
        {vals.map((v, i) => {
          const isHero = i === heroIdx;
          const p = keynoteSnap(0.1 + i * 0.08, 0.65 + i * 0.08, localSec);
          return (
            <div
              key={i}
              style={{
                flex: 1,
                height: "100%",
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                gap: 8,
              }}
            >
              <div
                style={{
                  fontFamily: SWISS_MONO_FONT,
                  fontSize: 16,
                  fontWeight: 700,
                  color: isHero ? tk.accent : tk.dim,
                }}
              >
                {scrambleNumberText(`${Math.round(v)}`, p, frame + i)}
              </div>
              <div
                style={{
                  width: "100%",
                  height: `${Math.max(6, (v / maxV) * 82 * p).toFixed(1)}%`,
                  borderRadius: "10px 10px 4px 4px",
                  backgroundColor: isHero ? tk.accent : "rgba(255,255,255,0.11)",
                  boxShadow: isHero ? `0 0 28px ${tk.accent}55` : "inset 0 1px 0 rgba(255,255,255,0.16)",
                }}
              />
              <div
                style={{
                  fontFamily: KEYNOTE_UI_FONT,
                  fontSize: 14,
                  fontWeight: 600,
                  color: isHero ? tk.text : tk.dim,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {lines[i] ?? `0${i + 1}`}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. L28 + L40 RISOGRAPH OVERPRINT & DATA STORYTELLING STYLE
 * ========================================================================== */
const RisoLayerView: React.FC<StyleLayerRendererProps> = ({
  layer,
  scene,
  frame,
  cxNorm,
}) => {
  const tk = resolveRisoTokens(scene.palette);
  const { dx, dy } = risoPlateOffset(frame, scene.fps);
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const lines = getLayerLines(scene, layer, "RISOGRAPH DATA EDITION");
  const sub = getLayerSub(scene, layer);

  if (
    layer.kind === "poster_title" ||
    layer.kind === "title_card" ||
    layer.kind === "text" ||
    layer.kind === "callout" ||
    layer.kind === "badge"
  ) {
    const fontPx = layer.fontPx ?? (layer.kind === "badge" ? 28 : 108);
    const wipe = outCubic(0, 0.45, localSec);
    const align = cxNorm < 0.44 ? "flex-start" : cxNorm > 0.56 ? "flex-end" : "center";

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: align,
          clipPath: `inset(0% ${((1 - wipe) * 100).toFixed(1)}% 0% 0%)`,
        }}
      >
        {sub && (
          /* L28 Paper-white knockout strip catching coloured plate misregistration fringe */
          <div style={{ position: "relative", marginBottom: 16 }}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`,
                backgroundColor: tk.plateB,
                borderRadius: 4,
              }}
            />
            <div
              style={{
                position: "relative",
                backgroundColor: tk.paper,
                border: `2px solid ${tk.plateA}`,
                padding: "6px 16px",
                borderRadius: 4,
                fontFamily: hasCjk(sub) ? RISO_SERIF_FONT : SWISS_MONO_FONT,
                fontSize: Math.max(18, Math.round(fontPx * 0.22)),
                fontWeight: 700,
                color: tk.plateA,
              }}
            >
              {sub}
            </div>
          </div>
        )}

        {/* Riso Double-Hit Overprinted Headline */}
        {lines.map((ln, idx) => (
          <div key={idx} style={{ position: "relative", lineHeight: 1.1 }}>
            <div
              style={{
                position: "absolute",
                left: dx,
                top: dy,
                fontFamily: RISO_DISPLAY_FONT,
                fontSize: fontPx,
                fontWeight: 900,
                letterSpacing: "-0.03em",
                color: tk.plateB,
                opacity: 0.72,
                whiteSpace: "nowrap",
                pointerEvents: "none",
              }}
            >
              {ln}
            </div>
            <div
              style={{
                position: "relative",
                fontFamily: RISO_DISPLAY_FONT,
                fontSize: fontPx,
                fontWeight: 900,
                letterSpacing: "-0.03em",
                color: tk.plateA,
                mixBlendMode: "multiply",
                whiteSpace: "nowrap",
              }}
            >
              {ln}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (layer.kind === "skyline") {
    return (
      <svg viewBox="0 475 1920 605" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <defs>
          <pattern
            id="riso-sky-dots"
            width={8}
            height={8}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(22)"
          >
            <circle cx={4} cy={4} r={2.2} fill={tk.plateC} fillOpacity={0.62} />
          </pattern>
        </defs>

        {/* Plate B Coral Giant Sun Disc */}
        <circle cx={1420 + dx} cy={520 + dy} r={215} fill={tk.plateB} fillOpacity={0.86} />
        {/* Plate C Halftone Sunflower Rolling Hills (multiplies over coral sun!) */}
        <path
          d="M -40 840 Q 380 650 860 790 T 1960 735 L 1960 920 L -40 920 Z"
          fill="url(#riso-sky-dots)"
        />
        <path
          d="M -40 850 Q 420 680 900 800 T 1960 755 L 1960 920 L -40 920 Z"
          fill={tk.plateC}
          fillOpacity={0.55}
          style={{ mixBlendMode: "multiply" }}
        />

        {/* Plate A Teal Flat Colour-Field Silhouette City (no black outlines!) */}
        {[120, 270, 410, 580, 760, 950, 1140, 1320, 1510, 1690].map((x, i) => {
          const h = 150 + ((i * 83) % 230);
          return (
            <g key={i}>
              <rect
                x={x + dx}
                y={845 - h + dy}
                width={126}
                height={h}
                fill={i % 3 === 0 ? tk.plateB : tk.plateC}
                fillOpacity={0.45}
              />
              <rect
                x={x}
                y={845 - h}
                width={126}
                height={h}
                fill={tk.plateA}
                fillOpacity={0.88}
                style={{ mixBlendMode: "multiply" }}
              />
            </g>
          );
        })}
        <rect x={-20} y={845} width={1960} height={240} fill={tk.plateA} />
        <rect
          x={-20 + dx}
          y={855 + dy}
          width={1960}
          height={16}
          fill={tk.plateB}
          style={{ mixBlendMode: "multiply" }}
        />
      </svg>
    );
  }

  if (layer.kind === "train") {
    return (
      <svg viewBox="-360 -80 720 165" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        {/* L28 Paper-white 6px knockout halo around moving subject */}
        <path
          d="M -342 58 L -342 -54 L 202 -54 C 254 -54 300 -14 344 48 L 344 58 Z"
          fill={tk.paper}
        />
        {/* Misregistered Plate B Coral shadow plate */}
        <path
          d={`M ${-334 + dx * 1.4} ${50 + dy * 1.4} L ${-334 + dx * 1.4} ${-46 + dy * 1.4} L ${196 + dx * 1.4} ${-46 + dy * 1.4} C 246 -46 292 -8 334 50 Z`}
          fill={tk.plateB}
          fillOpacity={0.85}
        />
        {/* Plate A Teal main stencil plate multiplying over Plate B */}
        <path
          d="M -334 50 L -334 -46 L 196 -46 C 246 -46 292 -8 334 50 Z"
          fill={tk.plateA}
          fillOpacity={0.88}
          style={{ mixBlendMode: "multiply" }}
        />
        {/* Paper-white knocked-out passenger windows */}
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={-302 + i * 58} y={-24} width={40} height={28} rx={4} fill={tk.paper} />
        ))}
      </svg>
    );
  }

  if (
    layer.kind === "metric" ||
    layer.kind === "stat_card" ||
    layer.kind === "ring" ||
    layer.kind === "stopwatch_dial" ||
    layer.kind === "viewfinder"
  ) {
    const targetVal =
      layer.data && layer.data.length >= 2
        ? layer.data[1]
        : layer.val !== undefined
          ? layer.val
          : 94;
    const growP = outCubic(0, 0.85, localSec);
    const curVal = Math.round(targetVal * growP);
    const pct = Math.min(100, Math.max(12, targetVal));
    const circ = 2 * Math.PI * 126;
    const unitStr =
      layer.kind === "ring" || layer.kind === "viewfinder" ? "" : lines[0] ?? "%";
    const captionStr = sub ?? lines[0] ?? "RISO FIELD METRIC";

    return (
      <svg viewBox="0 0 620 520" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <defs>
          <pattern
            id={`riso-kpi-ht-${layer.id}`}
            width={8}
            height={8}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(24)"
          >
            <circle cx={4} cy={4} r={2.2} fill={tk.plateC} fillOpacity={0.55} />
          </pattern>
        </defs>
        {/* Misregistered Plate B shadow card */}
        <rect
          x={26 + dx * 1.4}
          y={26 + dy * 1.4}
          width={568}
          height={468}
          rx={18}
          fill="none"
          stroke={tk.plateB}
          strokeWidth={3}
          strokeDasharray="10 6"
          opacity={0.75}
        />
        {/* Main paper-tinted stencil card */}
        <rect
          x={26}
          y={26}
          width={568}
          height={468}
          rx={18}
          fill={tk.paper}
          fillOpacity={0.92}
          stroke={tk.ink}
          strokeWidth={2.5}
        />
        {/* Halftone corner accent */}
        <circle cx={310} cy={224} r={146} fill={`url(#riso-kpi-ht-${layer.id})`} />
        {/* Track ring + misregistered Riso overprint arc */}
        <circle cx={310} cy={224} r={126} fill="none" stroke={tk.ink} strokeOpacity={0.14} strokeWidth={18} />
        <circle
          cx={310 + dx}
          cy={224 + dy}
          r={126}
          fill="none"
          stroke={tk.plateB}
          strokeWidth={18}
          strokeDasharray={`${(circ * (pct / 100) * growP).toFixed(1)} ${circ.toFixed(1)}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${310 + dx} ${224 + dy})`}
          opacity={0.75}
        />
        <circle
          cx={310}
          cy={224}
          r={126}
          fill="none"
          stroke={tk.plateA}
          strokeWidth={18}
          strokeDasharray={`${(circ * (pct / 100) * growP).toFixed(1)} ${circ.toFixed(1)}`}
          strokeLinecap="round"
          transform="rotate(-90 310 224)"
          style={{ mixBlendMode: "multiply" }}
        />
        {/* Double-hit overprinted numeral */}
        <text
          x={310 + dx}
          y={246 + dy}
          textAnchor="middle"
          fontFamily={RISO_DISPLAY_FONT}
          fontSize={88}
          fontWeight={900}
          fill={tk.plateB}
          opacity={0.72}
        >
          {`${curVal}${unitStr.length <= 4 ? unitStr : ""}`}
        </text>
        <text
          x={310}
          y={246}
          textAnchor="middle"
          fontFamily={RISO_DISPLAY_FONT}
          fontSize={88}
          fontWeight={900}
          fill={tk.ink}
        >
          {`${curVal}${unitStr.length <= 4 ? unitStr : ""}`}
        </text>
        {/* Editorial serif caption */}
        <line x1={74} y1={408} x2={546} y2={408} stroke={tk.ink} strokeWidth={1.5} />
        <text
          x={310}
          y={452}
          textAnchor="middle"
          fontFamily={RISO_SERIF_FONT}
          fontSize={26}
          fontWeight={700}
          fill={tk.ink}
        >
          {captionStr}
        </text>
      </svg>
    );
  }

  // L40 Data Storytelling Chart / Metric with Red-Blue Editorial Pencil & Un-closed Hand Ring!
  const rawVals =
    layer.data && layer.data.length >= 2
      ? layer.data
      : layer.val !== undefined
        ? [layer.val * 0.45, layer.val * 0.68, layer.val * 0.82, layer.val]
        : [24, 42, 68, 94];
  const vals = rawVals.map((v) => (v > 0 && v < 2 ? Math.round(v * 100) : v));
  const maxV = Math.max(1, ...vals);
  const peakIdx = vals.indexOf(Math.max(...vals));
  const title =
    sub ??
    (lines.length > 1
      ? hasCjk(lines.join(""))
        ? "实证数据对比"
        : "EDITORIAL DATA SERIES"
      : lines[0]);

  // Track newest drawn mark with the physical Red-Blue editorial pencil + subtle post-draw circling
  const baseActive = lim(localSec / 1.35) * (vals.length - 1);
  const activeFloat =
    localSec > 1.35
      ? Math.max(0, Math.min(vals.length - 0.85, baseActive + Math.sin(localSec * 4.2) * 0.06))
      : baseActive;
  const pencilIdx = Math.min(vals.length - 1, Math.floor(baseActive));
  const colSpan = 740 / vals.length;
  const tipX = 110 + activeFloat * colSpan + colSpan * 0.36;
  const tipY =
    410 -
    (vals[pencilIdx] / maxV) * 265 +
    (localSec > 1.35 ? Math.cos(localSec * 4.2) * 5.0 : 0);

  return (
    <svg viewBox="0 0 940 520" style={{ width: "100%", height: "100%", overflow: "visible" }}>
      <defs>
        <pattern
          id={`riso-ht-${layer.id}`}
          width={7}
          height={7}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <circle cx={3.5} cy={3.5} r={2.1} fill={tk.plateA} fillOpacity={0.78} />
        </pattern>
      </defs>

      {/* Editorial figure caption header (Newsreader / Songti serif) */}
      <line x1={48} y1={56} x2={892} y2={56} stroke={tk.ink} strokeWidth={1.5} />
      <text
        x={48}
        y={38}
        fill={tk.ink}
        fontFamily={RISO_SERIF_FONT}
        fontSize={28}
        fontWeight={700}
      >
        {title}
      </text>
      <text
        x={892}
        y={38}
        textAnchor="end"
        fill={tk.plateB}
        fontFamily={SWISS_MONO_FONT}
        fontSize={15}
        fontWeight={700}
      >
        FIG. DATA SONIFICATION
      </text>

      {/* Warm paper zero axis */}
      <line x1={64} y1={420} x2={892} y2={420} stroke={tk.ink} strokeWidth={2} />

      {vals.map((v, i) => {
        const markP = outCubic(i * 0.18, 0.48 + i * 0.18, localSec);
        const bx = 92 + i * colSpan;
        const bw = Math.min(112, colSpan * 0.66);
        const bh = (v / maxV) * 270 * markP;
        const isPeak = i === peakIdx;

        return (
          <g key={i}>
            {/* Misregistered Plate B underprint */}
            <rect
              x={bx + dx}
              y={420 - bh + dy}
              width={bw}
              height={bh}
              fill={isPeak ? tk.plateB : tk.plateC}
              fillOpacity={0.78}
            />
            {/* Halftone / Solid Plate A overprint */}
            <rect
              x={bx}
              y={420 - bh}
              width={bw}
              height={bh}
              fill={isPeak ? tk.plateB : `url(#riso-ht-${layer.id})`}
              style={{ mixBlendMode: "multiply" }}
            />
            {/* Thin ink ring data dot at top of mark */}
            <circle
              cx={bx + bw / 2}
              cy={420 - bh}
              r={6 * markP}
              fill={tk.paper}
              stroke={tk.ink}
              strokeWidth={2.2}
            />
            <text
              x={bx + bw / 2}
              y={396 - bh}
              textAnchor="middle"
              fill={isPeak ? tk.plateB : tk.ink}
              fontFamily={SWISS_MONO_FONT}
              fontSize={24}
              fontWeight={700}
            >
              {Math.round(v * markP)}
            </text>
            <text
              x={bx + bw / 2}
              y={456}
              textAnchor="middle"
              fill={tk.ink}
              fontFamily={RISO_SERIF_FONT}
              fontSize={20}
              fontWeight={700}
            >
              {lines[i] ?? `0${i + 1}`}
            </text>

            {/* L40 Signature: Un-closed hand-drawn red pencil ring + curved leader on peak */}
            {isPeak && markP > 0.72 && (
              <g opacity={outCubic(0.72, 1.0, markP)}>
                <path
                  d={`M ${bx + bw / 2 - 36} ${388 - bh} C ${bx + bw / 2 - 42} ${352 - bh}, ${bx + bw / 2 + 44} ${350 - bh}, ${bx + bw / 2 + 38} ${392 - bh} C ${bx + bw / 2 + 32} ${416 - bh}, ${bx + bw / 2 - 22} ${416 - bh}, ${bx + bw / 2 - 30} ${398 - bh}`}
                  fill="none"
                  stroke={tk.plateB}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
              </g>
            )}
          </g>
        );
      })}

      {/* L40 Physical Hexagonal Red-Blue Editorial Pencil performing the marks from the right */}
      {localSec < 2.6 && (
        <g
          transform={`translate(${(tipX + 34).toFixed(1)}, ${(tipY + 4 + Math.abs(Math.sin(localSec * 8)) * 8).toFixed(1)}) rotate(118)`}
        >
          {/* Wood cone + red lead tip */}
          <polygon points="0,0 -11,-28 11,-28" fill="#E6C39C" stroke={tk.ink} strokeWidth={1.2} />
          <polygon points="0,0 -4,-10 4,-10" fill={tk.plateB} />
          {/* Red half & Blue half hexagonal barrel */}
          <rect x={-11} y={-106} width={11} height={78} fill={tk.plateB} />
          <rect x={0} y={-106} width={11} height={78} fill={tk.plateA} />
          <rect
            x={-11}
            y={-106}
            width={22}
            height={78}
            fill="none"
            stroke={tk.ink}
            strokeWidth={1.4}
          />
        </g>
      )}
    </svg>
  );
};

/* ============================================================================
 * 5. L19 CHINESE XIEYI INK WASH (中国水墨写意 · 墨分五色 + 朱砂白文印)
 * ========================================================================== */
const VermilionSealSvg: React.FC<{
  x: number;
  y: number;
  size?: number;
  char?: string;
  color: string;
  progress?: number;
}> = ({ x, y, size = 54, char = "流", color, progress = 1 }) => {
  if (progress <= 0.01) return null;
  const s = size * (1.25 - 0.25 * lim(progress));
  return (
    <g
      transform={`translate(${x}, ${y})`}
      opacity={lim(progress * 1.2)}
    >
      <rect
        x={-s / 2}
        y={-s / 2}
        width={s}
        height={s}
        rx={3}
        fill={color}
      />
      {/* Knocked-out paper speckles for authentic carved stone seal paste */}
      <circle cx={-s * 0.32} cy={-s * 0.28} r={1.8} fill="#F2ECDE" />
      <circle cx={s * 0.29} cy={s * 0.34} r={1.5} fill="#F2ECDE" />
      <circle cx={s * 0.35} cy={-s * 0.18} r={1.3} fill="#F2ECDE" />
      <text
        x={0}
        y={s * 0.27}
        textAnchor="middle"
        fill="#F2ECDE"
        fontFamily={INK_SERIF_FONT}
        fontSize={s * 0.68}
        fontWeight={700}
      >
        {char}
      </text>
    </g>
  );
};

const InkLayerView: React.FC<StyleLayerRendererProps> = ({
  layer,
  scene,
  frame,
  cxNorm,
}) => {
  const tk = resolveInkTokens(scene.palette);
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const lines = getLayerLines(scene, layer, "INK WASH HORIZON");
  const sub = getLayerSub(scene, layer);

  if (
    layer.kind === "poster_title" ||
    layer.kind === "title_card" ||
    layer.kind === "text" ||
    layer.kind === "callout" ||
    layer.kind === "badge"
  ) {
    const fontPx = layer.fontPx ?? 108;
    const align = cxNorm < 0.44 ? "flex-start" : cxNorm > 0.56 ? "flex-end" : "center";
    const sealP = outCubic(0.45, 0.85, localSec);

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: align,
        }}
      >
        {sub && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 14,
              opacity: inkStrokeEase(0.02, 0.5, localSec),
            }}
          >
            {/* L19: Small vermilion square marks the start of each inscription colophon */}
            <span
              style={{
                width: 11,
                height: 11,
                backgroundColor: tk.seal,
                display: "inline-block",
              }}
            />
            <span
              style={{
                fontFamily: INK_SERIF_FONT,
                fontSize: Math.max(20, Math.round(fontPx * 0.24)),
                fontWeight: 600,
                letterSpacing: "0.14em",
                color: tk.zhong,
              }}
            >
              {sub}
            </span>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div>
            {lines.map((ln, idx) => {
              const p = inkStrokeEase(0.08 + idx * 0.18, 0.68 + idx * 0.18, localSec);
              return (
                <div
                  key={idx}
                  style={{
                    fontFamily: INK_CALLIGRAPHY_FONT,
                    fontSize: fontPx,
                    fontWeight: 700,
                    lineHeight: 1.16,
                    letterSpacing: hasCjk(ln) ? "0.06em" : "-0.01em",
                    color: tk.jiao,
                    opacity: p,
                    filter: p < 0.85 ? `blur(${((1 - p) * 3.5).toFixed(2)}px)` : undefined,
                    whiteSpace: "nowrap",
                  }}
                >
                  {ln}
                </div>
              );
            })}
          </div>

          {/* White-carved Vermilion Seal (白文朱砂印) */}
          <svg width={64} height={64} viewBox="-34 -34 68 68" style={{ flexShrink: 0 }}>
            <VermilionSealSvg
              x={0}
              y={0}
              size={52}
              char="印"
              color={tk.seal}
              progress={sealP}
            />
          </svg>
        </div>
      </div>
    );
  }

  if (layer.kind === "skyline") {
    const t = frame / Math.max(1, scene.fps);
    const washIn = inkStrokeEase(0, 0.65, localSec);

    return (
      <svg viewBox="0 475 1920 605" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <defs>
          <linearGradient id="ink-mtn-dan" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(28, 26, 23, 0.36)" />
            <stop offset="78%" stopColor="rgba(32, 30, 27, 0.08)" />
            <stop offset="100%" stopColor="rgba(242, 236, 222, 0)" />
          </linearGradient>
          <linearGradient id="ink-mtn-nong" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(22, 20, 18, 0.80)" />
            <stop offset="72%" stopColor="rgba(28, 26, 23, 0.24)" />
            <stop offset="100%" stopColor="rgba(242, 236, 222, 0)" />
          </linearGradient>
        </defs>

        {/* Faint vermilion sun / seal moon in empty sky */}
        <circle cx={1470} cy={525} r={58 * washIn} fill={tk.seal} fillOpacity={0.82} />

        {/* Distant 淡墨 (dan-ink) boneless mountain range dissolving into mist */}
        <path
          d="M -40 825 C 120 710, 210 535, 345 555 C 460 572, 540 705, 670 675 C 815 640, 915 475, 1065 498 C 1205 520, 1295 685, 1435 665 C 1585 642, 1715 545, 1960 725 L 1960 885 L -40 885 Z"
          fill="url(#ink-mtn-dan)"
          opacity={washIn}
        />

        {/* Foreground 浓墨 (nong-ink) crags dissolving downward into mist */}
        <path
          d="M -40 865 C 95 745, 185 628, 295 648 C 395 666, 485 790, 615 765 C 735 742, 815 645, 935 675 C 1055 705, 1145 815, 1265 785 C 1395 752, 1495 612, 1635 638 C 1755 660, 1845 745, 1960 735 L 1960 925 L -40 925 Z"
          fill="url(#ink-mtn-nong)"
          opacity={washIn}
        />

        {/* Burnt-ink 苔点 (organic moss dots) along mountain ridge crests */}
        {[
          [275, 646, 3.6],
          [292, 643, 2.8],
          [310, 649, 3.2],
          [918, 671, 3.5],
          [936, 668, 2.6],
          [1615, 635, 3.8],
          [1634, 632, 2.9],
          [1652, 639, 3.1],
        ].map(([mx, my, mr], idx) => (
          <circle
            key={idx}
            cx={mx}
            cy={my}
            r={mr}
            fill={tk.jiao}
            opacity={washIn * 0.88}
          />
        ))}

        {/* Two xieyi ink swallows gliding in blank sky */}
        {[0, 1].map((i) => {
          const bx = 480 + i * 96 + t * 28;
          const by = 528 + i * 30 + Math.sin(t * 3.6 + i) * 7;
          const wing = 5 + Math.sin(t * 6 + i) * 4.5;
          return (
            <path
              key={i}
              d={`M ${bx - 17} ${by - wing} Q ${bx - 6} ${by + 2} ${bx} ${by + 5} Q ${bx + 6} ${by + 2} ${bx + 17} ${by - wing}`}
              fill="none"
              stroke={tk.jiao}
              strokeWidth={2.8}
              strokeLinecap="round"
            />
          );
        })}

        {/* Song-dynasty parallel water ripple lines on blank paper river */}
        {Array.from({ length: 7 }, (_, i) => {
          const wy = 890 + i * 24;
          const wx = 140 + ((i * 230 - t * 42) % 1400 + 1400) % 1400;
          return (
            <path
              key={i}
              d={`M ${wx} ${wy} Q ${wx + 95} ${wy - 7} ${wx + 190} ${wy} T ${wx + 380} ${wy}`}
              fill="none"
              stroke={tk.dan}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    );
  }

  if (layer.kind === "train") {
    // Xieyi Flying-White (飞白) Calligraphy Brushstroke Skiff / Express Stroke
    return (
      <svg viewBox="-360 -70 720 140" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        {/* Main loaded wet-to-dry brush body */}
        <path
          d="M -320 18 Q -120 -26 160 -12 Q 285 -6 335 16 Q 260 32 90 26 Q -150 22 -320 18 Z"
          fill={tk.jiao}
        />
        {/* Flying-white (飞白) dry bristle tracks trailing behind */}
        {[-8, 0, 8, 15].map((by, i) => (
          <line
            key={i}
            x1={-355 - i * 18}
            y1={14 + by * 0.6}
            x2={-180}
            y2={6 + by * 0.5}
            stroke={tk.nong}
            strokeWidth={2.4 - i * 0.35}
            strokeDasharray="18 7 32 5"
            strokeLinecap="round"
          />
        ))}
        {/* Single tiny vermilion protagonist lantern accent (L19 §3) */}
        <circle cx={245} cy={2} r={8.5} fill={tk.seal} />
      </svg>
    );
  }

  if (
    layer.kind === "viewfinder" ||
    layer.kind === "ring" ||
    layer.kind === "stopwatch_dial" ||
    layer.kind === "metric" ||
    layer.kind === "stat_card"
  ) {
    // Zen Enso (水墨圆相) Wet-to-Dry Loaded Brush Ring + Center Inscription
    const strokeP = inkStrokeEase(0.05, 0.85, localSec);
    const circ = 2 * Math.PI * 255;
    const valStr =
      layer.data && layer.data.length >= 2
        ? `${layer.data[1]}`
        : layer.val !== undefined
          ? `${layer.val}`
          : lines[0];

    return (
      <svg viewBox="-360 -360 720 720" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        {/* Soft wet halo wash */}
        <circle
          cx={0}
          cy={0}
          r={255}
          fill="none"
          stroke={tk.qing}
          strokeWidth={54}
          strokeDasharray={`${(circ * strokeP).toFixed(1)} ${circ.toFixed(1)}`}
          strokeLinecap="round"
          transform="rotate(-110)"
        />
        {/* Core浓焦墨 Enso stroke */}
        <circle
          cx={0}
          cy={0}
          r={255}
          fill="none"
          stroke={tk.nong}
          strokeWidth={30}
          strokeDasharray={`${(circ * 0.92 * strokeP).toFixed(1)} ${circ.toFixed(1)}`}
          strokeLinecap="round"
          transform="rotate(-110)"
        />
        {/* Dry flying-white bristle tail with gentle meditative rotation */}
        <circle
          cx={0}
          cy={0}
          r={263}
          fill="none"
          stroke={tk.zhong}
          strokeWidth={4}
          strokeDasharray="24 14 18 22"
          opacity={strokeP}
          transform={`rotate(${(localSec * 8.5).toFixed(2)})`}
        />

        <text
          x={0}
          y={28}
          textAnchor="middle"
          fill={tk.jiao}
          fontFamily={INK_CALLIGRAPHY_FONT}
          fontSize={128}
          fontWeight={700}
        >
          {valStr}
        </text>
        {sub && (
          <text
            x={0}
            y={94}
            textAnchor="middle"
            fill={tk.zhong}
            fontFamily={INK_SERIF_FONT}
            fontSize={26}
            fontWeight={600}
            letterSpacing="0.12em"
          >
            {sub}
          </text>
        )}
        <VermilionSealSvg
          x={0}
          y={166}
          size={44}
          char="定"
          color={tk.seal}
          progress={outCubic(0.55, 0.95, localSec)}
        />
      </svg>
    );
  }

  // Ink-wash vertical bamboo/brush pillar chart
  const vals = layer.data && layer.data.length >= 2 ? layer.data : [35, 58, 76, 95];
  const maxV = Math.max(1, ...vals);
  const tones = [tk.dan, tk.zhong, tk.nong, tk.jiao];
  const peakIdx = vals.indexOf(Math.max(...vals));

  return (
    <svg viewBox="0 0 900 500" style={{ width: "100%", height: "100%", overflow: "visible" }}>
      <text x={40} y={44} fill={tk.jiao} fontFamily={INK_CALLIGRAPHY_FONT} fontSize={34} fontWeight={700}>
        {sub ?? (lines.length > 1 ? (hasCjk(lines.join("")) ? "四阶对比题录" : "INK SERIES") : lines[0])}
      </text>
      <path d="M 40 432 Q 450 426 860 434" fill="none" stroke={tk.nong} strokeWidth={3} strokeLinecap="round" />
      {vals.map((v, i) => {
        const p = inkStrokeEase(0.1 + i * 0.14, 0.68 + i * 0.14, localSec);
        const bx = 110 + i * (700 / vals.length);
        const bh = (v / maxV) * 290 * p;
        return (
          <g key={i}>
            <rect
              x={bx}
              y={430 - bh}
              width={58}
              height={bh}
              rx={26}
              fill={tones[Math.min(tones.length - 1, i)]}
            />
            <text
              x={bx + 29}
              y={410 - bh}
              textAnchor="middle"
              fill={tk.jiao}
              fontFamily={INK_SERIF_FONT}
              fontSize={26}
              fontWeight={700}
            >
              {Math.round(v * p)}
            </text>
            <text
              x={bx + 29}
              y={472}
              textAnchor="middle"
              fill={tk.zhong}
              fontFamily={INK_CALLIGRAPHY_FONT}
              fontSize={24}
            >
              {lines[i] ?? `卷${i + 1}`}
            </text>
            {i === peakIdx && p > 0.8 && (
              <VermilionSealSvg x={bx + 29} y={362 - bh} size={32} char="极" color={tk.seal} progress={p} />
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const StyleLayerRenderer: React.FC<StyleLayerRendererProps> = (props) => {
  switch (props.styleName) {
    case "swiss":
      return <SwissLayerView {...props} />;
    case "blueprint":
      return <BlueprintLayerView {...props} />;
    case "keynote":
      return <KeynoteLayerView {...props} />;
    case "riso":
      return <RisoLayerView {...props} />;
    case "ink":
      return <InkLayerView {...props} />;
  }
};
