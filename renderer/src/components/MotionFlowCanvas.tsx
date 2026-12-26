import React from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { HOUSE_EASE } from "../onda/lib/easing";
import { ONDA_BODY_STACK, ONDA_DISPLAY_STACK, useOndaFonts } from "../onda/fonts";
import {
  DynamicGrid,
  dynamicGridSchema,
} from "../onda/registry/components/dynamic-grid/DynamicGrid";
import {
  GradientShift,
  gradientShiftSchema,
} from "../onda/registry/components/gradient-shift/GradientShift";
import {
  MeshGradient,
  meshGradientSchema,
} from "../onda/registry/components/mesh-gradient/MeshGradient";
import {
  Vignette,
  vignetteSchema,
} from "../onda/registry/components/vignette/Vignette";
import {
  aabbIntersects,
  evaluateCameraAtFrame,
  evaluateLayerAtFrame,
  PERSPECTIVE_PX,
  Z_PLANE_PX,
} from "../shared/kinematics";
import {
  FrameLayerState,
  LayerKind,
  LayerSpec,
  MotionFlowCompositionProps,
  resolveLayerSub,
  resolveLayerText,
} from "../shared/types";
import { BadgeLayer } from "./BadgeLayer";
import { ChartLayer } from "./ChartLayer";
import { IconLayer } from "./IconLayer";
import { LineLayer } from "./LineLayer";
import { MetricLayer } from "./MetricLayer";
import { OndaLayerAdapter } from "./OndaLayerAdapter";
import { ProgressRingLayer } from "./ProgressRingLayer";
import { RectLayer } from "./RectLayer";
import { SkylineLayer } from "./SkylineLayer";
import { TextLayer } from "./TextLayer";
import { TrainLayer } from "./TrainLayer";
import { BauhausLayerAdapter } from "./bauhaus/BauhausPosterLayers";
import { BAUHAUS_MONO_FONT, relativeLuminance, resolveBauhausInks } from "./bauhaus/bauhausUtils";
import {
  BlueprintBackdrop,
  InkBackdrop,
  KeynoteBackdrop,
  RisoBackdrop,
  SwissBackdrop,
} from "./styles/StyleBackdrops";
import { StyleLayerRenderer } from "./styles/StyleLayerRenderer";
import { resolveKeynoteTokens } from "./styles/styleTokens";

const CUSTOM_STYLES = new Set(["swiss", "blueprint", "keynote", "riso", "ink"]);
const LEGACY_PRIMITIVE_KINDS = new Set<LayerKind>(["icon", "rect", "line"]);
const KEYNOTE_NATIVE_ONDA = new Set<LayerKind>([
  "bento_grid",
  "code_block",
  "spotlight_card",
  "lower_third",
  "node_graph",
  "terminal",
  "code_diff",
  "studio_window",
  "progress_steps",
  "pie_card",
  "cursor",
  "pulse_pill",
  "callout",
  "line_chart",
]);

const BAUHAUS_KINDS = new Set<LayerKind>([
  "motif_band",
  "poster_title",
  "viewfinder",
  "track_lanes",
  "stopwatch_dial",
  "timeline_editor",
  "filmstrip_stats",
]);

const NARRATIVE_V5_KINDS = new Set<LayerKind>([
  "kinetic_flip",
  "process_flow",
  "layer_explode",
  "split_vs",
  "handscroll_stage",
]);

const ONDA_KINDS = new Set<LayerKind>([
  "title_card",
  "stat_card",
  "blur_text",
  "pulse_pill",
  "onda_chart",
  "bento_grid",
  "code_block",
  "spotlight_card",
  "lower_third",
  "node_graph",
  "line_chart",
  "terminal",
  "code_diff",
  "studio_window",
  "progress_steps",
  "pie_card",
  "cursor",
  "callout",
  "shimmer_text",
]);

function resolveColor(palette: string[], index: number | undefined, fallback: string): string {
  if (index === undefined || index < 0 || index >= palette.length) {
    return fallback;
  }
  return palette[index];
}

export const MotionFlowCanvas: React.FC<MotionFlowCompositionProps> = ({
  scene,
  showDebugOverlay = false,
}) => {
  useOndaFonts();
  const frame = useCurrentFrame();
  const [W, H] = scene.size;

  const customStyle =
    scene.style && CUSTOM_STYLES.has(scene.style)
      ? (scene.style as "swiss" | "blueprint" | "keynote" | "riso" | "ink")
      : scene.atmo && CUSTOM_STYLES.has(scene.atmo)
        ? (scene.atmo as "swiss" | "blueprint" | "keynote" | "riso" | "ink")
        : undefined;

  const isBauhausScene =
    !customStyle &&
    (scene.style === "bauhaus" ||
      scene.atmo === "bauhaus" ||
      scene.layers.some((l) => BAUHAUS_KINDS.has(l.kind)));
  const isOndaScene =
    !customStyle &&
    !isBauhausScene &&
    (Boolean(scene.atmo) || scene.layers.some((l) => ONDA_KINDS.has(l.kind)));

  const keynoteTokens = customStyle === "keynote" ? resolveKeynoteTokens(scene.palette) : undefined;

  const bgColor = resolveColor(
    scene.palette,
    0,
    customStyle === "swiss"
      ? "#EAE9E5"
      : customStyle === "blueprint"
        ? "#142E63"
        : customStyle === "keynote"
          ? "#07090F"
          : customStyle === "riso"
            ? "#F4EEE2"
            : customStyle === "ink"
              ? "#F2ECDE"
              : isBauhausScene
                ? "#F7F1DF"
                : isOndaScene
                  ? "#08080A"
                  : "#081F47"
  );
  const primaryColor = keynoteTokens
    ? keynoteTokens.accent
    : resolveColor(
        scene.palette,
        1,
        isBauhausScene ? "#11141A" : isOndaScene ? "#D96B82" : "#408AEF"
      );
  const accentColor = keynoteTokens
    ? keynoteTokens.text
    : resolveColor(
        scene.palette,
        2,
        isBauhausScene ? "#163FD2" : isOndaScene ? "#F2F2F4" : "#B6F7FF"
      );
  const dimTextColor = keynoteTokens
    ? keynoteTokens.dim
    : resolveColor(scene.palette, 3, "#8E8E98");

  const states: Record<string, FrameLayerState> = {};
  for (const layer of scene.layers) {
    states[layer.id] = evaluateLayerAtFrame(frame, layer, scene);
  }
  const camState = evaluateCameraAtFrame(frame, scene);
  const has25DCam = Boolean(scene.cam);

  const collidingIds = new Set<string>();
  const activePairs: string[] = [];
  for (const [a, b] of scene.checks?.noOverlap ?? []) {
    const sa = states[a];
    const sb = states[b];
    if (
      sa?.visible &&
      sb?.visible &&
      sa.opacity > 0.55 &&
      sb.opacity > 0.55 &&
      aabbIntersects(sa.bbox, sb.bbox)
    ) {
      collidingIds.add(a);
      collidingIds.add(b);
      activePairs.push(`${a}×${b}`);
    }
  }

  const renderLegacyLayerContent = (layer: LayerSpec, st: FrameLayerState) => {
    const color = resolveColor(scene.palette, layer.color, primaryColor);
    const defaultTextCol = relativeLuminance(bgColor) > 0.42 ? "#11141A" : "#FFFFFF";
    const textColor = resolveColor(scene.palette, layer.textColor, defaultTextCol);
    const slotText = resolveLayerText(layer, scene.slots, "") || undefined;
    const subSlotText = resolveLayerSub(layer, scene.slots);
    const localFrame = Math.max(0, frame - layer.show[0]);
    const widthPx = st.baseWidth * W;
    const heightPx = st.baseHeight * H;

    switch (layer.kind) {
      case "skyline":
        return (
          <SkylineLayer
            color={color}
            accentColor={accentColor}
            bgColor={bgColor}
            isBauhaus={isBauhausScene}
            palette={scene.palette}
            timeSec={frame / Math.max(1, scene.fps)}
          />
        );
      case "train":
        return (
          <TrainLayer
            color={color}
            accentColor={primaryColor}
            darkColor={bgColor}
            isBauhaus={isBauhausScene}
            palette={scene.palette}
          />
        );
      case "text":
        return (
          <TextLayer
            text={slotText ?? ""}
            fontPx={layer.fontPx ?? 72}
            color={color}
          />
        );
      case "rect":
        return <RectLayer color={color} radius={layer.radius ?? 16} />;
      case "badge":
        return (
          <BadgeLayer
            text={slotText ?? ""}
            fontPx={layer.fontPx ?? 28}
            bgColor={color}
            textColor={textColor}
            iconName={layer.icon}
          />
        );
      case "line":
        return <LineLayer color={color} />;
      case "icon":
        return (
          <IconLayer
            iconName={layer.icon ?? "sparkles"}
            shape={layer.shape}
            color={color}
            iconColor={layer.textColor !== undefined ? textColor : color}
            widthPx={widthPx}
            heightPx={heightPx}
          />
        );
      case "metric":
        return (
          <MetricLayer
            valueText={slotText ?? ""}
            labelText={subSlotText}
            iconName={layer.icon}
            progressVal={layer.val}
            localFrame={localFrame}
            accentColor={color}
            textColor={textColor}
            darkBgColor={bgColor}
            fontPx={layer.fontPx ?? 104}
            radius={layer.radius ?? 28}
          />
        );
      case "chart":
        return (
          <ChartLayer
            series={layer.data ?? [25, 50, 75, 100]}
            titleText={slotText}
            subText={subSlotText}
            iconName={layer.icon}
            localFrame={localFrame}
            barColor={color}
            peakColor={accentColor}
            textColor={textColor}
            darkBgColor={bgColor}
            radius={layer.radius ?? 28}
          />
        );
      case "ring":
        return (
          <ProgressRingLayer
            targetPercent={layer.val ?? 85}
            primaryText={slotText}
            subText={subSlotText}
            iconName={layer.icon}
            localFrame={localFrame}
            ringColor={color}
            textColor={textColor}
            darkBgColor={bgColor}
            widthPx={widthPx}
            heightPx={heightPx}
          />
        );
      default:
        return null;
    }
  };

  return (
    <AbsoluteFill
      style={
        {
          backgroundColor: bgColor,
          backgroundImage:
            isOndaScene || isBauhausScene || Boolean(customStyle)
              ? undefined
              : `radial-gradient(circle at 52% 34%, ${primaryColor}44 0%, ${bgColor} 72%)`,
          overflow: "hidden",
          "--onda-bg": bgColor,
          "--onda-surface": "#0E0E12",
          "--onda-surface-2": "#121217",
          "--onda-border": "#1C1C22",
          "--onda-border-lit": "#26262E",
          "--onda-text": isOndaScene ? accentColor : "#F2F2F4",
          "--onda-dim": dimTextColor,
          "--onda-faint": "#56565F",
          "--onda-accent": primaryColor,
          "--onda-font-display": ONDA_DISPLAY_STACK,
          "--onda-font-body": ONDA_BODY_STACK,
        } as React.CSSProperties
      }
    >
      {/* Orthogonal Multi-Style Material Backdrops */}
      {customStyle === "swiss" && <SwissBackdrop scene={scene} frame={frame} />}
      {customStyle === "blueprint" && <BlueprintBackdrop scene={scene} frame={frame} />}
      {customStyle === "keynote" && <KeynoteBackdrop scene={scene} frame={frame} />}
      {customStyle === "riso" && <RisoBackdrop scene={scene} frame={frame} />}
      {customStyle === "ink" && <InkBackdrop scene={scene} frame={frame} />}
      {isBauhausScene && (() => {
        const bhInks = resolveBauhausInks(scene.palette);
        const beatNum = Math.floor((frame / Math.max(1, scene.fps)) * 2);
        return (
          <AbsoluteFill style={{ pointerEvents: "none" }}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage: `linear-gradient(to right, ${bhInks.fg}14 1px, transparent 1px), linear-gradient(to bottom, ${bhInks.fg}14 1px, transparent 1px)`,
                backgroundSize: "120px 120px",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 48,
                right: 48,
                top: 28,
                height: 24,
                borderBottom: `2px solid ${bhInks.fg}`,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontFamily: BAUHAUS_MONO_FONT,
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: bhInks.fg,
              }}
            >
              <span>BAUHAUS 120PX GRID // CONSTRUCTIVIST EDITION</span>
              <span>
                BAR 0{Math.floor(beatNum / 4) + 1} · BEAT 0{(beatNum % 4) + 1} · 120 BPM
              </span>
            </div>
            <div
              style={{
                position: "absolute",
                left: 48,
                right: 48,
                bottom: 24,
                height: 24,
                borderTop: `2px solid ${bhInks.fg}`,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontFamily: BAUHAUS_MONO_FONT,
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: bhInks.fg,
                opacity: 0.82,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 9, height: 9, backgroundColor: bhInks.red, display: "inline-block" }} />
                <span style={{ width: 9, height: 9, backgroundColor: bhInks.blue, display: "inline-block" }} />
                <span style={{ width: 9, height: 9, backgroundColor: bhInks.yellow, display: "inline-block" }} />
                MOTIONFLOW VERIFIED STAGE
              </span>
              <span>F{String(frame).padStart(3, "0")} / {scene.frames} · 30FPS</span>
            </div>
          </AbsoluteFill>
        );
      })()}

      {/* Onda atmospheric canvas backdrop */}
      {!customStyle && scene.atmo === "mesh" && (
        <MeshGradient
          {...meshGradientSchema.parse({
            colors: [primaryColor, "#26262E", "#121217"],
            background: bgColor,
            opacity: 0.24,
            speed: 0.55,
            seed: 7,
          })}
        />
      )}
      {scene.atmo === "shift" && (
        <GradientShift
          {...gradientShiftSchema.parse({
            from: bgColor,
            to: "#11141D",
            angle: 135,
            speed: 0.18,
          })}
        />
      )}
      {scene.atmo === "grid" && (
        <>
          <MeshGradient
            {...meshGradientSchema.parse({
              colors: [primaryColor, "#1C1F2B", "#101015"],
              background: bgColor,
              opacity: 0.18,
              speed: 0.45,
              seed: 11,
            })}
          />
          <DynamicGrid
            {...dynamicGridSchema.parse({
              cellSize: 72,
              lineColor: "rgba(255, 255, 255, 0.045)",
              speed: 0.25,
            })}
          />
        </>
      )}
      {scene.atmo === "stage3d" && (
        <>
          <MeshGradient
            {...meshGradientSchema.parse({
              colors: [primaryColor, "#1D2233", "#111118"],
              background: bgColor,
              opacity: 0.28,
              speed: 0.65,
              seed: 19,
            })}
          />
          {/* Continuous receding 3D perspective architectural floor & ceiling grid */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              perspective: "900px",
              perspectiveOrigin: "50% 50%",
              overflow: "hidden",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: "-30%",
                width: "160%",
                top: "46%",
                height: "95%",
                transformOrigin: "50% 0%",
                transform: `rotateX(${(66 + camState.rx * 0.35).toFixed(2)}deg) rotateZ(${(-camState.ry * 0.35).toFixed(2)}deg)`,
                backgroundImage: `linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, ${primaryColor}26 1px, transparent 1px)`,
                backgroundSize: "76px 76px",
                backgroundPosition: `${(camState.panX * -240).toFixed(1)}px ${((frame * 1.8) % 76).toFixed(1)}px`,
                WebkitMaskImage:
                  "radial-gradient(ellipse 68% 75% at 50% 15%, rgba(0,0,0,0.95) 10%, transparent 78%)",
                maskImage:
                  "radial-gradient(ellipse 68% 75% at 50% 15%, rgba(0,0,0,0.95) 10%, transparent 78%)",
              }}
            />
          </div>
          {/* Restrained cinema viewport corner reticles & live 2.5D camera telemetry */}
          <div
            style={{
              position: "absolute",
              inset: "34px 44px",
              pointerEvents: "none",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              opacity: 0.34,
              fontFamily: "ui-monospace, Menlo, monospace",
              fontSize: 12,
              color: dimTextColor,
              letterSpacing: "0.08em",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>+ MF-2.5D STAGE</span>
              <span>
                CAM {camState.zoom.toFixed(2)}X · PITCH {camState.rx.toFixed(1)}° · YAW{" "}
                {camState.ry.toFixed(1)}° +
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>+ SAFE {(scene.safe * 100).toFixed(0)}% LOCKED</span>
              <span>F{String(frame).padStart(3, "0")} · 30FPS +</span>
            </div>
          </div>
        </>
      )}

      {/* Legacy decorative beams only when non-Onda classic scene */}
      {!isOndaScene && !isBauhausScene && !customStyle && (
        <svg
          viewBox="0 0 1920 1080"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
          }}
        >
          <polygon
            points="320,140 435,140 295,540 180,540"
            fill={primaryColor}
            fillOpacity={0.15}
          />
          <polygon
            points="465,140 535,140 395,540 325,540"
            fill={primaryColor}
            fillOpacity={0.09}
          />
        </svg>
      )}

      {/* Deterministic scene layers (supports multi-beat <Sequence> remapping + optical exit dissolve) */}
      {scene.layers.map((layer) => {
        const st = states[layer.id];
        if (!st || !st.visible) return null;

        const useOndaInKeynote =
          customStyle === "keynote" && KEYNOTE_NATIVE_ONDA.has(layer.kind);
        const effectiveCustomStyle:
          | "bauhaus"
          | "swiss"
          | "blueprint"
          | "keynote"
          | "riso"
          | "ink"
          | null =
          customStyle ??
          (NARRATIVE_V5_KINDS.has(layer.kind)
            ? isBauhausScene
              ? "bauhaus"
              : "keynote"
            : null);
        const useCustomStyleLayer =
          Boolean(effectiveCustomStyle) &&
          !useOndaInKeynote &&
          !LEGACY_PRIMITIVE_KINDS.has(layer.kind);
        const isBauhausLayer =
          !useCustomStyleLayer &&
          (BAUHAUS_KINDS.has(layer.kind) ||
            (isBauhausScene &&
              !LEGACY_PRIMITIVE_KINDS.has(layer.kind) &&
              layer.kind !== "skyline" &&
              layer.kind !== "train" &&
              layer.kind !== "cursor"));
        const isOnda =
          !useCustomStyleLayer && !isBauhausLayer && ONDA_KINDS.has(layer.kind);
        let exitBlurPx = 0;
        let exitDropPx = 0;
        let wrapperOpacity = st.opacity;

        if (isOnda && layer.fadeOut) {
          const [fo0, fo1] = layer.fadeOut;
          if (frame > fo0) {
            const exitProg = interpolate(frame, [fo0, fo1], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: HOUSE_EASE,
            });
            wrapperOpacity = 1 - exitProg;
            exitBlurPx = exitProg * 8;
            exitDropPx = exitProg * 12;
          } else {
            // Let Onda's internal SPRING_SMOOTH / BlurReveal own the entrance opacity!
            wrapperOpacity = layer.alpha ?? 1;
          }
        } else if (isOnda && !layer.fade && !layer.fadeOut) {
          wrapperOpacity = layer.alpha ?? 1;
        }

        const boxNode = (
          <div
            style={{
              position: "absolute",
              left: `${st.cx * W}px`,
              top: `${st.cy * H}px`,
              width: `${st.baseWidth * W}px`,
              height: `${st.baseHeight * H}px`,
              transform: `translate(-50%, calc(-50% + ${exitDropPx.toFixed(2)}px)) scale(${st.scale})`,
              transformOrigin: "center center",
              opacity: wrapperOpacity,
              filter: exitBlurPx > 0.05 ? `blur(${exitBlurPx.toFixed(2)}px)` : undefined,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            {useCustomStyleLayer && effectiveCustomStyle ? (
              <StyleLayerRenderer
                styleName={effectiveCustomStyle}
                layer={layer}
                scene={scene}
                frame={frame}
                cxNorm={st.cx}
                cyNorm={st.cy}
                widthPx={st.baseWidth * W}
                heightPx={st.baseHeight * H}
              />
            ) : isOnda ? (
              <OndaLayerAdapter
                layer={layer}
                scene={scene}
                accentColor={primaryColor}
                primaryTextColor={
                  customStyle === "keynote" || isOndaScene ? accentColor : "#F2F2F4"
                }
                dimTextColor={dimTextColor}
                widthPx={st.baseWidth * W}
                heightPx={st.baseHeight * H}
              />
            ) : isBauhausLayer ? (
              <BauhausLayerAdapter
                layer={layer}
                scene={scene}
                frame={frame}
                cxNorm={st.cx}
                cyNorm={st.cy}
                widthPx={st.baseWidth * W}
                heightPx={st.baseHeight * H}
                layerColor={resolveColor(scene.palette, layer.color, primaryColor)}
                layerTextColor={
                  layer.textColor !== undefined
                    ? resolveColor(scene.palette, layer.textColor, primaryColor)
                    : undefined
                }
              />
            ) : (
              renderLegacyLayerContent(layer, st)
            )}
          </div>
        );

        const use3dPlane =
          has25DCam || layer.z !== undefined || Boolean(layer.tilt);
        const zPx = (layer.z ?? 0) * Z_PLANE_PX;
        const totRx = camState.rx + (layer.tilt?.[0] ?? 0);
        const totRy = camState.ry + (layer.tilt?.[1] ?? 0);
        const stageWrappedNode = use3dPlane ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              perspective: `${PERSPECTIVE_PX}px`,
              perspectiveOrigin: "50% 50%",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                transformOrigin: "50% 50%",
                transform: `translate3d(${(camState.panX * W).toFixed(2)}px, ${(camState.panY * H).toFixed(2)}px, ${zPx.toFixed(2)}px) scale(${camState.zoom.toFixed(4)}) rotateX(${totRx.toFixed(3)}deg) rotateY(${totRy.toFixed(3)}deg)`,
              }}
            >
              {boxNode}
            </div>
          </div>
        ) : (
          boxNode
        );

        if (isOnda) {
          return (
            <Sequence
              key={layer.id}
              from={layer.show[0]}
              durationInFrames={Math.max(1, layer.show[1] - layer.show[0])}
              layout="none"
            >
              {stageWrappedNode}
            </Sequence>
          );
        }

        return <React.Fragment key={layer.id}>{stageWrappedNode}</React.Fragment>;
      })}

      {/* Onda edge vignette for cinematic framing */}
      {isOndaScene && (
        <Vignette {...vignetteSchema.parse({ intensity: 0.52, innerRadius: 42 })} />
      )}

      {/* Optional verification & bounding-box overlay */}
      {showDebugOverlay && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <div
            style={{
              position: "absolute",
              left: `${scene.safe * W}px`,
              top: `${scene.safe * H}px`,
              width: `${(1 - 2 * scene.safe) * W}px`,
              height: `${(1 - 2 * scene.safe) * H}px`,
              border: "2px dashed rgba(242, 242, 244, 0.42)",
              boxSizing: "border-box",
            }}
          />

          {scene.layers.map((layer) => {
            const st = states[layer.id];
            if (!st || !st.visible) return null;
            const hasError = st.safeViolation || collidingIds.has(layer.id);
            const strokeColor = hasError ? "#FF4D6D" : "#38BDF8";

            return (
              <div
                key={`dbg-${layer.id}`}
                style={{
                  position: "absolute",
                  left: `${st.bbox.xMin * W}px`,
                  top: `${st.bbox.yMin * H}px`,
                  width: `${(st.bbox.xMax - st.bbox.xMin) * W}px`,
                  height: `${(st.bbox.yMax - st.bbox.yMin) * H}px`,
                  border: `2px solid ${strokeColor}`,
                  backgroundColor: hasError
                    ? "rgba(255, 77, 109, 0.16)"
                    : "transparent",
                  boxSizing: "border-box",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: "-24px",
                    left: 0,
                    backgroundColor: strokeColor,
                    color: "#041026",
                    fontSize: "14px",
                    fontWeight: 700,
                    fontFamily: "monospace",
                    padding: "2px 6px",
                    borderRadius: "4px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {layer.id} ({layer.kind}) α={st.opacity.toFixed(2)}
                </span>
              </div>
            );
          })}

          <div
            style={{
              position: "absolute",
              left: "24px",
              bottom: "20px",
              backgroundColor: "rgba(8, 8, 10, 0.88)",
              border: "1px solid rgba(255, 255, 255, 0.22)",
              color: "#F2F2F4",
              padding: "8px 14px",
              borderRadius: "8px",
              fontFamily: "monospace",
              fontSize: "16px",
            }}
          >
            Frame {frame}/{scene.frames} ({(frame / scene.fps).toFixed(2)}s) | Safe{" "}
            {(scene.safe * 100).toFixed(0)}% |{" "}
            {activePairs.length > 0
              ? `OVERLAP: ${activePairs.join(", ")}`
              : "CONSTRAINTS OK"}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
