---
name: "MotionFlow Studio"
description: "Soft-sculpted porcelain-and-stone motion instrument for spatiotemporal-constrained component graphics and blind A/B evaluation."
colors:
  ground: "#F4F2EC"
  well: "#EAE6DC"
  well-deep: "#DFDAD0"
  card: "#FCFBF8"
  contour: "#D6D1C4"
  contour-strong: "#B7B0A0"
  ink: "#18191C"
  ink-secondary: "#4B4943"
  ink-muted: "#65625A"
  vermilion: "#C83C1E"
  vermilion-hover: "#AD3116"
  vermilion-soft: "#FCECE7"
  vermilion-ink: "#96260F"
  cobalt: "#12469C"
  cobalt-hover: "#0D377D"
  cobalt-soft: "#E8EFFB"
  cobalt-ink: "#0E377C"
  celadon: "#0E6B4B"
  celadon-soft: "#E5F3EC"
  celadon-ink: "#0A533A"
typography:
  headline:
    fontFamily: "\"Schibsted Grotesk\", \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif"
    fontSize: "1.08rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  metric:
    fontFamily: "\"Schibsted Grotesk\", \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif"
    fontSize: "1.06rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  title:
    fontFamily: "\"Schibsted Grotesk\", \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif"
    fontSize: "1.02rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "\"Schibsted Grotesk\", \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  body-secondary:
    fontFamily: "\"Schibsted Grotesk\", \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif"
    fontSize: "0.82rem"
    fontWeight: 400
    lineHeight: 1.48
  label:
    fontFamily: "\"Schibsted Grotesk\", \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif"
    fontSize: "0.84rem"
    fontWeight: 600
    lineHeight: 1.2
  badge:
    fontFamily: "\"Schibsted Grotesk\", \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif"
    fontSize: "0.76rem"
    fontWeight: 700
    lineHeight: 1.2
    fontFeature: "tnum"
  mono:
    fontFamily: "\"Fira Mono\", monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.52
    fontFeature: "tnum"
rounded:
  shell: "22px"
  card: "16px"
  control: "14px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "18px"
  xl: "24px"
components:
  topbar-atelier:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 14px 8px 18px"
  nav-pill:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "7px 16px"
  nav-pill-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "7px 16px"
  button-primary-vermilion:
    backgroundColor: "{colors.vermilion}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "11px 18px"
    width: "100%"
  button-primary-vermilion-hover:
    backgroundColor: "{colors.vermilion-hover}"
  button-pill:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "7px 14px"
  button-pill-hover:
    backgroundColor: "{colors.well}"
  button-pill-cobalt:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.card}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "7px 14px"
  button-pill-cobalt-hover:
    backgroundColor: "{colors.cobalt-hover}"
  style-swatch-pill:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "7px 9px"
  style-swatch-pill-active:
    backgroundColor: "{colors.cobalt-soft}"
    textColor: "{colors.cobalt-ink}"
  slot-capsule:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "7px 10px"
  slot-capsule-focus:
    backgroundColor: "{colors.card}"
  brief-textarea:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
  atelier-shell:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.shell}"
    padding: "16px"
  clearance-gauge-tile:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 11px"
  clearance-gauge-tile-alert:
    backgroundColor: "{colors.vermilion-soft}"
    textColor: "{colors.vermilion-ink}"
  timeline-capsule-track:
    backgroundColor: "{colors.well}"
    rounded: "{rounded.pill}"
    height: "26px"
  timeline-capsule-bar-cobalt:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0 11px"
  timeline-capsule-bar-celadon:
    backgroundColor: "{colors.celadon}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0 11px"
  timeline-capsule-bar-conflict:
    backgroundColor: "{colors.vermilion}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0 11px"
  verdict-pill-pass:
    backgroundColor: "{colors.celadon-soft}"
    textColor: "{colors.celadon-ink}"
    typography: "{typography.badge}"
    rounded: "{rounded.pill}"
    padding: "4px 11px"
  verdict-pill-fail:
    backgroundColor: "{colors.vermilion-soft}"
    textColor: "{colors.vermilion-ink}"
    typography: "{typography.badge}"
    rounded: "{rounded.pill}"
    padding: "4px 11px"
---

# Design System: MotionFlow Studio

<!-- impeccable:design-map -->
Name: MotionFlow Studio
Colors: primary: vermilion #C83C1E; secondary: cobalt #12469C; tertiary: celadon #0E6B4B; neutral: ground #F4F2EC; primary: vermilion-hover #AD3116; primary: vermilion-soft #FCECE7 (+14 more in the sidecar)
Fonts: Schibsted Grotesk (headline, metric, title, body, body-secondary, label, badge); Fira Mono (mono)
Type sizes: headline 1.08rem, metric 1.06rem, title 1.02rem, body 14px, body-secondary 0.82rem, label 0.84rem, badge 0.76rem, mono 0.75rem
Spacing: xs 6px, sm 10px, md 14px, lg 18px, xl 24px
Radius: shell 22px, card 16px, control 14px, pill 999px
North Star: "The Soft-Sculpted Atelier Motion Instrument"
Rules:
- The Dual-Duty Vermilion Rule. Atelier Vermilion (`#C83C1E`) appears exclusively on the primary synthesis CTA and on active spatiotemporal violation states (hatched conflict timeline bars, `FAIL` badges, and alert gauge tiles on `#FCECE7`); never spend warm red-orange on neut...
- The Three-Plane Porcelain Nesting Rule. Recess interactive wells and input fields into Warm Porcelain (`#F4F2EC`) or Soft-Stone Well (`#EAE6DC`), elevate module shells into Ivory Card (`#FCFBF8`), and separate planes with `1px` Warm-Stone Contours (`#D6D1C4`) rather than dar...
- (+4 more)
Elevation:
- Stage Plinth Shadow: 0 16px 36px -14px rgba(24, 25, 28, 0.18)
- Vermilion CTA Glow: 0 10px 22px -8px rgba(200, 60, 30, 0.38)
- Floating Menu Shadow: 0 18px 38px -12px rgba(24, 25, 28, 0.22)
Don't:
- Don't apply dark-mode slate or neon-glow chrome around the workspace; keep dark `#101114` backing strictly inside the clipped `16:9` `.stage-plinth` and `.ab-stage-frame` viewports.
- Don't place `box-shadow` on `.atelier-shell` cards, `.gauge-tile` blocks, or `.slot-capsule` inputs; restrict shadows to `--shadow-stage`, `--shadow-cta`, and `--shadow-menu`.
- Don't add tracked-out uppercase kickers, numbered eyebrows, or decorative accent pills above `.section-title` headings.
- Don't use one-sided `border-left` or `border-top` accent stripes on cards, alerts, or timeline rows; use full-perimeter `1px` `#D6D1C4` contours or borderless semantic soft-wash floods (`#E5F3EC`, `#E8EFFB`, `#FCECE7`).
- Don't substitute emoji glyphs for interface iconography; use `1.8px–2px` geometric stroke SVGs sized `12px–16px` inline with text labels.
- Don't triple-nest bordered containers (such as wrapping `.gauge-tile` grids or `.atelier-table` inside another `1px`-bordered sub-card inside `.atelier-shell`); use borderless `.bench-flat-pane` columns instead.
- Don't collapse corners below the `14px` control / `16px` card / `22px` shell family into sharp `0px–4px` spreadsheet boxes.
Components (2): Locked Slot Capsule, Brief Composer Textarea
Full: .impeccable/design-full.md (read a section when you need its detail)
