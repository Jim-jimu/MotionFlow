import React from "react";
import { BarChart, barChartSchema } from "../onda/registry/components/bar-chart/BarChart";
import { BentoGrid, bentoGridSchema } from "../onda/registry/components/bento-grid/BentoGrid";
import type { BentoItem } from "../onda/registry/components/bento-grid/schema";
import { BlurReveal, blurRevealSchema } from "../onda/registry/components/blur-reveal/BlurReveal";
import { CodeBlock, codeBlockSchema } from "../onda/registry/components/code-block/CodeBlock";
import { LowerThird } from "../onda/registry/components/lower-third/LowerThird";
import {
  PulsingIndicator,
  pulsingIndicatorSchema,
} from "../onda/registry/components/pulsing-indicator/PulsingIndicator";
import {
  SpotlightCard,
  spotlightCardSchema,
} from "../onda/registry/components/spotlight-card/SpotlightCard";
import { StatCard, statCardSchema } from "../onda/registry/components/stat-card/StatCard";
import { TitleCard, titleCardSchema } from "../onda/registry/components/title-card/TitleCard";
import { ONDA_BODY_STACK, ONDA_DISPLAY_STACK } from "../onda/fonts";
import { LayerSpec, SceneSpec } from "../shared/types";

interface OndaLayerAdapterProps {
  layer: LayerSpec;
  scene: SceneSpec;
  accentColor: string;
  primaryTextColor: string;
  dimTextColor: string;
  widthPx: number;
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
      { title: "Flow Matching", value: "105M", caption: "Parallel trajectory generation", colSpan: 2, rowSpan: 1, accent: false },
      { title: "Compile", value: "100%", caption: "Zero-<unk> grammar", colSpan: 1, rowSpan: 1, accent: true },
    ];
  }
  return raw
    .split("|")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      // Format: "Title::Value::Caption::colSpan*1" (value/caption/colSpan/*1 optional)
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
}) => {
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
            code: slotText || 'scene fps=30 frames=180;\nlayer hero kind=title_card;',
            title: subSlotText || "scene.mfdsl",
            chrome: true,
            revealLines: true,
            lineDelay: 4,
            fontSize: layer.fontPx ?? 24,
            width: Math.round(widthPx * 0.96),
          })}
        />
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
            padding: 38,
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
