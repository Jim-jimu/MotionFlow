import React from "react";
import { LayerSpec, resolveLayerSub, resolveLayerText, SceneSpec } from "../../shared/types";
import { BauhausSkylineGroup, BauhausTrainGroup } from "./BauhausCityVectors";
import {
  BAUHAUS_COND_FONT,
  BAUHAUS_DISPLAY_FONT,
  BAUHAUS_MONO_FONT,
  BAUHAUS_ZH_FONT,
  BauhausArrowSvg,
  BauhausInks,
  BauhausMarkSvg,
  BauhausTileSvg,
  ease,
  hasCjk,
  lerp,
  norm,
  outCubic,
  qEase,
  resolveBauhausInks,
} from "./bauhausUtils";

const TILE_SEQUENCES = [
  [0, 2, 4, 5, 3, 7, 1, 6],
  [3, 1, 7, 0, 6, 4, 5, 2],
  [4, 0, 2, 6, 1, 5, 7, 3],
  [2, 6, 1, 4, 7, 0, 3, 5],
];

export interface BauhausLayerAdapterProps {
  layer: LayerSpec;
  scene: SceneSpec;
  frame: number;
  cxNorm: number;
  cyNorm: number;
  widthPx: number;
  heightPx: number;
  layerColor: string;
  layerTextColor?: string;
}

/**
 * 1. `motif_band`: 8 x 240x240 rotating Bauhaus geometric tiles locked to the 120 BPM (15-frame) beat grid.
 */
const MotifBandLayer: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  cyNorm,
  heightPx,
  inks,
}) => {
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const seedIdx = Math.round(layer.val ?? (cyNorm > 0.5 ? 1 : 0));
  const rowSeq = TILE_SEQUENCES[((seedIdx % 4) + 4) % 4];
  const direction = cyNorm > 0.5 ? -1 : 1;
  const dualMode = heightPx > 600;

  const computeTurns = (colIdx: number, rowIdx: number) => {
    const lag = (rowIdx ? 7 - colIdx : colIdx) * 0.035;
    const maxBeatCycle = Math.max(4, Math.ceil(localSec) + 1);
    let turns = 0;
    for (let k = 0; k < maxBeatCycle; k++) {
      turns += ease(lag + k * 1.0 + 0.08, lag + k * 1.0 + 0.5, localSec);
    }
    return turns;
  };

  if (dualMode) {
    return (
      <svg
        viewBox="0 0 1920 1080"
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        {[0, 1].map((r) =>
          Array.from({ length: 8 }, (_, i) => (
            <BauhausTileSvg
              key={`${r}-${i}`}
              x={i * 240}
              y={r === 0 ? 0 : 840}
              kind={TILE_SEQUENCES[(seedIdx + r) % 4][i]}
              zoom={1}
              quarterTurns={(r ? -1 : 1) * computeTurns(i, r)}
              inks={inks}
              uid={`${layer.id}-${r}-${i}`}
            />
          ))
        )}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 1920 240"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      {Array.from({ length: 8 }, (_, i) => (
        <BauhausTileSvg
          key={i}
          x={i * 240}
          y={0}
          kind={rowSeq[i]}
          zoom={1}
          quarterTurns={direction * computeTurns(i, cyNorm > 0.5 ? 1 : 0)}
          inks={inks}
          uid={`${layer.id}-${i}`}
        />
      ))}
    </svg>
  );
};

/**
 * 2. `poster_title`: Fearless full-grid Chinese & condensed English editorial typography with masked baseline reveal.
 */
const PosterTitleLayer: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  cxNorm,
  layerColor,
  layerTextColor,
  inks,
}) => {
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const rawTitle = resolveLayerText(layer, scene.slots, "TITLE");
  const lines = rawTitle
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  const safeLines = lines.length > 0 ? lines : [rawTitle];
  const subText = resolveLayerSub(layer, scene.slots);

  const fontPx = layer.fontPx ?? 136;
  const subPx = Math.max(24, Math.round(fontPx * 0.28));
  const align =
    cxNorm < 0.44 ? "flex-start" : cxNorm > 0.56 ? "flex-end" : "center";
  const textAlign =
    cxNorm < 0.44 ? "left" : cxNorm > 0.56 ? "right" : "center";

  const mainTextColor = layerTextColor ?? layerColor;
  const eyebrowColor =
    layerTextColor !== undefined ? layerColor : inks.blue === inks.bg ? inks.yellow : inks.blue;
  const showEditorialRule = layer.shape === "rounded";
  const ruleProg = outCubic(0.35, 1.15, localSec);
  const subProg = outCubic(0.02, 0.45, localSec);
  const blinkCursor =
    showEditorialRule && (localSec < 1.35 || (localSec * 1.8) % 1 < 0.56);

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
      }}
    >
      {subText && (
        <div
          style={{
            overflow: "hidden",
            marginBottom: Math.round(fontPx * 0.14),
            display: "flex",
            alignItems: "center",
            gap: 14,
          }}
        >
          {layer.icon && (
            <svg
              viewBox="0 0 150 80"
              style={{
                height: Math.round(subPx * 0.92),
                width: Math.round(subPx * 1.72),
                flexShrink: 0,
              }}
            >
              <BauhausMarkSvg
                scale={1}
                color={inks.fg}
                tricolor={layer.icon === "sparkles"}
                inks={inks}
              />
            </svg>
          )}
          <div
            style={{
              fontFamily: hasCjk(subText) ? BAUHAUS_ZH_FONT : BAUHAUS_MONO_FONT,
              fontSize: subPx,
              fontWeight: 700,
              color: eyebrowColor,
              letterSpacing: hasCjk(subText) ? "0.06em" : "0.08em",
              lineHeight: 1.2,
              transform: `translateY(${((1 - subProg) * 105).toFixed(1)}%)`,
            }}
          >
            {subText}
          </div>
        </div>
      )}

      {safeLines.map((ln, idx) => {
        const cjk = hasCjk(ln);
        const lineProg = outCubic(0.06 + idx * 0.16, 0.54 + idx * 0.16, localSec);
        const isLastLine = idx === safeLines.length - 1;
        return (
          <div
            key={idx}
            style={{
              overflow: "hidden",
              paddingBottom: Math.round(fontPx * 0.06),
              display: "flex",
              alignItems: "center",
            }}
          >
            <div
              style={{
                fontFamily: cjk ? BAUHAUS_ZH_FONT : BAUHAUS_COND_FONT,
                fontSize: fontPx,
                fontWeight: cjk ? 700 : 900,
                lineHeight: 1.08,
                letterSpacing: cjk ? "-0.04em" : "-0.03em",
                color: mainTextColor,
                whiteSpace: "nowrap",
                transform: `translateY(${((1 - lineProg) * 112).toFixed(1)}%)`,
                display: "flex",
                alignItems: "center",
              }}
            >
              <span>{ln}</span>
              {isLastLine && blinkCursor && (
                <span
                  style={{
                    display: "inline-block",
                    width: Math.max(10, Math.round(fontPx * 0.085)),
                    height: Math.round(fontPx * 0.94),
                    backgroundColor: inks.red,
                    marginLeft: Math.round(fontPx * 0.08),
                  }}
                />
              )}
            </div>
          </div>
        );
      })}

      {showEditorialRule && (
        <div
          style={{
            marginTop: Math.round(fontPx * 0.16),
            width: "100%",
            maxWidth: 620,
            height: 44,
            display: "flex",
            alignItems: "center",
          }}
        >
          <svg
            viewBox="0 0 640 48"
            style={{ width: "100%", height: "100%", overflow: "visible" }}
          >
            <rect
              x={0}
              y={20}
              width={520 * ruleProg}
              height={9}
              fill={inks.fg}
            />
            <circle cx={520 * ruleProg} cy={24.5} r={17} fill={inks.red} />
            {ruleProg > 0.04 && (
              <BauhausArrowSvg
                x={556}
                y={24.5}
                scale={0.85 * ruleProg}
                color={inks.fg}
                angle={0}
              />
            )}
          </svg>
        </div>
      )}
    </div>
  );
};

/**
 * 3. `viewfinder`: Circular architectural lens framing live Bauhaus vector illustration or kinetic geometry.
 */
const ViewfinderLayer: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  inks,
}) => {
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const lensClipId = `bh-vf-clip-${layer.id}`;
  const ringRot = -32 * qEase(0, 0.9, localSec) - localSec * 6;
  const arcSweep = 305 * outCubic(0.03, 0.78, localSec);
  const rArc = 450;
  const circumference = 2 * Math.PI * rArc;
  const dashLen = (arcSweep / 360) * circumference;
  const mode = layer.icon ?? "train";
  const labelText = resolveLayerText(layer, scene.slots, "") || undefined;

  return (
    <svg
      viewBox="0 0 920 920"
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}
    >
      <defs>
        <clipPath id={lensClipId}>
          <circle cx={460} cy={460} r={416} />
        </clipPath>
      </defs>

      {/* Rotating outer calibration arc & orbiting vermilion dot */}
      <g transform={`translate(460, 460) rotate(${ringRot.toFixed(2)})`}>
        <circle
          cx={0}
          cy={0}
          r={rArc}
          fill="none"
          stroke={inks.fg}
          strokeWidth={4}
          strokeDasharray={`${dashLen.toFixed(1)} ${circumference.toFixed(1)}`}
          transform="rotate(-106)"
        />
        <circle cx={0} cy={-rArc} r={16} fill={inks.red} />
      </g>

      {/* Circular clipped vector stage */}
      <g clipPath={`url(#${lensClipId})`}>
        <circle cx={460} cy={460} r={416} fill={inks.paper} />

        {(mode === "train" || mode === "building" || mode === "sun") && (
          <g transform="translate(460, 460) scale(1.08) translate(-1515, -685)">
            <BauhausSkylineGroup
              timeSec={2 + 0.62 * localSec}
              reveal={1}
              inks={inks}
              uid={`vf-${layer.id}`}
            />
            <BauhausTrainGroup
              x={860 + 245 * localSec}
              y={754}
              scale={1.12}
              inks={inks}
            />
          </g>
        )}

        {(mode === "compass" ||
          mode === "layers" ||
          mode === "cpu" ||
          mode === "sparkles" ||
          mode === "zap") && (
          <g transform="translate(460, 460)">
            <rect x={-420} y={-420} width={840} height={840} fill={inks.blue} />
            <circle cx={150} cy={-140} r={240} fill={inks.yellow} />
            <g transform={`rotate(${(localSec * 36).toFixed(1)})`}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <rect
                  key={i}
                  x={-320}
                  y={-22}
                  width={640}
                  height={44}
                  fill={inks.paper}
                  transform={`rotate(${i * 30})`}
                />
              ))}
            </g>
            <circle cx={0} cy={0} r={210} fill={inks.ink} />
            <circle cx={0} cy={0} r={148} fill={inks.red} />
            <g transform={`rotate(${(-localSec * 54).toFixed(1)})`}>
              <polygon points="-96,-26 96,-26 96,26 -96,26" fill={inks.paper} />
              <polygon points="-26,-96 26,-96 26,96 -26,96" fill={inks.paper} />
            </g>
            <circle cx={0} cy={0} r={48} fill={inks.yellow} />
          </g>
        )}

        {(mode === "bar_chart" ||
          mode === "trending_up" ||
          mode === "activity" ||
          mode === "globe") && (
          <g transform="translate(460, 460)">
            <rect x={-420} y={-420} width={840} height={840} fill={inks.ink} />
            <circle cx={140} cy={-150} r={175} fill={inks.red} />
            {[0, 1, 2, 3, 4].map((i) => {
              const barH =
                (170 + i * 86) * outCubic(0.05 + i * 0.1, 0.7 + i * 0.1, localSec);
              const bx = -290 + i * 122;
              const cols = [
                inks.paper,
                inks.blue,
                inks.yellow,
                inks.paper,
                inks.red,
              ];
              return (
                <rect
                  key={i}
                  x={bx}
                  y={320 - barH}
                  width={94}
                  height={barH + 120}
                  fill={cols[i]}
                />
              );
            })}
            <BauhausArrowSvg
              x={-220}
              y={-180}
              scale={2.4}
              color={inks.yellow}
              angle={-35}
            />
          </g>
        )}

        <circle
          cx={460}
          cy={460}
          r={414}
          fill="none"
          stroke={inks.ink}
          strokeWidth={6}
        />
      </g>

      {labelText && (
        <g transform="translate(460, 868)">
          <rect x={-170} y={-28} width={340} height={54} rx={27} fill={inks.ink} />
          <text
            x={0}
            y={9}
            textAnchor="middle"
            fill={inks.paper}
            fontFamily={hasCjk(labelText) ? BAUHAUS_ZH_FONT : BAUHAUS_MONO_FONT}
            fontSize={26}
            fontWeight={700}
          >
            {labelText}
          </text>
        </g>
      )}
    </svg>
  );
};

/**
 * 4. `track_lanes`: 3-row color-blocked Bauhaus layer decomposition table (`01 / 02 / 03` + live vector previews).
 */
const TrackLanesLayer: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  inks,
}) => {
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const rawNames = resolveLayerText(layer, scene.slots, "SKYLINE|HEADLINE|EXPRESS");
  const parts = rawNames
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  const names = [
    parts[0] ?? "Background",
    parts[1] ?? "Headline",
    parts[2] ?? "Subject",
  ];
  const bannerCopy = resolveLayerSub(layer, scene.slots, "MOVE WITH THE CITY") ?? "MOVE WITH THE CITY";
  const leftCols = [inks.yellow, inks.paper, inks.red];

  return (
    <svg
      viewBox="0 0 1736 742"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      {[0, 1, 2].map((i) => {
        const y = i * 254;
        const p = outCubic(0.06 + i * 0.24, 0.62 + i * 0.24, localSec);
        const rowClipId = `bh-lane-row-${layer.id}-${i}`;
        const prevClipId = `bh-lane-prev-${layer.id}-${i}`;
        const stripeClipId = `bh-lane-str-${layer.id}-${i}`;

        return (
          <g key={i}>
            <defs>
              <clipPath id={rowClipId}>
                <rect x={0} y={y} width={1736 * p} height={234} />
              </clipPath>
              <clipPath id={prevClipId}>
                <rect x={421} y={y} width={1315} height={234} />
              </clipPath>
              {i === 2 && (
                <clipPath id={stripeClipId}>
                  <rect x={421} y={y + 202} width={1315} height={32} />
                </clipPath>
              )}
            </defs>

            <g clipPath={`url(#${rowClipId})`}>
              {/* Left index & bold track title block */}
              <rect x={0} y={y} width={405} height={234} fill={leftCols[i]} />
              <text
                x={34}
                y={y + 72}
                fill={inks.ink}
                fontFamily={BAUHAUS_MONO_FONT}
                fontSize={35}
                fontWeight={700}
              >
                {`0${i + 1}`}
              </text>
              <text
                x={32}
                y={y + 188}
                fill={inks.ink}
                fontFamily={hasCjk(names[i]) ? BAUHAUS_ZH_FONT : BAUHAUS_DISPLAY_FONT}
                fontSize={hasCjk(names[i]) ? 78 : 56}
                fontWeight={700}
                letterSpacing="-0.03em"
              >
                {names[i]}
              </text>
              <BauhausArrowSvg
                x={296}
                y={y + 168}
                scale={0.78}
                color={inks.ink}
                angle={0}
              />

              {/* Right live animated vector preview strip */}
              <g clipPath={`url(#${prevClipId})`}>
                {i === 0 && (
                  <>
                    <rect x={421} y={y} width={1315} height={234} fill={inks.paper} />
                    <g transform={`translate(421, ${y - 337}) scale(0.69)`}>
                      <BauhausSkylineGroup
                        timeSec={1.2 + 0.65 * localSec}
                        reveal={1}
                        inks={inks}
                        uid={`tl0-${layer.id}`}
                      />
                    </g>
                  </>
                )}

                {i === 1 && (
                  <>
                    <rect x={421} y={y} width={1315} height={234} fill={inks.blue} />
                    <text
                      x={1078 + 150 * (1 - outCubic(0.35, 1.15, localSec))}
                      y={y + 162}
                      textAnchor="middle"
                      fill={inks.paper}
                      fontFamily={
                        hasCjk(bannerCopy) ? BAUHAUS_ZH_FONT : BAUHAUS_COND_FONT
                      }
                      fontSize={hasCjk(bannerCopy) ? 104 : 114}
                      fontWeight={900}
                      letterSpacing="-0.02em"
                    >
                      {bannerCopy}
                    </text>
                  </>
                )}

                {i === 2 && (
                  <>
                    <rect x={421} y={y} width={1315} height={234} fill={inks.yellow} />
                    <rect x={421} y={y + 185} width={1315} height={7} fill={inks.ink} />
                    <g clipPath={`url(#${stripeClipId})`}>
                      {Array.from({ length: 24 }, (_, k) => {
                        const off = -((localSec * 140) % 74);
                        const sx = 360 + off + k * 74;
                        return (
                          <polygon
                            key={k}
                            points={`${sx},${y + 234} ${sx + 34},${y + 234} ${sx + 66},${y + 202} ${sx + 32},${y + 202}`}
                            fill={inks.ink}
                          />
                        );
                      })}
                    </g>
                    <BauhausTrainGroup
                      x={
                        lerp(340, 1175, outCubic(0.45, 2.2, localSec)) +
                        80 * ease(2.2, 3.6, localSec)
                      }
                      y={y + 107}
                      scale={1.05}
                      inks={inks}
                    />
                  </>
                )}
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
};

/**
 * 5. `stopwatch_dial`: 60-tick mechanical Bauhaus stopwatch dial with sweeping vermilion arc & drum flip numerals.
 */
const StopwatchDialLayer: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  inks,
}) => {
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const fromNum = layer.data && layer.data.length >= 1 ? layer.data[0] : 6;
  const toNum =
    layer.data && layer.data.length >= 2
      ? layer.data[1]
      : layer.val !== undefined
        ? layer.val
        : 4;

  const zoomIn = outCubic(0, 0.36, localSec);
  const theta =
    180 * ease(0.08, 0.95, localSec) + 60 * ease(0.95, 1.55, localSec);
  const rArc = 352;
  const circ = 2 * Math.PI * rArc;
  const arcLen = (theta / 360) * circ;
  const drumW = 1 - qEase(0.68, 1.08, localSec);
  const drumClipId = `bh-dial-drum-${layer.id}`;
  const unitLabel = resolveLayerText(layer, scene.slots, "") || undefined;

  return (
    <svg
      viewBox="-440 -440 880 880"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <clipPath id={drumClipId}>
          <rect x={-230} y={-215} width={460} height={430} />
        </clipPath>
      </defs>

      <g transform={`scale(${Math.max(0.01, zoomIn).toFixed(4)})`}>
        <circle cx={0} cy={0} r={434} fill={inks.ink} />
        <circle cx={0} cy={0} r={408} fill={inks.paper} />

        {/* Sweeping 74px vermilion progress ring */}
        <circle
          cx={0}
          cy={0}
          r={rArc}
          fill="none"
          stroke={inks.red}
          strokeWidth={74}
          strokeDasharray={`${arcLen.toFixed(1)} ${circ.toFixed(1)}`}
          transform="rotate(-90)"
        />

        {/* 60 radial minute & 5-minute mechanical dial ticks */}
        {Array.from({ length: 60 }, (_, i) => {
          const major = i % 5 === 0;
          return (
            <rect
              key={i}
              x={major ? -5 : -2}
              y={-391}
              width={major ? 10 : 4}
              height={major ? 62 : 22}
              fill={inks.ink}
              transform={`rotate(${i * 6})`}
            />
          );
        })}

        {/* Vertical drum flip counter */}
        <g clipPath={`url(#${drumClipId})`}>
          <text
            x={0}
            y={132 - (1 - drumW) * 440}
            textAnchor="middle"
            fill={inks.ink}
            fontFamily={BAUHAUS_DISPLAY_FONT}
            fontSize={372}
            fontWeight={800}
            letterSpacing="-0.05em"
          >
            {fromNum}
          </text>
          <text
            x={0}
            y={132 + drumW * 440}
            textAnchor="middle"
            fill={inks.ink}
            fontFamily={BAUHAUS_DISPLAY_FONT}
            fontSize={372}
            fontWeight={800}
            letterSpacing="-0.05em"
          >
            {toNum}
          </text>
        </g>

        {unitLabel ? (
          <text
            x={0}
            y={266}
            textAnchor="middle"
            fill={inks.red}
            fontFamily={hasCjk(unitLabel) ? BAUHAUS_ZH_FONT : BAUHAUS_MONO_FONT}
            fontSize={36}
            fontWeight={700}
          >
            {unitLabel}
          </text>
        ) : (
          <circle cx={0} cy={250} r={19} fill={inks.red} />
        )}
      </g>
    </svg>
  );
};

/**
 * 6. `timeline_editor`: Interactive Bauhaus NLE duration-compression timeline + live mini-preview monitor.
 */
const TimelineEditorLayer: React.FC<
  BauhausLayerAdapterProps & { inks: BauhausInks }
> = ({ layer, scene, frame, inks }) => {
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const totalSec = Math.max(1.5, (layer.show[1] - layer.show[0]) / Math.max(1, scene.fps));
  const startFrames = layer.data && layer.data.length >= 1 ? layer.data[0] : 180;
  const endFrames = layer.data && layer.data.length >= 2 ? layer.data[1] : 120;

  const dragStart = Math.min(1.1, totalSec * 0.24);
  const dragEnd = Math.min(totalSec - 0.5, Math.max(dragStart + 1.1, totalSec * 0.72));
  const drag = ease(dragStart, dragEnd, localSec);
  const curFrames = Math.round(lerp(startFrames, endFrames, drag));
  const curSec = curFrames / 30;
  const maxSec = Math.max(6, Math.ceil(Math.max(startFrames, endFrames) / 30));

  const titleText = resolveLayerText(layer, scene.slots, "RE-CHOREOGRAPH DURATION");
  const rawTracks = resolveLayerSub(layer, scene.slots, "Skyline|Headline|Express") ?? "Skyline|Headline|Express";
  const tParts = rawTracks
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  const trackNames = [
    tParts[0] ?? "城市",
    tParts[1] ?? "标题",
    tParts[2] ?? "列车",
  ];

  const trackStartX = 244;
  const pxPerSec = 1380 / maxSec;
  const curEndX = trackStartX + curSec * pxPerSec;
  const trackColors = [inks.blue, inks.yellow, inks.red];
  const trackRatios = [0, 0.1, 42 / 180];
  const handleVis = outCubic(0.35, 0.75, localSec);
  const cursorApproach = outCubic(0.45, dragStart, localSec);
  const cursorLeave = ease(dragEnd + 0.08, dragEnd + 0.55, localSec);
  const previewClipId = `bh-tle-prev-${layer.id}`;

  return (
    <svg
      viewBox="0 0 1712 910"
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}
    >
      <defs>
        <clipPath id={previewClipId}>
          <rect x={956} y={16} width={740} height={416} />
        </clipPath>
      </defs>

      {/* Top-left header & giant live seconds/frames readout */}
      <text
        x={8}
        y={84}
        fill={inks.fg}
        fontFamily={hasCjk(titleText) ? BAUHAUS_ZH_FONT : BAUHAUS_DISPLAY_FONT}
        fontSize={74}
        fontWeight={700}
        letterSpacing="-0.03em"
      >
        {titleText}
      </text>
      <text
        x={0}
        y={326}
        fill={inks.blue === inks.bg ? inks.yellow : inks.blue}
        fontFamily={BAUHAUS_DISPLAY_FONT}
        fontSize={232}
        fontWeight={800}
        letterSpacing="-0.04em"
      >
        {curSec.toFixed(2)}
      </text>
      <text
        x={502}
        y={318}
        fill={inks.blue === inks.bg ? inks.yellow : inks.blue}
        fontFamily={BAUHAUS_ZH_FONT}
        fontSize={68}
        fontWeight={700}
      >
        秒
      </text>
      <text
        x={10}
        y={412}
        fill={inks.fg}
        fontFamily={BAUHAUS_ZH_FONT}
        fontSize={48}
        fontWeight={700}
      >
        {`${curFrames} 帧  ·  约束实时满足`}
      </text>

      {/* Top-right live 16:9 Bauhaus mini-monitor */}
      <rect x={946} y={6} width={760} height={436} fill={inks.ink} />
      <g clipPath={`url(#${previewClipId})`}>
        <g transform="translate(956, 16) scale(0.3854)">
          <rect x={0} y={0} width={1920} height={1080} fill={inks.paper} />
          <BauhausSkylineGroup
            timeSec={1.2 + localSec * 0.55}
            reveal={1}
            inks={inks}
            uid={`tle-sky-${layer.id}`}
          />
          <text
            x={960}
            y={246}
            textAnchor="middle"
            fill={inks.ink}
            fontFamily={BAUHAUS_COND_FONT}
            fontSize={182}
            fontWeight={900}
            letterSpacing="-0.02em"
          >
            MOVE WITH THE CITY
          </text>
          <BauhausTrainGroup
            x={lerp(240, 1680, norm(0, totalSec, localSec))}
            y={754}
            scale={1}
            inks={inks}
          />
        </g>
      </g>

      {/* Horizontal divider & quarter-second tick ruler */}
      <rect x={4} y={482} width={1704} height={4} fill={inks.fg} />
      {Array.from({ length: maxSec * 4 + 1 }, (_, i) => {
        const x = trackStartX + i * (pxPerSec / 4);
        const major = i % 4 === 0;
        return (
          <g key={i}>
            <rect
              x={x}
              y={534}
              width={major ? 4 : 2}
              height={major ? 34 : 14}
              fill={inks.fg}
            />
            {major && (
              <text
                x={x + 4}
                y={522}
                textAnchor="middle"
                fill={inks.fg}
                fontFamily={BAUHAUS_MONO_FONT}
                fontSize={25}
                fontWeight={700}
              >
                {`${i / 4}s`}
              </text>
            )}
          </g>
        );
      })}

      {/* 3 Color-blocked NLE tracks with diamond keyframes */}
      {[0, 1, 2].map((i) => {
        const yo = 592 + 108 * i;
        const beginFrame = Math.round(curFrames * trackRatios[i]);
        const stX = trackStartX + (beginFrame / 30) * pxPerSec;
        const grow = outCubic(0.06 + 0.12 * i, 0.56 + 0.12 * i, localSec);
        const barW = Math.max(0, (curEndX - stX) * grow);
        const barInk = i === 0 ? inks.paper : inks.ink;
        const barClipId = `bh-tle-bar-${layer.id}-${i}`;

        return (
          <g key={i}>
            <defs>
              <clipPath id={barClipId}>
                <rect x={stX} y={yo} width={barW} height={90} />
              </clipPath>
            </defs>
            <text
              x={12}
              y={yo + 62}
              fill={inks.fg}
              fontFamily={
                hasCjk(trackNames[i]) ? BAUHAUS_ZH_FONT : BAUHAUS_DISPLAY_FONT
              }
              fontSize={46}
              fontWeight={700}
            >
              {trackNames[i]}
            </text>
            <rect
              x={trackStartX}
              y={yo}
              width={maxSec * pxPerSec}
              height={90}
              fill="rgba(17, 20, 26, 0.11)"
            />
            <g clipPath={`url(#${barClipId})`}>
              <rect
                x={stX}
                y={yo}
                width={Math.max(1, curEndX - stX)}
                height={90}
                fill={trackColors[i]}
              />
              {[stX + 40, curEndX - 40].map((kx, ki) => (
                <rect
                  key={ki}
                  x={-12}
                  y={-12}
                  width={24}
                  height={24}
                  fill={barInk}
                  transform={`translate(${kx}, ${yo + 45}) rotate(45)`}
                />
              ))}
              <text
                x={stX + 82}
                y={yo + 56}
                fill={barInk}
                fontFamily={BAUHAUS_MONO_FONT}
                fontSize={31}
                fontWeight={700}
              >
                {`${beginFrame} – ${curFrames}`}
              </text>
            </g>
          </g>
        );
      })}

      {/* Vertical trim scrubber handle */}
      {handleVis > 0.01 && (
        <g>
          <rect
            x={curEndX - 4}
            y={536}
            width={8}
            height={368 * handleVis}
            fill={inks.ink}
          />
          <rect
            x={curEndX - 24}
            y={538}
            width={48}
            height={72 * handleVis}
            rx={10}
            fill={inks.ink}
          />
          <rect
            x={curEndX - 8}
            y={550}
            width={5}
            height={42 * handleVis}
            fill={inks.paper}
          />
          <rect
            x={curEndX + 3}
            y={550}
            width={5}
            height={42 * handleVis}
            fill={inks.paper}
          />
        </g>
      )}

      {/* Vector mouse pointer grabbing & compressing the handle */}
      {localSec > 0.45 && localSec < dragEnd + 0.55 && (
        <g
          transform={`translate(${curEndX + 160 * (1 - cursorApproach) + 180 * cursorLeave}, ${580 + 260 * (1 - cursorApproach) + 260 * cursorLeave}) scale(${0.94 - 0.14 * (ease(dragStart - 0.1, dragStart, localSec) - ease(dragEnd, dragEnd + 0.12, localSec))}) rotate(-12)`}
        >
          <polygon
            points="0,0 9,88 31,68 51,106 72,94 51,56 83,53"
            fill={inks.paper}
            stroke={inks.ink}
            strokeWidth={12}
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
};

/**
 * 7. `filmstrip_stats`: Scrolling 35mm perforated filmstrip + dual giant Bauhaus frame verification counters.
 */
const FilmstripStatsLayer: React.FC<
  BauhausLayerAdapterProps & { inks: BauhausInks }
> = ({ layer, scene, frame, inks }) => {
  const localSec = Math.max(0, frame - layer.show[0]) / Math.max(1, scene.fps);
  const totalSec = Math.max(1.5, (layer.show[1] - layer.show[0]) / Math.max(1, scene.fps));

  const rawHeader = resolveLayerText(
    layer,
    scene.slots,
    "FRAME VERIFICATION|120 FRAMES / 30 FPS"
  );
  const hParts = rawHeader.split("|").map((s) => s.trim());
  const headerTitle = hParts[0] || "FRAME VERIFICATION";
  const headerMeta = hParts[1] || `${scene.frames} FRAMES   /   ${scene.fps} FPS`;

  const rawLabels =
    resolveLayerSub(layer, scene.slots, "READABLE HOLD|COLLISION FRAMES") ??
    "READABLE HOLD|COLLISION FRAMES";
  const lParts = rawLabels.split("|").map((s) => s.trim());
  const labelLeft = lParts[0] || "标题稳定可读";
  const labelRight = lParts[1] || "图层碰撞重叠";

  const valLeft = layer.data && layer.data.length >= 1 ? layer.data[0] : 92;
  const valRight = layer.data && layer.data.length >= 2 ? layer.data[1] : 0;

  const stripOffset = localSec * 108;
  const mod320 = ((stripOffset % 320) + 320) % 320;
  const mod32 = ((stripOffset % 32) + 32) % 32;
  const ruleProg = outCubic(0.1, 0.85, localSec);
  const scanProg = norm(0.12, totalSec * 0.88, localSec);
  const scanX = lerp(12, 1716, scanProg);
  const stripMainClipId = `bh-fs-top-${layer.id}`;

  return (
    <svg
      viewBox="0 0 1728 928"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <clipPath id={stripMainClipId}>
          <rect x={0} y={0} width={1728} height={212} />
        </clipPath>
      </defs>

      {/* Top scrolling 35mm filmstrip + perforations */}
      <g clipPath={`url(#${stripMainClipId})`}>
        {Array.from({ length: 8 }, (_, idx) => {
          const i = idx - 1;
          const x = 320 * i - mod320;
          const cellClipId = `bh-fs-cell-${layer.id}-${idx}`;
          const sampleT = 0.9 + (((11 + i + Math.floor(stripOffset / 320)) % 6) * 0.48);
          return (
            <g key={idx}>
              <defs>
                <clipPath id={cellClipId}>
                  <rect x={x + 4} y={4} width={310} height={174} />
                </clipPath>
              </defs>
              <g clipPath={`url(#${cellClipId})`}>
                <g transform={`translate(${x + 4}, 4) scale(${310 / 1920})`}>
                  <rect x={0} y={0} width={1920} height={1080} fill={inks.paper} />
                  <BauhausSkylineGroup
                    timeSec={sampleT}
                    reveal={1}
                    inks={inks}
                    uid={`fs-${layer.id}-${idx}`}
                  />
                  <BauhausTrainGroup
                    x={260 + (sampleT % 3) * 480}
                    y={754}
                    scale={1}
                    inks={inks}
                  />
                </g>
              </g>
            </g>
          );
        })}

        {Array.from({ length: 58 }, (_, j) => (
          <rect
            key={j}
            x={32 * j - mod32}
            y={192}
            width={16}
            height={11}
            fill={inks.fg}
          />
        ))}
      </g>

      {/* Editorial inspection header */}
      <text
        x={8}
        y={332}
        fill={inks.fg}
        fontFamily={hasCjk(headerTitle) ? BAUHAUS_ZH_FONT : BAUHAUS_DISPLAY_FONT}
        fontSize={80}
        fontWeight={700}
        letterSpacing="-0.03em"
      >
        {headerTitle}
      </text>
      <text
        x={1720}
        y={324}
        textAnchor="end"
        fill={inks.fg}
        fontFamily={BAUHAUS_MONO_FONT}
        fontSize={32}
        fontWeight={700}
      >
        {headerMeta}
      </text>

      {/* Architectural cross-divider */}
      <rect x={8} y={382} width={1712 * ruleProg} height={4} fill={inks.fg} />
      <rect
        x={862}
        y={382}
        width={4}
        height={478 * ease(0.25, 0.95, localSec)}
        fill={inks.fg}
      />

      {/* Dual giant Bauhaus verification counters */}
      {[0, 1].map((colIdx) => {
        const baseX = colIdx === 0 ? 12 : 916;
        const lbl = colIdx === 0 ? labelLeft : labelRight;
        const numVal = colIdx === 0 ? valLeft : valRight;
        const numColor = colIdx === 0 ? inks.fg : inks.yellow;
        const lblProg = outCubic(0.28 + colIdx * 0.25, 0.8 + colIdx * 0.25, localSec);
        const numProg = outCubic(0.38 + colIdx * 0.28, 0.98 + colIdx * 0.28, localSec);
        const numClipId = `bh-fs-num-${layer.id}-${colIdx}`;

        return (
          <g key={colIdx}>
            <defs>
              <clipPath id={numClipId}>
                <rect x={baseX - 10} y={505} width={795} height={370} />
              </clipPath>
            </defs>
            <text
              x={baseX}
              y={488}
              fill={inks.fg}
              fillOpacity={lblProg}
              fontFamily={hasCjk(lbl) ? BAUHAUS_ZH_FONT : BAUHAUS_DISPLAY_FONT}
              fontSize={52}
              fontWeight={700}
            >
              {lbl}
            </text>
            <g clipPath={`url(#${numClipId})`}>
              <text
                x={baseX}
                y={836 + 350 * (1 - numProg)}
                fill={numColor}
                fontFamily={BAUHAUS_DISPLAY_FONT}
                fontSize={348}
                fontWeight={800}
                letterSpacing="-0.05em"
              >
                {numVal}
                <tspan
                  dx={26}
                  dy={-10}
                  fontFamily={BAUHAUS_ZH_FONT}
                  fontSize={76}
                  fontWeight={700}
                  letterSpacing="0em"
                >
                  帧
                </tspan>
              </text>
            </g>
          </g>
        );
      })}

      {/* Bottom vermilion frame-scanner bar */}
      <rect x={12} y={904} width={1704} height={7} fill={inks.fg} />
      <rect x={12} y={904} width={Math.max(0, scanX - 12)} height={7} fill={inks.red} />
      <circle cx={scanX} cy={907.5} r={14} fill={inks.red} />
    </svg>
  );
};

const BauhausMetricCard: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  inks,
}) => {
  const fps = Math.max(1, scene.fps);
  const localSec = Math.max(0, frame - layer.show[0]) / fps;
  const beatIdx = Math.floor((frame / fps) * 2);
  const beatPhase = ((frame / fps) * 2) % 1;
  const beatPulse = Math.exp(-beatPhase * 5.5);

  const targetVal =
    layer.data && layer.data.length >= 2
      ? layer.data[layer.data.length - 1]
      : layer.val !== undefined
        ? layer.val
        : 98;
  const countP = outCubic(0.05, 0.72, localSec);
  const curVal = Math.round(lerp(0, targetVal, countP));

  const rawTxt = resolveLayerText(layer, scene.slots, "").trim();
  const cleanAffix = rawTxt
    .replace(/\|/g, "")
    .replace(new RegExp(`^${targetVal}\\s*`), "")
    .replace(/^([%xXtTsShHmMgGkK])\1+$/, "$1")
    .trim();
  const affix = cleanAffix.length <= 6 ? cleanAffix : "";
  const label =
    resolveLayerSub(layer, scene.slots) ??
    (cleanAffix.length > 6 ? cleanAffix : "CONSTRUCTIVIST METRIC");

  const headerBg =
    layer.color === 3 ? inks.red : layer.color === 4 ? inks.yellow : inks.blue;
  const headerFg = headerBg === inks.yellow ? inks.ink : inks.paper;
  const cardBg = inks.bg === inks.ink ? "#181C24" : inks.paper;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: cardBg,
        border: `4px solid ${inks.fg}`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        boxShadow: `8px 8px 0px ${inks.fg}`,
      }}
    >
      {/* Bauhaus primary-color structural header strip */}
      <div
        style={{
          backgroundColor: headerBg,
          borderBottom: `4px solid ${inks.fg}`,
          padding: "10px 18px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <span
          style={{
            fontFamily: hasCjk(label) ? BAUHAUS_ZH_FONT : BAUHAUS_MONO_FONT,
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: "0.08em",
            color: headerFg,
            textTransform: "uppercase",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {label}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <span
            style={{
              width: 12,
              height: 12,
              backgroundColor: headerFg,
              display: "inline-block",
              transform: `rotate(${beatIdx * 45}deg) scale(${(1 + 0.22 * beatPulse).toFixed(2)})`,
            }}
          />
          <span
            style={{
              fontFamily: BAUHAUS_MONO_FONT,
              fontSize: 13,
              fontWeight: 800,
              color: headerFg,
            }}
          >
            B{(beatIdx % 4) + 1}
          </span>
        </div>
      </div>

      {/* High-contrast giant geometric numeral */}
      <div
        style={{
          padding: "8px 22px",
          display: "flex",
          alignItems: "baseline",
          gap: 8,
        }}
      >
        <span
          style={{
            fontFamily: BAUHAUS_DISPLAY_FONT,
            fontSize: Math.min(138, Math.max(68, layer.fontPx ?? 116)),
            fontWeight: 900,
            lineHeight: 0.92,
            letterSpacing: "-0.05em",
            color: inks.fg,
          }}
        >
          {curVal}
        </span>
        {affix && (
          <span
            style={{
              fontFamily: BAUHAUS_DISPLAY_FONT,
              fontSize: Math.min(54, Math.max(28, Math.round((layer.fontPx ?? 116) * 0.42))),
              fontWeight: 800,
              color: inks.red,
            }}
          >
            {affix}
          </span>
        )}
      </div>

      {/* Continuous 120 BPM caliper scan gauge */}
      <div
        style={{
          borderTop: `4px solid ${inks.fg}`,
          height: 22,
          backgroundColor: inks.bg,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.min(100, Math.max(18, (targetVal <= 100 ? targetVal : 88) * countP)).toFixed(1)}%`,
            backgroundColor: inks.yellow,
            borderRight: `4px solid ${inks.fg}`,
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${(((localSec * 38) % 100)).toFixed(1)}%`,
            width: 6,
            backgroundColor: inks.red,
          }}
        />
      </div>
    </div>
  );
};

const BauhausChartCard: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  inks,
}) => {
  const fps = Math.max(1, scene.fps);
  const localSec = Math.max(0, frame - layer.show[0]) / fps;
  const rawVals =
    layer.data && layer.data.length >= 2 ? layer.data : [42, 64, 82, 98];
  const vals = rawVals.map((v) => (v > 0 && v < 2 ? Math.round(v * 100) : Math.round(v)));
  const maxV = Math.max(1, ...vals);
  const peakIdx = vals.indexOf(Math.max(...vals));
  const rawLabels = resolveLayerText(layer, scene.slots, "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  const labels =
    rawLabels.length >= vals.length
      ? rawLabels.slice(0, vals.length)
      : vals.map((_, i) => rawLabels[i] ?? `0${i + 1}`);
  const header =
    resolveLayerSub(layer, scene.slots) ?? "CONSTRUCTIVIST BENCHMARK";
  const activeBeatCol = Math.floor(localSec * 2) % vals.length;
  const barPalette = [inks.blue, inks.yellow, inks.fg, inks.red];
  const cardBg = inks.bg === inks.ink ? "#181C24" : inks.paper;

  return (
    <svg
      viewBox="0 0 880 500"
      style={{
        width: "100%",
        height: "100%",
        display: "block",
        backgroundColor: cardBg,
        border: `4px solid ${inks.fg}`,
        boxSizing: "border-box",
        boxShadow: `8px 8px 0px ${inks.fg}`,
      }}
    >
      <rect x={0} y={0} width={880} height={54} fill={inks.fg} />
      <text
        x={22}
        y={35}
        fill={inks.paper}
        fontFamily={hasCjk(header) ? BAUHAUS_ZH_FONT : BAUHAUS_MONO_FONT}
        fontSize={20}
        fontWeight={800}
        letterSpacing="0.08em"
      >
        {header.toUpperCase()}
      </text>
      <circle cx={844} cy={27} r={9} fill={inks.yellow} />

      {/* Horizontal Bauhaus module grid lines */}
      {[140, 235, 330].map((gy) => (
        <line
          key={gy}
          x1={24}
          y1={gy}
          x2={856}
          y2={gy}
          stroke={inks.fg}
          strokeOpacity={0.16}
          strokeWidth={2}
          strokeDasharray="6 6"
        />
      ))}

      {vals.map((v, i) => {
        const p = outCubic(0.08 + i * 0.09, 0.56 + i * 0.09, localSec);
        const slotW = 812 / vals.length;
        const bx = 34 + i * slotW + 10;
        const bw = Math.max(40, slotW - 24);
        const bh = Math.max(18, (v / maxV) * 278 * p);
        const by = 420 - bh;
        const fillCol =
          i === peakIdx ? inks.red : barPalette[i % barPalette.length];
        const isScanned = localSec > 0.65 && i === activeBeatCol;

        return (
          <g key={i}>
            <rect
              x={bx}
              y={by}
              width={bw}
              height={bh}
              fill={fillCol}
              stroke={inks.fg}
              strokeWidth={4}
            />
            {isScanned && (
              <polygon
                points={`${bx + bw / 2 - 11},${by - 42} ${bx + bw / 2 + 11},${by - 42} ${bx + bw / 2},${by - 26}`}
                fill={inks.red}
              />
            )}
            <text
              x={bx + bw / 2}
              y={by - 10}
              textAnchor="middle"
              fill={i === peakIdx || isScanned ? inks.red : inks.fg}
              fontFamily={BAUHAUS_DISPLAY_FONT}
              fontSize={30}
              fontWeight={900}
            >
              {Math.round(v * p)}
            </text>
            <text
              x={bx + bw / 2}
              y={462}
              textAnchor="middle"
              fill={inks.fg}
              fontFamily={hasCjk(labels[i]) ? BAUHAUS_ZH_FONT : BAUHAUS_MONO_FONT}
              fontSize={19}
              fontWeight={800}
            >
              {labels[i].slice(0, 11)}
            </text>
          </g>
        );
      })}
      <line x1={24} y1={422} x2={856} y2={422} stroke={inks.fg} strokeWidth={4} />
    </svg>
  );
};

const BauhausSpecBlockCard: React.FC<BauhausLayerAdapterProps & { inks: BauhausInks }> = ({
  layer,
  scene,
  frame,
  heightPx,
  inks,
}) => {
  const fps = Math.max(1, scene.fps);
  const localSec = Math.max(0, frame - layer.show[0]) / fps;
  const raw = resolveLayerText(layer, scene.slots, "MOTIONFLOW SPEC");
  const sub = resolveLayerSub(layer, scene.slots);
  const items = raw
    .split("|")
    .map((s) => s.split("::")[0].replace("*1", "").trim())
    .filter(Boolean);
  const activeStep = Math.floor(localSec * 2) % Math.max(1, items.length);

  if (heightPx < 135 || layer.kind === "badge" || layer.kind === "pulse_pill" || layer.kind === "lower_third") {
    const tagBg = layer.color === 2 ? inks.blue : layer.color === 3 ? inks.red : inks.yellow;
    const tagFg = tagBg === inks.yellow ? inks.ink : inks.paper;
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: tagBg,
          border: `4px solid ${inks.fg}`,
          boxShadow: `5px 5px 0px ${inks.fg}`,
          boxSizing: "border-box",
          padding: "0 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, overflow: "hidden" }}>
          <span
            style={{
              width: 14,
              height: 14,
              backgroundColor: tagFg,
              display: "inline-block",
              flexShrink: 0,
              transform: `rotate(${Math.floor(localSec * 2) * 45}deg)`,
            }}
          />
          <span
            style={{
              fontFamily: hasCjk(items[0] ?? raw) ? BAUHAUS_ZH_FONT : BAUHAUS_MONO_FONT,
              fontSize: Math.min(28, Math.max(17, layer.fontPx ?? 22)),
              fontWeight: 800,
              letterSpacing: "0.06em",
              color: tagFg,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {(items[0] ?? raw).toUpperCase()}
          </span>
        </div>
        {sub && (
          <span
            style={{
              fontFamily: BAUHAUS_MONO_FONT,
              fontSize: 15,
              fontWeight: 800,
              color: tagFg,
              opacity: 0.9,
              flexShrink: 0,
            }}
          >
            {sub.toUpperCase()}
          </span>
        )}
      </div>
    );
  }

  const cells = items.length >= 2 ? items.slice(0, 4) : [raw, sub ?? "VERIFIED 0 OVERLAP"];
  const cellBgs = [inks.yellow, inks.paper, inks.blue, inks.red];
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        gridTemplateColumns: cells.length >= 3 ? "1fr 1fr" : "1fr",
        border: `4px solid ${inks.fg}`,
        boxShadow: `8px 8px 0px ${inks.fg}`,
        boxSizing: "border-box",
        backgroundColor: inks.fg,
        gap: 4,
      }}
    >
      {cells.map((item, idx) => {
        const bg = cellBgs[idx % cellBgs.length];
        const fg = bg === inks.blue || bg === inks.red ? inks.paper : inks.ink;
        const isHot = idx === activeStep;
        return (
          <div
            key={idx}
            style={{
              backgroundColor: bg,
              padding: "14px 18px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: BAUHAUS_MONO_FONT, fontSize: 15, fontWeight: 800, color: fg }}>
                0{idx + 1}
              </span>
              <span
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: isHot ? "50%" : 0,
                  backgroundColor: isHot ? (bg === inks.red ? inks.yellow : inks.red) : fg,
                }}
              />
            </div>
            <div
              style={{
                fontFamily: hasCjk(item) ? BAUHAUS_ZH_FONT : BAUHAUS_DISPLAY_FONT,
                fontSize: 26,
                fontWeight: 800,
                lineHeight: 1.12,
                color: fg,
              }}
            >
              {item}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const BauhausLayerAdapter: React.FC<BauhausLayerAdapterProps> = (props) => {
  const inks = resolveBauhausInks(props.scene.palette);

  switch (props.layer.kind) {
    case "motif_band":
      return <MotifBandLayer {...props} inks={inks} />;
    case "poster_title":
    case "title_card":
    case "text":
    case "blur_text":
    case "shimmer_text":
      return <PosterTitleLayer {...props} inks={inks} />;
    case "viewfinder":
      return <ViewfinderLayer {...props} inks={inks} />;
    case "track_lanes":
      return <TrackLanesLayer {...props} inks={inks} />;
    case "stopwatch_dial":
      return <StopwatchDialLayer {...props} inks={inks} />;
    case "timeline_editor":
      return <TimelineEditorLayer {...props} inks={inks} />;
    case "filmstrip_stats":
      return <FilmstripStatsLayer {...props} inks={inks} />;
    case "metric":
    case "stat_card":
    case "ring":
    case "pie_card":
      return <BauhausMetricCard {...props} inks={inks} />;
    case "chart":
    case "onda_chart":
    case "line_chart":
      return <BauhausChartCard {...props} inks={inks} />;
    default:
      return <BauhausSpecBlockCard {...props} inks={inks} />;
  }
};
