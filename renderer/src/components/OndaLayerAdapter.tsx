import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { BarChart, barChartSchema } from "../onda/registry/components/bar-chart/BarChart";
import { BentoGrid, bentoGridSchema } from "../onda/registry/components/bento-grid/BentoGrid";
import type { BentoItem } from "../onda/registry/components/bento-grid/schema";
import { BlurReveal, blurRevealSchema } from "../onda/registry/components/blur-reveal/BlurReveal";
import { BrowserFrame } from "../onda/registry/components/browser-frame/BrowserFrame";
import { CodeBlock, codeBlockSchema } from "../onda/registry/components/code-block/CodeBlock";
import { CodeDiff, codeDiffSchema } from "../onda/registry/components/code-diff/CodeDiff";
import { LineChart, lineChartSchema } from "../onda/registry/components/line-chart/LineChart";
import { LowerThird } from "../onda/registry/components/lower-third/LowerThird";
import { NodeGraph, nodeGraphSchema } from "../onda/registry/components/node-graph/NodeGraph";
import { PieReveal, pieRevealSchema } from "../onda/registry/components/pie-reveal/PieReveal";
import {
  ProgressSteps,
  progressStepsSchema,
} from "../onda/registry/components/progress-steps/ProgressSteps";
import {
  PulsingIndicator,
  pulsingIndicatorSchema,
} from "../onda/registry/components/pulsing-indicator/PulsingIndicator";
import {
  ShimmerSweep,
  shimmerSweepSchema,
} from "../onda/registry/components/shimmer-sweep/ShimmerSweep";
import {
  SpotlightCard,
  spotlightCardSchema,
} from "../onda/registry/components/spotlight-card/SpotlightCard";
import { StatCard, statCardSchema } from "../onda/registry/components/stat-card/StatCard";
import { Terminal, terminalSchema } from "../onda/registry/components/terminal/Terminal";
import { TitleCard, titleCardSchema } from "../onda/registry/components/title-card/TitleCard";
import { SPRING_SMOOTH } from "../onda/lib/motion";
import { ONDA_BODY_STACK, ONDA_DISPLAY_STACK } from "../onda/fonts";
import { LayerSpec, SceneSpec } from "../shared/types";

interface OndaLayerAdapterProps {
  layer: LayerSpec;
  scene: SceneSpec;
  accentColor: string;
  primaryTextColor: string;
  dimTextColor: string;
  widthPx: number;
  heightPx: number;
}

function parseAffix(raw: string | undefined): { prefix: string; suffix: string } {
  if (!raw) return { prefix: "", suffix: "" };
  if (raw.includes("|")) {
    const [prefix, suffix] = raw.split("|", 2);
    return { prefix, suffix };
  }
  return { prefix: "", suffix: raw };
}

function parseBentoItems(raw: string | undefined): BentoItem[] {
  if (!raw) {
    return [
      {
        title: "Flow Matching",
        value: "105M",
        caption: "Parallel trajectory generation",
        colSpan: 2,
        rowSpan: 1,
        accent: false,
      },
      {
        title: "Compile",
        value: "100%",
        caption: "Zero-<unk> grammar",
        colSpan: 1,
        rowSpan: 1,
        accent: true,
      },
    ];
  }
  return raw
    .split("|")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const isAccent = chunk.endsWith("*1");
      const clean = isAccent ? chunk.slice(0, -2) : chunk;
      const parts = clean.split("::");
      const title = parts[0] ?? "Feature";
      const value = parts[1] || undefined;
      const caption = parts[2] || undefined;
      const colSpan = parts[3] ? Math.max(1, parseInt(parts[3], 10) || 1) : 1;
      return {
        title,
        value,
        caption,
        colSpan,
        rowSpan: 1,
        accent: isAccent,
      };
    });
}

export const OndaLayerAdapter: React.FC<OndaLayerAdapterProps> = ({
  layer,
  scene,
  accentColor,
  primaryTextColor,
  dimTextColor,
  widthPx,
  heightPx,
}) => {
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const slotText = layer.slot ? scene.slots[layer.slot] ?? layer.slot : "";
  const subSlotText = layer.subSlot
    ? scene.slots[layer.subSlot] ?? layer.subSlot
    : "";

  switch (layer.kind) {
    case "title_card": {
      const showAccent = layer.val === undefined ? true : layer.val > 0;
      const titlePx = layer.fontPx ?? 116;
      const subPx = Math.max(20, Math.round(titlePx * 0.24));
      return (
        <TitleCard
          {...titleCardSchema.parse({
            title: slotText || "MotionFlow",
            subtitle: subSlotText,
            accent: showAccent,
            titleFontSize: titlePx,
            subtitleFontSize: subPx,
            subtitleLetterSpacing: "0.08em",
            color: primaryTextColor,
            subtitleColor: dimTextColor,
            accentColor,
            fontFamily: ONDA_DISPLAY_STACK,
          })}
        />
      );
    }

    case "stat_card": {
      const { prefix, suffix } = parseAffix(slotText);
      const numPx = layer.fontPx ?? 156;
      const labelPx = Math.max(20, Math.round(numPx * 0.16));
      return (
        <StatCard
          {...statCardSchema.parse({
            value: layer.val ?? 98,
            prefix,
            suffix,
            label: subSlotText || "FIRST-PASS VALIDITY",
            accent: true,
            numberFontSize: numPx,
            labelFontSize: labelPx,
            labelLetterSpacing: "0.08em",
            color: primaryTextColor,
            labelColor: dimTextColor,
            accentColor,
            fontFamily: ONDA_DISPLAY_STACK,
          })}
        />
      );
    }

    case "blur_text": {
      const isAccent = layer.color === 1;
      return (
        <BlurReveal
          {...blurRevealSchema.parse({
            text: slotText,
            duration: 20,
            fontSize: layer.fontPx ?? 72,
            fontWeight: 600,
            letterSpacing: "-0.025em",
            align: "center",
            color: isAccent ? accentColor : primaryTextColor,
            fontFamily: ONDA_DISPLAY_STACK,
          })}
        />
      );
    }

    case "shimmer_text": {
      return (
        <ShimmerSweep
          {...shimmerSweepSchema.parse({
            text: slotText || "MotionFlow 2.5D",
            duration: 34,
            loop: true,
            interval: 38,
            fontSize: layer.fontPx ?? 84,
            fontWeight: 600,
            letterSpacing: "-0.03em",
            align: "center",
            color: dimTextColor,
            shimmerColor: primaryTextColor,
            fontFamily: ONDA_DISPLAY_STACK,
          })}
        />
      );
    }

    case "pulse_pill": {
      return (
        <PulsingIndicator
          {...pulsingIndicatorSchema.parse({
            label: slotText || "LIVE",
            color: accentColor,
            labelColor: dimTextColor,
            size: 14,
            fontSize: layer.fontPx ?? 20,
            fontFamily: ONDA_BODY_STACK,
          })}
        />
      );
    }

    case "onda_chart": {
      const vals = layer.data && layer.data.length > 0 ? layer.data : [94, 72, 54];
      const labels = slotText
        ? slotText.split("|").map((s) => s.trim())
        : vals.map((_, i) => `M${i + 1}`);
      const items = vals.map((v, idx) => ({
        label: labels[idx] ?? `Item ${idx + 1}`,
        value: v,
      }));
      const maxVal = Math.max(100, ...vals);
      return (
        <div style={{ width: `${Math.round(widthPx * 0.94)}px` }}>
          <BarChart
            {...barChartSchema.parse({
              data: items,
              max: maxVal,
              barHeight: 34,
              gap: 18,
              labelWidth: 190,
              fontSize: layer.fontPx ?? 23,
              accentColor,
              barColor: "#5E5E6A",
              trackColor: "#18181F",
              color: primaryTextColor,
              fontFamily: ONDA_BODY_STACK,
            })}
          />
        </div>
      );
    }

    case "bento_grid": {
      const items = parseBentoItems(slotText);
      const cols = layer.val ? Math.max(1, Math.round(layer.val)) : 3;
      return (
        <BentoGrid
          {...bentoGridSchema.parse({
            items,
            columns: cols,
            width: Math.round(widthPx * 0.96),
            gap: 18,
            padding: 26,
            fontSize: layer.fontPx ?? 26,
            color: primaryTextColor,
            captionColor: dimTextColor,
            accentColor,
            fontFamily: ONDA_DISPLAY_STACK,
          })}
        />
      );
    }

    case "code_block": {
      return (
        <CodeBlock
          {...codeBlockSchema.parse({
            code: slotText || "scene fps=30 frames=180;\nlayer hero kind=title_card;",
            title: subSlotText || "scene.mfdsl",
            chrome: true,
            revealLines: true,
            lineDelay: 4,
            fontSize: layer.fontPx ?? 22,
            width: Math.round(widthPx * 0.96),
          })}
        />
      );
    }

    case "code_diff": {
      const rawLines = (
        slotText ||
        "- <MotionCard style={{x: 999}} />\n+ cam zoom=0.95..1.06 rx=12..3;\n+ layer card kind=bento_grid z=0;\n  check readable=24;"
      ).split("\n");
      const diffLines = rawLines.map((ln) => {
        if (ln.startsWith("- ")) return { text: ln.slice(2), type: "remove" as const };
        if (ln.startsWith("+ ")) return { text: ln.slice(2), type: "add" as const };
        return { text: ln.replace(/^  /, ""), type: "context" as const };
      });
      return (
        <CodeDiff
          {...codeDiffSchema.parse({
            lines: diffLines,
            title: subSlotText || "grammar_diff.mfdsl",
            chrome: true,
            revealLines: true,
            lineDelay: 5,
            fontSize: layer.fontPx ?? 21,
            width: Math.round(widthPx * 0.96),
          })}
        />
      );
    }

    case "terminal": {
      const parts = subSlotText
        ? subSlotText.split("|").map((s) => s.trim())
        : [
            "zsh · colab-l4",
            "✓ T5-small zero-unk verified (3,200/3,200)",
            "✓ Batch=8 parallel ODE converged in 0.82s",
            "✓ 2.5D projected screen AABB 100% valid",
          ];
      const termTitle = parts[0] || "zsh";
      const outLines = parts.slice(1);
      return (
        <Terminal
          {...terminalSchema.parse({
            command: slotText || "colab run --gpu L4 sample_elf.py --batch 8",
            output: outLines.length > 0 ? outLines : ["✓ 100% constraints satisfied"],
            title: termTitle,
            chrome: true,
            typeSpeed: 28,
            outputDelay: 6,
            fontSize: layer.fontPx ?? 21,
            width: Math.round(widthPx * 0.96),
            promptColor: accentColor,
            textColor: primaryTextColor,
            outputColor: dimTextColor,
          })}
        />
      );
    }

    case "node_graph": {
      const satLabels = subSlotText
        ? subSlotText
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean)
        : ["T5 Embed", "Flow ODE", "2.5D AABB", "Onda UI", "Batch 8x", "1080p"];
      const baseR = Math.min(widthPx * 0.36, heightPx * 0.39);
      const satellites = satLabels.map((lbl, i) => ({
        label: lbl,
        radius: Math.round(baseR * (0.74 + (i % 3) * 0.14)),
        speed: (i % 2 === 0 ? 1 : -1) * (0.014 + (i % 3) * 0.004),
        startAngle: (i / Math.max(1, satLabels.length)) * Math.PI * 2 + 0.35,
      }));
      return (
        <div style={{ position: "relative", width: widthPx, height: heightPx }}>
          <NodeGraph
            {...nodeGraphSchema.parse({
              hubLabel: slotText || "ELF",
              satellites,
              accent: accentColor,
              ellipse: 0.66,
              hubDiameter: 112,
              hubFontSize: layer.fontPx ?? 28,
              background: "transparent",
              glow: true,
              fontFamily: ONDA_DISPLAY_STACK,
              placement: "center",
            })}
          />
        </div>
      );
    }

    case "line_chart": {
      const vals =
        layer.data && layer.data.length >= 2
          ? layer.data
          : [44, 58, 69, 79, 86, 93, 96, 98.4];
      const [chartTitle, deltaBadge] = slotText.includes("|")
        ? slotText.split("|", 2)
        : [slotText || "ODE Step Validity Curve", "+26.4% vs AR"];
      const xTicks = subSlotText
        ? subSlotText.split("|").map((s) => s.trim())
        : ["2 Steps", "8 Steps", "16 Steps", "32 Steps"];
      const cardW = Math.round(widthPx * 0.96);
      const cardH = Math.round(heightPx * 0.94);
      const chartW = Math.max(240, cardW - 64);
      const chartH = Math.max(140, cardH - 138);
      const scanPct = ((localFrame * 1.6) % 100).toFixed(1);

      return (
        <div
          style={{
            width: cardW,
            height: cardH,
            borderRadius: 22,
            background:
              "linear-gradient(165deg, rgba(22,22,29,0.94) 0%, rgba(11,11,15,0.96) 100%)",
            border: "1px solid rgba(255,255,255,0.11)",
            boxShadow: `0 24px 60px -18px rgba(0,0,0,0.85), 0 0 40px -22px ${accentColor}66`,
            padding: "24px 30px",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {/* Subtle continuous telemetry scan shimmer */}
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${scanPct}%`,
              width: "90px",
              background: `linear-gradient(90deg, transparent, ${accentColor}14, transparent)`,
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <span
              style={{
                fontFamily: ONDA_DISPLAY_STACK,
                fontSize: layer.fontPx ?? 24,
                fontWeight: 600,
                color: primaryTextColor,
                letterSpacing: "-0.01em",
              }}
            >
              {chartTitle}
            </span>
            <span
              style={{
                fontFamily: ONDA_BODY_STACK,
                fontSize: 15,
                fontWeight: 600,
                color: accentColor,
                backgroundColor: `${accentColor}1F`,
                border: `1px solid ${accentColor}55`,
                padding: "4px 12px",
                borderRadius: 999,
                letterSpacing: "0.04em",
              }}
            >
              {deltaBadge}
            </span>
          </div>

          <div style={{ position: "relative", width: chartW, height: chartH }}>
            <LineChart
              {...lineChartSchema.parse({
                data: vals,
                delay: 2,
                duration: 44,
                color: accentColor,
                strokeWidth: 4,
                width: chartW,
                height: chartH,
                fill: true,
                showDots: true,
              })}
            />
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontFamily: ONDA_BODY_STACK,
              fontSize: 14,
              color: dimTextColor,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {xTicks.map((t, i) => (
              <span key={i}>{t}</span>
            ))}
          </div>
        </div>
      );
    }

    case "studio_window": {
      const winW = Math.round(widthPx * 0.96);
      const bodyH = Math.max(220, Math.round(heightPx * 0.92) - 74);
      const totalSpan = Math.max(60, layer.show[1] - layer.show[0]);
      const playheadPct = Math.min(96, Math.max(4, (localFrame / totalSpan) * 92 + 4));
      const sec = Math.floor(localFrame / fps);
      const remF = localFrame % fps;
      const timecode = `00:${String(sec).padStart(2, "0")}:${String(remF).padStart(2, "0")}`;
      const tracks = [
        { name: "2.5D Camera Rig", span: [4, 94], accent: true },
        { name: "Shot 1-4 Parallel ODE", span: [8, 86], accent: false },
        { name: "AABB Safe-Zone Guard", span: [4, 94], accent: true },
        { name: "Onda Cinema Cuts", span: [22, 92], accent: false },
      ];

      return (
        <BrowserFrame
          kind="browser-frame"
          url={subSlotText || "studio.motionflow.ai · 2.5D Parallel Storyboard"}
          delay={0}
          animate={true}
          width={winW}
          height={bodyH}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              padding: "22px 26px",
              boxSizing: "border-box",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              background:
                "radial-gradient(circle at 75% 20%, rgba(217,107,130,0.12), transparent 60%), #09090D",
              fontFamily: ONDA_BODY_STACK,
            }}
          >
            {/* Studio Header */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: ONDA_DISPLAY_STACK,
                    fontSize: 25,
                    fontWeight: 600,
                    color: primaryTextColor,
                  }}
                >
                  {slotText || "MotionFlow 30s Multi-Shot Timeline"}
                </div>
                <div style={{ fontSize: 14, color: dimTextColor, marginTop: 3 }}>
                  BATCH=8 PARALLEL ELF · 1MS PROJECTED AABB VERIFIER
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span
                  style={{
                    fontFamily: "ui-monospace, Menlo, monospace",
                    fontSize: 16,
                    color: primaryTextColor,
                    background: "#15151C",
                    border: "1px solid #262632",
                    padding: "5px 12px",
                    borderRadius: 8,
                  }}
                >
                  {timecode}
                </span>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: "#10B981",
                    background: "rgba(16,185,129,0.14)",
                    border: "1px solid rgba(16,185,129,0.4)",
                    padding: "5px 12px",
                    borderRadius: 999,
                  }}
                >
                  ● CONSTRAINTS OK
                </span>
              </div>
            </div>

            {/* Middle 3-Card Live Studio Telemetry Strip */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 14,
              }}
            >
              {[
                { k: "PARALLEL SAMPLING", v: "8 Shots / 0.82s", sub: "32-Step ODE Velocity" },
                { k: "2.5D HOMOGRAPHY", v: "1.0 ms / Frame", sub: "Screen AABB Safe 8%" },
                { k: "GRAMMAR FIDELITY", v: "0 <unk> Tokens", sub: "T5-Small Lossless DSL" },
              ].map((m, i) => (
                <div
                  key={i}
                  style={{
                    background: "rgba(18, 18, 26, 0.9)",
                    border: "1px solid #222230",
                    borderRadius: 12,
                    padding: "12px 16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 11, color: dimTextColor, letterSpacing: "0.08em" }}>
                    {m.k}
                  </span>
                  <span
                    style={{
                      fontFamily: ONDA_DISPLAY_STACK,
                      fontSize: 20,
                      fontWeight: 600,
                      color: i === 0 ? accentColor : primaryTextColor,
                    }}
                  >
                    {m.v}
                  </span>
                  <span style={{ fontSize: 12, color: dimTextColor }}>{m.sub}</span>
                </div>
              ))}
            </div>

            {/* Live Multi-Track NLE Scrubbing Timeline */}
            <div
              style={{
                position: "relative",
                background: "#0E0E14",
                border: "1px solid #1F1F29",
                borderRadius: 14,
                padding: "16px 18px",
                display: "flex",
                flexDirection: "column",
                gap: 11,
              }}
            >
              {tracks.map((tr, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <span
                    style={{
                      width: 170,
                      fontSize: 14,
                      color: dimTextColor,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tr.name}
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: 22,
                      background: "#15151E",
                      borderRadius: 6,
                      position: "relative",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        left: `${tr.span[0]}%`,
                        width: `${tr.span[1] - tr.span[0]}%`,
                        top: 2,
                        bottom: 2,
                        borderRadius: 5,
                        background: tr.accent
                          ? `linear-gradient(90deg, ${accentColor}CC, ${accentColor}66)`
                          : "linear-gradient(90deg, #3A3A4A, #262632)",
                        border: tr.accent
                          ? `1px solid ${accentColor}`
                          : "1px solid #48485A",
                      }}
                    />
                  </div>
                </div>
              ))}

              {/* Continuous Scrubbing Playhead */}
              <div
                style={{
                  position: "absolute",
                  top: 8,
                  bottom: 8,
                  left: `calc(198px + (100% - 216px) * ${(playheadPct / 100).toFixed(4)})`,
                  width: 2,
                  backgroundColor: accentColor,
                  boxShadow: `0 0 12px ${accentColor}`,
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: -5,
                    left: -5,
                    width: 12,
                    height: 12,
                    borderRadius: 3,
                    backgroundColor: accentColor,
                  }}
                />
              </div>
            </div>
          </div>
        </BrowserFrame>
      );
    }

    case "progress_steps": {
      const stepsArr = slotText
        ? slotText
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean)
        : ["Brief", "Slots", "ELF Batch", "2.5D Verify", "1080p MP4"];
      const currentStep =
        layer.val !== undefined ? Math.round(layer.val) : stepsArr.length;
      return (
        <ProgressSteps
          {...progressStepsSchema.parse({
            steps: stepsArr,
            current: currentStep,
            delay: 2,
            duration: 48,
            width: Math.round(widthPx * 0.95),
            fontSize: layer.fontPx ?? 22,
            accentColor,
            labelColor: primaryTextColor,
            fontFamily: ONDA_BODY_STACK,
          })}
        />
      );
    }

    case "pie_card": {
      const pct = layer.val ?? 98;
      return (
        <div
          style={{
            width: Math.round(widthPx * 0.95),
            height: Math.round(heightPx * 0.95),
            borderRadius: 22,
            background: "rgba(15,15,20,0.92)",
            border: "1px solid rgba(255,255,255,0.11)",
            boxShadow: "0 22px 50px -16px rgba(0,0,0,0.8)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            padding: 20,
            boxSizing: "border-box",
          }}
        >
          <div style={{ position: "relative", width: 170, height: 170 }}>
            <PieReveal
              {...pieRevealSchema.parse({
                value: pct,
                delay: 4,
                duration: 34,
                radius: 72,
                strokeWidth: 10,
                accentColor,
                color: primaryTextColor,
                fontSize: 38,
                fontFamily: ONDA_DISPLAY_STACK,
                placement: "center",
              })}
            />
          </div>
          <div
            style={{
              fontFamily: ONDA_DISPLAY_STACK,
              fontSize: layer.fontPx ?? 22,
              fontWeight: 600,
              color: primaryTextColor,
              textAlign: "center",
            }}
          >
            {slotText || "Zero-Unk Rate"}
          </div>
          {subSlotText && (
            <div
              style={{
                fontFamily: ONDA_BODY_STACK,
                fontSize: 13,
                color: dimTextColor,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                textAlign: "center",
              }}
            >
              {subSlotText}
            </div>
          )}
        </div>
      );
    }

    case "callout": {
      const pop = spring({
        frame: localFrame,
        fps,
        config: SPRING_SMOOTH,
        durationInFrames: 18,
      });
      const scale = interpolate(pop, [0, 1], [0.86, 1]);
      return (
        <div
          style={{
            transform: `scale(${scale})`,
            opacity: pop,
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 18px",
            borderRadius: 999,
            background: "rgba(16, 16, 22, 0.92)",
            border: `1px solid ${accentColor}88`,
            boxShadow: `0 16px 38px -10px rgba(0,0,0,0.85), 0 0 24px -6px ${accentColor}66`,
            whiteSpace: "nowrap",
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: 999,
              backgroundColor: accentColor,
              boxShadow: `0 0 10px ${accentColor}`,
            }}
          />
          <span
            style={{
              fontFamily: ONDA_DISPLAY_STACK,
              fontSize: layer.fontPx ?? 19,
              fontWeight: 600,
              color: primaryTextColor,
              letterSpacing: "0.01em",
            }}
          >
            {slotText}
          </span>
        </div>
      );
    }

    case "cursor": {
      const clickStart = 22;
      const rippleP = interpolate(
        localFrame,
        [clickStart, clickStart + 24],
        [0, 1],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
      );
      const pressScale =
        localFrame >= clickStart && localFrame <= clickStart + 8
          ? interpolate(
              localFrame,
              [clickStart, clickStart + 4, clickStart + 8],
              [1, 0.84, 1]
            )
          : 1;
      return (
        <div style={{ position: "relative", width: 56, height: 56 }}>
          {localFrame >= clickStart && rippleP < 1 && (
            <div
              style={{
                position: "absolute",
                left: -18,
                top: -18,
                width: 48,
                height: 48,
                borderRadius: 999,
                border: `2.5px solid ${accentColor}`,
                transform: `scale(${interpolate(rippleP, [0, 1], [0.25, 1.85])})`,
                opacity: interpolate(rippleP, [0, 1], [0.85, 0]),
              }}
            />
          )}
          <svg
            width={34}
            height={52}
            viewBox="0 0 40 64"
            style={{
              display: "block",
              transform: `scale(${pressScale})`,
              transformOrigin: "4px 2px",
              filter: "drop-shadow(0 8px 16px rgba(0,0,0,0.75))",
            }}
          >
            <path
              d="M4 2 L4 46 L15 36 L22 54 L30 50 L23 33 L38 33 Z"
              fill={primaryTextColor}
              stroke="#08080A"
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          </svg>
        </div>
      );
    }

    case "spotlight_card": {
      let eyebrow = "ARCHITECTURE";
      let body = subSlotText;
      if (subSlotText.includes("|")) {
        const [e, b] = subSlotText.split("|", 2);
        eyebrow = e;
        body = b;
      }
      return (
        <SpotlightCard
          {...spotlightCardSchema.parse({
            eyebrow,
            title: slotText || "Parallel Flow",
            body,
            glowColor: accentColor,
            width: Math.round(widthPx * 0.95),
            padding: 36,
            fontFamily: ONDA_DISPLAY_STACK,
          })}
        />
      );
    }

    case "lower_third": {
      const cx = layer.center?.[0] ?? 0.26;
      const placement =
        cx <= 0.5
          ? ({ x: 0, y: 0.5, anchor: "left" } as const)
          : ({ x: 1, y: 0.5, anchor: "right" } as const);
      return (
        <LowerThird
          kind="lower-third"
          name={slotText || "MotionFlow"}
          role={subSlotText || "CONTINUOUS FLOW · REMOTION"}
          delay={0}
          accent={true}
          color={primaryTextColor}
          roleColor={dimTextColor}
          accentColor={accentColor}
          fontSize={layer.fontPx ?? 36}
          roleFontSize={18}
          fontFamily={ONDA_DISPLAY_STACK}
          placement={placement}
        />
      );
    }

    default:
      return null;
  }
};
