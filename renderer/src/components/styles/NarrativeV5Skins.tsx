import React from "react";
import { LayerSpec, resolveLayerSub, resolveLayerText, SceneSpec } from "../../shared/types";
import {
  BAUHAUS_DISPLAY_FONT,
  BAUHAUS_MONO_FONT,
  hasCjk,
  lerp,
  outCubic,
  resolveBauhausInks,
} from "../bauhaus/bauhausUtils";
import {
  BLUEPRINT_LETTER_FONT,
  blueprintStroke,
  KEYNOTE_DISPLAY_FONT,
  KEYNOTE_UI_FONT,
  keynoteSnap,
  resolveBlueprintTokens,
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

export type NonInkStyleName = "bauhaus" | "swiss" | "blueprint" | "keynote" | "riso";

export interface NarrativeV5SkinProps {
  styleName: NonInkStyleName;
  layer: LayerSpec;
  scene: SceneSpec;
  frame: number;
}

interface StagePair {
  title: string;
  detail: string;
}

function getLines(scene: SceneSpec, layer: LayerSpec, fallback: string): string[] {
  const raw = resolveLayerText(layer, scene.slots, fallback);
  const parts = raw
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [raw];
}

function parsePairs(
  lines: string[],
  sub: string | undefined,
  defaults: StagePair[]
): StagePair[] {
  const subParts = (sub ?? "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length === 1 && lines[0].includes("->")) {
    const arrowParts = lines[0]
      .split("->")
      .map((s) => s.trim())
      .filter(Boolean);
    if (arrowParts.length >= 2) {
      return arrowParts.map((p, i) => ({
        title: p,
        detail: subParts[i] ?? defaults[i % defaults.length].detail,
      }));
    }
  }
  const src = lines.length >= 2 ? lines : defaults.map((d) => d.title);
  return src.map((raw, idx) => {
    if (raw.includes("::")) {
      const [t, d] = raw.split("::", 2);
      return {
        title: t.trim() || defaults[idx % defaults.length].title,
        detail: d?.trim() || subParts[idx] || defaults[idx % defaults.length].detail,
      };
    }
    return {
      title: raw.trim() || defaults[idx % defaults.length].title,
      detail:
        subParts[idx] ??
        (lines.length >= 2 && idx === 0 && subParts.length === 1
          ? subParts[0]
          : defaults[idx % defaults.length].detail),
    };
  });
}

interface SkinTheme {
  isDark: boolean;
  cardBg: string;
  cardOldBg: string;
  cardHeroBg: string;
  ink: string;
  muted: string;
  border: string;
  accent: string;
  accent2: string;
  accent3: string;
  strike: string;
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  radius: number;
  borderWidth: number;
  hardShadow: boolean;
  isBlueprint: boolean;
  isRiso: boolean;
  isKeynote: boolean;
  isBauhaus: boolean;
  tagOld: string;
  tagNew: string;
  stampReject: string;
  stampApprove: string;
  easeFn: (a: number, b: number, t: number) => number;
}

function resolveSkinTheme(styleName: NonInkStyleName, palette: string[]): SkinTheme {
  switch (styleName) {
    case "bauhaus": {
      const bh = resolveBauhausInks(palette);
      return {
        isDark: bh.fg === "#F7F1DF",
        cardBg: bh.fg === "#F7F1DF" ? "#1A1F29" : "#FBF7EC",
        cardOldBg: bh.fg === "#F7F1DF" ? "rgba(247,241,223,0.07)" : "rgba(17,20,26,0.06)",
        cardHeroBg: bh.fg === "#F7F1DF" ? "#1E2533" : "#FFFDF6",
        ink: bh.fg,
        muted: bh.fg === "#F7F1DF" ? "rgba(247,241,223,0.68)" : "rgba(17,20,26,0.66)",
        border: bh.fg,
        accent: bh.blue,
        accent2: bh.red,
        accent3: bh.yellow,
        strike: bh.red,
        displayFont: BAUHAUS_DISPLAY_FONT,
        bodyFont: SWISS_SANS_FONT,
        monoFont: BAUHAUS_MONO_FONT,
        radius: 0,
        borderWidth: 3.2,
        hardShadow: true,
        isBlueprint: false,
        isRiso: false,
        isKeynote: false,
        isBauhaus: true,
        tagOld: "01 // SERIAL BOTTLENECK",
        tagNew: "02 // PARALLEL CONSTRUCT",
        stampReject: "CUT",
        stampApprove: "OK",
        easeFn: swissSnap,
      };
    }
    case "swiss": {
      const sw = resolveSwissTokens(palette);
      return {
        isDark: false,
        cardBg: sw.paper,
        cardOldBg: "rgba(17, 17, 17, 0.045)",
        cardHeroBg: "#FFFFFF",
        ink: sw.ink,
        muted: sw.muted,
        border: sw.ink,
        accent: sw.signal,
        accent2: sw.ink,
        accent3: sw.rule,
        strike: sw.signal,
        displayFont: SWISS_SANS_FONT,
        bodyFont: SWISS_SANS_FONT,
        monoFont: SWISS_MONO_FONT,
        radius: 2,
        borderWidth: 1.6,
        hardShadow: false,
        isBlueprint: false,
        isRiso: false,
        isKeynote: false,
        isBauhaus: false,
        tagOld: "01 / LEGACY PARADIGM",
        tagNew: "02 / VERIFIED SYSTEM",
        stampReject: "VOID",
        stampApprove: "LOCK",
        easeFn: swissSnap,
      };
    }
    case "blueprint": {
      const bp = resolveBlueprintTokens(palette);
      return {
        isDark: true,
        cardBg: "rgba(16, 39, 82, 0.86)",
        cardOldBg: "rgba(12, 27, 58, 0.72)",
        cardHeroBg: "rgba(25, 58, 118, 0.92)",
        ink: bp.line,
        muted: bp.lineDim,
        border: bp.line,
        accent: bp.line,
        accent2: bp.stamp,
        accent3: "#63A4FF",
        strike: bp.stamp,
        displayFont: BLUEPRINT_LETTER_FONT,
        bodyFont: BLUEPRINT_LETTER_FONT,
        monoFont: BLUEPRINT_LETTER_FONT,
        radius: 2,
        borderWidth: 1.8,
        hardShadow: false,
        isBlueprint: true,
        isRiso: false,
        isKeynote: false,
        isBauhaus: false,
        tagOld: "REV.A // OBSOLETE SPEC",
        tagNew: "REV.B // RELEASED SPEC",
        stampReject: "VOID",
        stampApprove: "PASS",
        easeFn: blueprintStroke,
      };
    }
    case "riso": {
      const rs = resolveRisoTokens(palette);
      return {
        isDark: false,
        cardBg: "#FAF5EB",
        cardOldBg: "rgba(30, 37, 43, 0.05)",
        cardHeroBg: "#FFFDF8",
        ink: rs.ink,
        muted: "rgba(30, 37, 43, 0.64)",
        border: rs.plateA,
        accent: rs.plateA,
        accent2: rs.plateB,
        accent3: rs.plateC,
        strike: rs.plateB,
        displayFont: RISO_DISPLAY_FONT,
        bodyFont: RISO_SERIF_FONT,
        monoFont: SWISS_MONO_FONT,
        radius: 10,
        borderWidth: 2.4,
        hardShadow: false,
        isBlueprint: false,
        isRiso: true,
        isKeynote: false,
        isBauhaus: false,
        tagOld: "PLATE A // BASELINE",
        tagNew: "PLATE A+B // OVERPRINT",
        stampReject: "ERR",
        stampApprove: "INK",
        easeFn: outCubic,
      };
    }
    case "keynote":
    default: {
      const kn = resolveKeynoteTokens(palette);
      return {
        isDark: true,
        cardBg: kn.surf1,
        cardOldBg: "rgba(18, 24, 38, 0.66)",
        cardHeroBg: kn.surf2,
        ink: kn.text,
        muted: kn.dim,
        border: kn.border,
        accent: kn.accent,
        accent2: "#FF5D73",
        accent3: "#38BDF8",
        strike: "#FF5D73",
        displayFont: KEYNOTE_DISPLAY_FONT,
        bodyFont: KEYNOTE_UI_FONT,
        monoFont: SWISS_MONO_FONT,
        radius: 18,
        borderWidth: 1.5,
        hardShadow: false,
        isBlueprint: false,
        isRiso: false,
        isKeynote: true,
        isBauhaus: false,
        tagOld: "LEGACY PIPELINE",
        tagNew: "PARALLEL FLOW ENGINE",
        stampReject: "DROP",
        stampApprove: "LIVE",
        easeFn: keynoteSnap,
      };
    }
  }
}

export const NarrativeV5SkinView: React.FC<NarrativeV5SkinProps> = ({
  styleName,
  layer,
  scene,
  frame,
}) => {
  const th = resolveSkinTheme(styleName, scene.palette);
  const fps = Math.max(1, scene.fps);
  const localFrame = Math.max(0, frame - layer.show[0]);
  const spanFrames = Math.max(1, layer.show[1] - layer.show[0] - 1);
  const localSec = localFrame / fps;
  const u = Math.max(0, Math.min(1, localFrame / spanFrames));
  const lines = getLines(scene, layer, "PARALLEL FLOW");
  const sub = resolveLayerSub(layer, scene.slots);
  const risoOff = th.isRiso ? risoPlateOffset(frame, fps) : { dx: 0, dy: 0 };

  /* ------------------------------------------------------------------------
   * 1. `kinetic_flip`: 3-Beat Thesis Reversal Across All 5 Design Systems
   * ---------------------------------------------------------------------- */
  if (layer.kind === "kinetic_flip") {
    const pairs = parsePairs(lines, sub, [
      { title: "Sequential Frame Waiting", detail: "Token-by-token bottleneck" },
      { title: "Parallel Continuous Flow", detail: "Zero-overlap whole-scene ODE" },
    ]);
    const oldItem = pairs[0];
    const newItem = pairs[1] ?? {
      title: "Parallel Continuous Flow",
      detail: "Zero-overlap whole-scene ODE",
    };

    const pOld = th.easeFn(0.0, 0.18, u);
    const pStrike = th.easeFn(0.18, 0.38, u);
    const pReject = outCubic(0.28, 0.42, u);
    const pBridge = th.easeFn(0.32, 0.48, u);
    const pNew = th.easeFn(0.36, 0.60, u);
    const pUnder = th.easeFn(0.46, 0.68, u);
    const pApprove = outCubic(0.56, 0.72, u);

    return (
      <svg viewBox="0 0 1460 454" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        {/* Beat 1: Upper Legacy Bottleneck Block */}
        <g opacity={pOld}>
          {th.hardShadow && (
            <rect x={76} y={32} width={1308} height={144} fill={th.ink} opacity={0.9} />
          )}
          {th.isRiso && (
            <rect
              x={70 + risoOff.dx}
              y={26 + risoOff.dy}
              width={1308}
              height={144}
              rx={th.radius}
              fill="none"
              stroke={th.accent2}
              strokeWidth={1.6}
              opacity={0.45}
            />
          )}
          <rect
            x={70}
            y={26}
            width={1308}
            height={144}
            rx={th.radius}
            fill={th.cardOldBg}
            stroke={th.isKeynote ? "rgba(255,255,255,0.14)" : th.border}
            strokeWidth={th.borderWidth}
            strokeDasharray={th.isBlueprint ? "8 5" : undefined}
          />
          <rect x={70} y={26} width={8} height={144} fill={th.muted} />
          <text
            x={108}
            y={68}
            fill={th.muted}
            fontFamily={th.monoFont}
            fontSize={19}
            fontWeight={700}
            letterSpacing="0.10em"
          >
            {`${th.tagOld}  ·  ${oldItem.detail}`}
          </text>
          <text
            x={108}
            y={134}
            fill={th.ink}
            fillOpacity={lerp(0.9, 0.36, pStrike)}
            fontFamily={th.displayFont}
            fontSize={50}
            fontWeight={800}
            letterSpacing={hasCjk(oldItem.title) ? "0.03em" : "-0.02em"}
          >
            {oldItem.title}
          </text>

          {/* Beat 2: Animated Strike Slash + Reject Stamp */}
          {pStrike > 0.01 && (
            <line
              x1={100}
              y1={118}
              x2={100 + 1060 * pStrike}
              y2={118}
              stroke={th.strike}
              strokeWidth={8}
              strokeLinecap={th.isBauhaus || styleName === "swiss" ? "square" : "round"}
            />
          )}
          {pReject > 0.01 && (
            <g
              transform={`translate(1292, 98) scale(${lerp(1.3, 1.0, pReject).toFixed(3)}) rotate(${th.isBlueprint ? -10 : 0})`}
              opacity={pReject}
            >
              <rect
                x={-54}
                y={-24}
                width={108}
                height={48}
                rx={th.isKeynote ? 24 : 3}
                fill={th.isBlueprint ? "none" : th.strike}
                stroke={th.strike}
                strokeWidth={2.5}
              />
              <text
                x={0}
                y={7}
                textAnchor="middle"
                fill={th.isBlueprint ? th.strike : "#FFFFFF"}
                fontFamily={th.monoFont}
                fontSize={20}
                fontWeight={800}
                letterSpacing="0.10em"
              >
                {th.stampReject}
              </text>
            </g>
          )}
        </g>

        {/* Transition Connector */}
        {pBridge > 0.01 && (
          <g opacity={pBridge}>
            <line
              x1={196}
              y1={174}
              x2={196}
              y2={174 + 64 * pBridge}
              stroke={th.accent}
              strokeWidth={3}
            />
            <polygon
              points={`188,${168 + 64 * pBridge} 204,${168 + 64 * pBridge} 196,${180 + 64 * pBridge}`}
              fill={th.accent}
            />
            <text
              x={220}
              y={214}
              fill={th.accent}
              fontFamily={th.monoFont}
              fontSize={18}
              fontWeight={700}
              letterSpacing="0.10em"
            >
              RE-ARCHITECTING SPATIOTEMPORAL SOLVER →
            </text>
          </g>
        )}

        {/* Beat 3: Lower Breakthrough Hero Card */}
        {pNew > 0.01 && (
          <g opacity={pNew} transform={`translate(0, ${((1 - pNew) * 20).toFixed(1)})`}>
            {th.hardShadow && (
              <rect x={78} y={252} width={1308} height={178} fill={th.ink} />
            )}
            {th.isRiso && (
              <rect
                x={70 + risoOff.dx * 1.3}
                y={244 + risoOff.dy * 1.3}
                width={1308}
                height={178}
                rx={th.radius}
                fill="none"
                stroke={th.accent2}
                strokeWidth={2.4}
                opacity={0.72}
              />
            )}
            <rect
              x={70}
              y={244}
              width={1308}
              height={178}
              rx={th.radius}
              fill={th.cardHeroBg}
              stroke={th.accent}
              strokeWidth={th.borderWidth + 0.8}
            />
            <rect x={70} y={244} width={12} height={178} fill={th.accent} />
            {th.isBauhaus && (
              <circle cx={1210} cy={333} r={46} fill={th.accent3} stroke={th.ink} strokeWidth={3} />
            )}
            <text
              x={110}
              y={290}
              fill={th.accent}
              fontFamily={th.monoFont}
              fontSize={20}
              fontWeight={800}
              letterSpacing="0.10em"
            >
              {`${th.tagNew}  ·  ${newItem.detail}`}
            </text>
            <text
              x={110}
              y={364}
              fill={th.ink}
              fontFamily={th.displayFont}
              fontSize={58}
              fontWeight={800}
              letterSpacing={hasCjk(newItem.title) ? "0.03em" : "-0.02em"}
            >
              {newItem.title}
            </text>
            <line
              x1={110}
              y1={392}
              x2={110 + 1040 * pUnder}
              y2={392}
              stroke={th.isBauhaus ? th.accent2 : th.accent}
              strokeWidth={5}
            />

            {pApprove > 0.01 && (
              <g
                transform={`translate(1292, 333) scale(${lerp(1.28, 1.0, pApprove).toFixed(3)})`}
                opacity={pApprove}
              >
                <rect
                  x={-58}
                  y={-26}
                  width={116}
                  height={52}
                  rx={th.isKeynote ? 26 : 4}
                  fill={th.accent}
                />
                <text
                  x={0}
                  y={8}
                  textAnchor="middle"
                  fill={th.isKeynote || th.isBlueprint ? "#071019" : "#FFFFFF"}
                  fontFamily={th.monoFont}
                  fontSize={21}
                  fontWeight={900}
                  letterSpacing="0.10em"
                >
                  {th.stampApprove}
                </text>
              </g>
            )}
          </g>
        )}
      </svg>
    );
  }

  /* ------------------------------------------------------------------------
   * 2. `process_flow`: Sequential 3-Stage Causal Mechanism Chain
   * ---------------------------------------------------------------------- */
  if (layer.kind === "process_flow") {
    const stages = parsePairs(lines, sub, [
      { title: "Intent Director", detail: "Causal 6-act narrative script" },
      { title: "Flow ODE Solver", detail: "Parallel multi-beat trajectories" },
      { title: "4D Verifier", detail: "1ms zero-overlap guarantee" },
    ]).slice(0, 4);
    const n = stages.length;
    const cardW = n <= 3 ? 404 : 320;
    const gapW = n <= 3 ? 116 : 68;
    const totalW = n * cardW + (n - 1) * gapW;
    const startX = (1612 - totalW) / 2;
    const pulseX = startX + cardW * 0.5 + (totalW - cardW) * th.easeFn(0.04, 0.76, u);
    const bhColors = [th.accent, th.accent2, th.accent3, th.accent];

    return (
      <svg viewBox="0 0 1612 476" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        {/* Connectors */}
        {stages.slice(0, -1).map((_, idx) => {
          const bStart = 0.13 + idx * (0.46 / Math.max(1, n - 1));
          const bp = th.easeFn(bStart, bStart + 0.19, u);
          const x0 = startX + idx * (cardW + gapW) + cardW;
          const x1 = x0 + gapW;
          const curX = lerp(x0, x1, bp);
          return (
            <g key={`conn-${idx}`}>
              <line
                x1={x0}
                y1={238}
                x2={x1}
                y2={238}
                stroke={th.muted}
                strokeOpacity={0.28}
                strokeWidth={2}
                strokeDasharray="6 6"
              />
              {bp > 0.01 && (
                <>
                  <line
                    x1={x0}
                    y1={238}
                    x2={curX}
                    y2={238}
                    stroke={th.accent}
                    strokeWidth={5}
                  />
                  {bp > 0.75 && (
                    <polygon
                      points={`${x1 - 16},227 ${x1 + 2},238 ${x1 - 16},249`}
                      fill={th.accent}
                    />
                  )}
                </>
              )}
            </g>
          );
        })}

        {/* Stage Nodes */}
        {stages.map((stItem, idx) => {
          const cStart = idx * (0.48 / Math.max(1, n - 1));
          const cp = th.easeFn(cStart, Math.min(0.72, cStart + 0.20), u);
          const cxCard = startX + idx * (cardW + gapW);
          const isFinal = idx === n - 1;
          const badgeCol = th.isBauhaus ? bhColors[idx % bhColors.length] : isFinal ? th.accent : th.accent2;

          return (
            <g
              key={`st-${idx}`}
              opacity={Math.max(0.14, cp)}
              transform={`translate(${cxCard}, ${(50 + (1 - cp) * 18).toFixed(1)})`}
            >
              {th.hardShadow && (
                <rect x={8} y={8} width={cardW} height={374} fill={th.ink} />
              )}
              {th.isRiso && (
                <rect
                  x={risoOff.dx}
                  y={risoOff.dy}
                  width={cardW}
                  height={374}
                  rx={th.radius}
                  fill="none"
                  stroke={th.accent2}
                  strokeWidth={2}
                  opacity={0.62}
                />
              )}
              <rect
                x={0}
                y={0}
                width={cardW}
                height={374}
                rx={th.radius}
                fill={isFinal ? th.cardHeroBg : th.cardBg}
                stroke={isFinal ? th.accent : th.border}
                strokeWidth={isFinal ? th.borderWidth + 0.8 : th.borderWidth}
              />
              <rect
                x={0}
                y={0}
                width={cardW}
                height={10}
                fill={badgeCol}
              />

              {/* Geometric Step Emblem */}
              <g transform={`translate(${cardW / 2}, 88)`}>
                {th.isBauhaus && idx === 1 ? (
                  <polygon
                    points="0,-42 42,34 -42,34"
                    fill={badgeCol}
                    stroke={th.ink}
                    strokeWidth={3}
                  />
                ) : th.isBauhaus && idx === 2 ? (
                  <rect
                    x={-36}
                    y={-36}
                    width={72}
                    height={72}
                    fill={badgeCol}
                    stroke={th.ink}
                    strokeWidth={3}
                  />
                ) : (
                  <circle
                    cx={0}
                    cy={0}
                    r={38}
                    fill={th.isKeynote ? "rgba(255,255,255,0.06)" : "none"}
                    stroke={badgeCol}
                    strokeWidth={4}
                  />
                )}
                <text
                  x={0}
                  y={9}
                  textAnchor="middle"
                  fill={th.isBauhaus ? (idx === 2 ? "#11141A" : "#FFFFFF") : th.ink}
                  fontFamily={th.monoFont}
                  fontSize={24}
                  fontWeight={900}
                >
                  {`0${idx + 1}`}
                </text>
              </g>

              <text
                x={cardW / 2}
                y={194}
                textAnchor="middle"
                fill={th.ink}
                fontFamily={th.displayFont}
                fontSize={n <= 3 ? 38 : 31}
                fontWeight={800}
              >
                {stItem.title}
              </text>
              <line
                x1={cardW * 0.18}
                y1={222}
                x2={cardW * 0.18 + cardW * 0.64 * cp}
                y2={222}
                stroke={badgeCol}
                strokeWidth={2.4}
              />
              <text
                x={cardW / 2}
                y={270}
                textAnchor="middle"
                fill={th.muted}
                fontFamily={th.bodyFont}
                fontSize={23}
                fontWeight={600}
              >
                {stItem.detail}
              </text>

              {isFinal && (
                <g
                  transform={`translate(${cardW / 2}, 328)`}
                  opacity={outCubic(0.58, 0.74, u)}
                >
                  <rect
                    x={-68}
                    y={-18}
                    width={136}
                    height={34}
                    rx={th.isKeynote ? 17 : 3}
                    fill={th.accent}
                  />
                  <text
                    x={0}
                    y={5}
                    textAnchor="middle"
                    fill={th.isKeynote || th.isBlueprint ? "#08111C" : "#FFFFFF"}
                    fontFamily={th.monoFont}
                    fontSize={16}
                    fontWeight={900}
                    letterSpacing="0.10em"
                  >
                    {`✓ ${th.stampApprove}`}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Active Travelling Signal Orb */}
        <circle cx={pulseX} cy={238} r={14} fill={th.accent} fillOpacity={0.25} />
        <circle cx={pulseX} cy={238} r={6.5} fill={th.accent} />
      </svg>
    );
  }

  /* ------------------------------------------------------------------------
   * 3. `layer_explode`: 3-Plane Isometric Architecture Separation & Callouts
   * ---------------------------------------------------------------------- */
  if (layer.kind === "layer_explode") {
    const planes = parsePairs(lines, sub, [
      { title: "Semantic Director", detail: "Causal story & slot script" },
      { title: "Parallel Flow Field", detail: "Simultaneous multi-beat ODE" },
      { title: "4D Geometry Guard", detail: "Safe-zone & zero-overlap AABB" },
    ]).slice(0, 3);
    while (planes.length < 3) {
      planes.push({ title: `Layer 0${planes.length + 1}`, detail: "Verified module" });
    }

    const enterP = th.easeFn(0.0, 0.16, u);
    const spread = outCubic(0.14, 0.48, u);
    const planeY = [270 - 148 * spread, 270, 270 + 148 * spread];
    const planeCols = [th.accent, th.accent2, th.accent3];
    const iso = (cy: number) =>
      `${787 - 275},${cy + 12} ${787 - 72},${cy - 68} ${787 + 275},${cy - 12} ${787 + 72},${cy + 68}`;

    return (
      <svg viewBox="0 0 1574 540" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        {/* Isometric Alignment Axes */}
        {spread > 0.03 &&
          [
            [787 - 255, 10],
            [787 - 72, -64],
            [787 + 255, -10],
            [787 + 72, 64],
          ].map(([px, dyOff], i) => (
            <line
              key={`ax-${i}`}
              x1={px}
              y1={planeY[0] + dyOff}
              x2={px}
              y2={planeY[2] + dyOff}
              stroke={th.accent}
              strokeOpacity={0.38}
              strokeWidth={1.6}
              strokeDasharray="6 5"
            />
          ))}

        {[2, 1, 0].map((idx) => {
          const cy = planeY[idx];
          const pCol = planeCols[idx % planeCols.length];
          const callStart = 0.32 + idx * 0.11;
          const callP = th.easeFn(callStart, Math.min(0.74, callStart + 0.16), u);
          const isRight = idx !== 1;

          return (
            <g key={`pl-${idx}`} opacity={enterP}>
              <polygon
                points={iso(cy + 9)}
                fill={th.isDark ? "rgba(0,0,0,0.34)" : "rgba(17,20,26,0.12)"}
              />
              <polygon
                points={iso(cy)}
                fill={th.cardHeroBg}
                stroke={pCol}
                strokeWidth={th.borderWidth + 0.6}
              />

              {/* Plane Interior Schematic */}
              {idx === 0 && (
                <g>
                  <line x1={705} y1={cy - 22} x2={860} y2={cy - 4} stroke={pCol} strokeWidth={5} />
                  <line x1={680} y1={cy} x2={825} y2={cy + 17} stroke={th.muted} strokeWidth={3} />
                  <circle cx={872} cy={cy - 3} r={9} fill={pCol} />
                </g>
              )}
              {idx === 1 && (
                <g>
                  {[-18, 0, 18].map((off, si) => {
                    const dotT = (u * 1.5 + si * 0.3) % 1;
                    return (
                      <g key={si}>
                        <path
                          d={`M 632 ${cy + off + 6} Q 787 ${cy + off - 22} 938 ${cy + off - 4}`}
                          fill="none"
                          stroke={si === 1 ? pCol : th.muted}
                          strokeWidth={si === 1 ? 3.2 : 2}
                        />
                        <circle
                          cx={lerp(632, 938, dotT)}
                          cy={cy + off - 4}
                          r={4.5}
                          fill={pCol}
                        />
                      </g>
                    );
                  })}
                </g>
              )}
              {idx === 2 && (
                <g>
                  <polygon
                    points={`${787 - 150},${cy + 6} ${787 - 40},${cy - 34} ${787 + 20},${cy - 22} ${787 - 90},${cy + 18}`}
                    fill="none"
                    stroke={th.ink}
                    strokeWidth={2}
                  />
                  <polygon
                    points={`${787 + 12},${cy + 12} ${787 + 98},${cy - 20} ${787 + 168},${cy - 6} ${787 + 82},${cy + 26}`}
                    fill="none"
                    stroke={pCol}
                    strokeWidth={2.2}
                  />
                </g>
              )}

              {/* Staggered Leader-Line Callouts */}
              {callP > 0.02 && (
                <g opacity={callP}>
                  {isRight ? (
                    <>
                      <line
                        x1={787 + 238}
                        y1={cy - 8}
                        x2={787 + 238 + 115 * callP}
                        y2={cy - 8}
                        stroke={pCol}
                        strokeWidth={2.2}
                      />
                      <circle cx={787 + 238} cy={cy - 8} r={5} fill={pCol} />
                      <g transform={`translate(${787 + 368}, ${cy - 8})`}>
                        <rect x={0} y={-24} width={44} height={34} rx={4} fill={pCol} />
                        <text
                          x={22}
                          y={0}
                          textAnchor="middle"
                          fill={th.isKeynote || th.isBlueprint ? "#071019" : "#FFFFFF"}
                          fontFamily={th.monoFont}
                          fontSize={18}
                          fontWeight={900}
                        >
                          {`0${idx + 1}`}
                        </text>
                        <text
                          x={58}
                          y={0}
                          fill={th.ink}
                          fontFamily={th.displayFont}
                          fontSize={32}
                          fontWeight={800}
                        >
                          {planes[idx].title}
                        </text>
                        <text
                          x={58}
                          y={32}
                          fill={th.muted}
                          fontFamily={th.bodyFont}
                          fontSize={21}
                          fontWeight={600}
                        >
                          {planes[idx].detail}
                        </text>
                      </g>
                    </>
                  ) : (
                    <>
                      <line
                        x1={787 - 238}
                        y1={cy + 8}
                        x2={787 - 238 - 115 * callP}
                        y2={cy + 8}
                        stroke={pCol}
                        strokeWidth={2.2}
                      />
                      <circle cx={787 - 238} cy={cy + 8} r={5} fill={pCol} />
                      <g transform={`translate(${787 - 368}, ${cy + 8})`}>
                        <rect x={-44} y={-24} width={44} height={34} rx={4} fill={pCol} />
                        <text
                          x={-22}
                          y={0}
                          textAnchor="middle"
                          fill={th.isKeynote || th.isBlueprint ? "#071019" : "#FFFFFF"}
                          fontFamily={th.monoFont}
                          fontSize={18}
                          fontWeight={900}
                        >
                          {`0${idx + 1}`}
                        </text>
                        <text
                          x={-58}
                          y={0}
                          textAnchor="end"
                          fill={th.ink}
                          fontFamily={th.displayFont}
                          fontSize={32}
                          fontWeight={800}
                        >
                          {planes[idx].title}
                        </text>
                        <text
                          x={-58}
                          y={32}
                          textAnchor="end"
                          fill={th.muted}
                          fontFamily={th.bodyFont}
                          fontSize={21}
                          fontWeight={600}
                        >
                          {planes[idx].detail}
                        </text>
                      </g>
                    </>
                  )}
                </g>
              )}
            </g>
          );
        })}
      </svg>
    );
  }

  /* ------------------------------------------------------------------------
   * 4. `split_vs`: Sweeping Divider Dual-Panel Benchmark Confrontation
   * ---------------------------------------------------------------------- */
  if (layer.kind === "split_vs") {
    const sides = parsePairs(lines, sub, [
      { title: "Autoregressive Baseline", detail: "Sequential token bottleneck" },
      { title: "Parallel Flow Engine", detail: "Whole-scene zero-overlap ODE" },
    ]);
    const leftSide = sides[0];
    const rightSide = sides[1] ?? {
      title: "Parallel Flow Engine",
      detail: "Whole-scene zero-overlap ODE",
    };
    const leftTarget = layer.data && layer.data.length >= 1 ? layer.data[0] : 19;
    const rightTarget = layer.data && layer.data.length >= 2 ? layer.data[1] : 45;
    const ratioStr =
      layer.val !== undefined
        ? `${layer.val}x`
        : leftTarget > 0
          ? `${(rightTarget / leftTarget).toFixed(1)}x`
          : "WIN";

    const openP = th.easeFn(0.0, 0.18, u);
    const sweepP = outCubic(0.16, 0.58, u);
    const countP = th.easeFn(0.12, 0.60, u);
    const winP = outCubic(0.56, 0.72, u);

    const splitX = lerp(806, 576, sweepP);
    const leftW = splitX - 64;
    const rightX = splitX + 24;
    const rightW = 1548 - rightX;

    const rightValRaw = `${Math.round(rightTarget * countP)}%`;
    const rightDisplay = th.isKeynote
      ? scrambleNumberText(rightValRaw, countP, frame)
      : rightValRaw;

    return (
      <svg viewBox="0 0 1612 496" style={{ width: "100%", height: "100%", overflow: "visible" }} opacity={openP}>
        {/* Left Compressed Legacy Baseline */}
        <rect
          x={52}
          y={34}
          width={leftW}
          height={428}
          rx={th.radius}
          fill={th.cardOldBg}
          stroke={th.isKeynote ? "rgba(255,255,255,0.12)" : th.border}
          strokeWidth={th.borderWidth}
        />
        <text x={86} y={88} fill={th.muted} fontFamily={th.monoFont} fontSize={18} fontWeight={700} letterSpacing="0.10em">
          BASELINE // AR SEQ2SEQ
        </text>
        <text x={86} y={150} fill={th.ink} fillOpacity={0.78} fontFamily={th.displayFont} fontSize={38} fontWeight={800}>
          {leftSide.title}
        </text>
        <text x={86} y={194} fill={th.muted} fontFamily={th.bodyFont} fontSize={20}>
          {leftSide.detail}
        </text>
        {[0, 1, 2, 3].map((bi) => {
          const bw = Math.max(42, (leftW - 106) / 4 - 10);
          return (
            <rect
              key={bi}
              x={86 + bi * (bw + 10)}
              y={244}
              width={bw}
              height={22}
              rx={3}
              fill={u > 0.16 + bi * 0.2 ? th.muted : "rgba(128,128,128,0.18)"}
            />
          );
        })}
        <text x={86} y={392} fill={th.muted} fontFamily={th.displayFont} fontSize={72} fontWeight={800}>
          {`${Math.round(leftTarget * countP)}%`}
        </text>

        {/* Central Sweeping Guillotine / Laser Divider */}
        <line
          x1={splitX + 6}
          y1={14}
          x2={splitX + 6}
          y2={482}
          stroke={th.accent}
          strokeWidth={7}
        />
        <circle cx={splitX + 6} cy={248} r={24} fill={th.cardHeroBg} stroke={th.accent} strokeWidth={3} />
        <text x={splitX + 6} y={254} textAnchor="middle" fill={th.accent} fontFamily={th.monoFont} fontSize={16} fontWeight={900}>
          VS
        </text>

        {/* Right Expanded Parallel Breakthrough */}
        {th.hardShadow && (
          <rect x={rightX + 8} y={42} width={rightW} height={428} fill={th.ink} />
        )}
        <rect
          x={rightX}
          y={34}
          width={rightW}
          height={428}
          rx={th.radius}
          fill={th.cardHeroBg}
          stroke={th.accent}
          strokeWidth={th.borderWidth + 0.8}
        />
        <rect x={rightX} y={34} width={10} height={428} fill={th.accent} />
        <text x={rightX + 44} y={88} fill={th.accent} fontFamily={th.monoFont} fontSize={19} fontWeight={800} letterSpacing="0.12em">
          PROPOSED // PARALLEL FLOW
        </text>
        <text x={rightX + 44} y={154} fill={th.ink} fontFamily={th.displayFont} fontSize={48} fontWeight={800}>
          {rightSide.title}
        </text>
        <text x={rightX + 44} y={200} fill={th.muted} fontFamily={th.bodyFont} fontSize={22} fontWeight={600}>
          {rightSide.detail}
        </text>

        {[0, 1, 2].map((ri) => {
          const barMax = Math.max(180, rightW - 140);
          const barCur = barMax * th.easeFn(0.10 + ri * 0.04, 0.56 + ri * 0.04, u);
          const col = ri === 0 ? th.accent : ri === 1 ? th.accent2 : th.accent3;
          return (
            <g key={ri}>
              <rect x={rightX + 44} y={234 + ri * 22} width={barMax} height={11} rx={5} fill="rgba(128,128,128,0.16)" />
              <rect x={rightX + 44} y={234 + ri * 22} width={barCur} height={11} rx={5} fill={col} />
            </g>
          );
        })}

        <text x={rightX + 44} y={404} fill={th.ink} fontFamily={th.displayFont} fontSize={94} fontWeight={900}>
          {rightDisplay}
        </text>

        <g transform={`translate(${rightX + rightW - 135}, 368)`} opacity={winP}>
          <rect x={-78} y={-28} width={156} height={54} rx={th.isKeynote ? 27 : 5} fill={th.accent} />
          <text
            x={0}
            y={8}
            textAnchor="middle"
            fill={th.isKeynote || th.isBlueprint ? "#071019" : "#FFFFFF"}
            fontFamily={th.monoFont}
            fontSize={24}
            fontWeight={900}
          >
            {`${ratioStr} ↑`}
          </text>
        </g>
      </svg>
    );
  }

  /* ------------------------------------------------------------------------
   * 5. `handscroll_stage`: Multi-Track Motion Stage & Synchronized Playhead
   * ---------------------------------------------------------------------- */
  const waypoints = parsePairs(lines, sub, [
    { title: "Beat 01 · Anchor", detail: "F00 Entrance" },
    { title: "Beat 02 · Evolve", detail: "F48 Flow Field" },
    { title: "Beat 03 · Verify", detail: "F96 Zero Overlap" },
  ]).slice(0, 3);
  while (waypoints.length < 3) {
    waypoints.push({ title: `Keyframe 0${waypoints.length + 1}`, detail: "Locked" });
  }

  const enterP = th.easeFn(0.0, 0.16, u);
  const playP = outCubic(0.03, 0.76, u);
  const headX = lerp(220, 1465, playP);
  const wpXs = [360, 845, 1330];

  return (
    <svg viewBox="0 0 1690 540" style={{ width: "100%", height: "100%", overflow: "visible" }} opacity={enterP}>
      {th.hardShadow && <rect x={62} y={28} width={1582} height={352} fill={th.ink} />}
      <rect
        x={54}
        y={20}
        width={1582}
        height={352}
        rx={th.radius}
        fill={th.cardHeroBg}
        stroke={th.border}
        strokeWidth={th.borderWidth}
      />

      {/* Internal Multi-Track Viewport Grid & Dynamic Splines */}
      {[100, 185, 270].map((gy, gi) => (
        <line
          key={gi}
          x1={90}
          y1={gy}
          x2={1600}
          y2={gy}
          stroke={th.muted}
          strokeOpacity={0.22}
          strokeWidth={1.4}
          strokeDasharray="6 6"
        />
      ))}

      {/* 3 Synchronized Flow Curves / Constructivist Lanes */}
      {[0, 1, 2].map((li) => {
        const baseY = 115 + li * 78;
        const col = li === 0 ? th.accent : li === 1 ? th.accent2 : th.accent3;
        const amp = 24 * Math.sin(localSec * 2.2 + li * 1.1);
        return (
          <g key={`lane-${li}`}>
            <path
              d={`M 120 ${baseY} C 520 ${baseY - 36 + amp}, 1080 ${baseY + 36 - amp}, 1570 ${baseY}`}
              fill="none"
              stroke={col}
              strokeWidth={li === 0 ? 5 : 3.5}
              strokeOpacity={0.85}
            />
            <rect
              x={110}
              y={baseY - 15}
              width={92}
              height={28}
              rx={4}
              fill={col}
            />
            <text
              x={156}
              y={baseY + 4}
              textAnchor="middle"
              fill={th.isKeynote || th.isBlueprint || (th.isBauhaus && li === 2) ? "#0B1018" : "#FFFFFF"}
              fontFamily={th.monoFont}
              fontSize={14}
              fontWeight={800}
            >
              {`TRACK 0${li + 1}`}
            </text>
          </g>
        );
      })}

      {/* Moving Carriage / Playhead Scanner inside Stage */}
      <line x1={headX} y1={32} x2={headX} y2={434} stroke={th.accent} strokeWidth={3} />
      <g transform={`translate(${headX}, 196)`}>
        <circle cx={0} cy={0} r={22} fill={th.accent} fillOpacity={0.22} />
        <circle cx={0} cy={0} r={10} fill={th.accent} />
      </g>

      {/* Lower Keyframe Ruler */}
      <line x1={120} y1={434} x2={1570} y2={434} stroke={th.muted} strokeOpacity={0.35} strokeWidth={3} />
      <line x1={120} y1={434} x2={headX} y2={434} stroke={th.accent} strokeWidth={5} />

      <g transform={`translate(${Math.min(1510, Math.max(180, headX))}, 398)`}>
        <rect x={-62} y={-16} width={124} height={28} rx={14} fill={th.accent} />
        <text
          x={0}
          y={3}
          textAnchor="middle"
          fill={th.isKeynote || th.isBlueprint ? "#071019" : "#FFFFFF"}
          fontFamily={th.monoFont}
          fontSize={15}
          fontWeight={900}
        >
          {`FRAME ${String(Math.min(scene.frames, Math.round(u * scene.frames))).padStart(3, "0")}`}
        </text>
      </g>

      {waypoints.map((wp, wi) => {
        const wx = wpXs[wi];
        const reached = headX >= wx - 20;
        return (
          <g key={wi} transform={`translate(${wx}, 434)`} opacity={reached ? 1 : 0.38}>
            <rect
              x={-9}
              y={-9}
              width={18}
              height={18}
              transform="rotate(45)"
              fill={reached ? th.accent : th.cardBg}
              stroke={th.accent}
              strokeWidth={2.5}
            />
            <text
              x={0}
              y={40}
              textAnchor="middle"
              fill={th.ink}
              fontFamily={th.displayFont}
              fontSize={27}
              fontWeight={800}
            >
              {wp.title}
            </text>
            <text
              x={0}
              y={70}
              textAnchor="middle"
              fill={reached ? th.accent : th.muted}
              fontFamily={th.monoFont}
              fontSize={17}
              fontWeight={700}
            >
              {wp.detail}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
