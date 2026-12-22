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

## Overview

**Creative North Star: "The Soft-Sculpted Atelier Motion Instrument"**

MotionFlow Studio treats spatiotemporal motion authoring and human evaluation as a tactile, sunlit industrial instrument rather than a dark-room video timeline. Drawing from Ulm School specification binders and soft-radiused Atelier Rams enclosures, the workspace rests on warm porcelain and matte stone planes where every geometric tolerance—safe margins, bounding-box clearance, readable frame holds, and locked copy slots—is exposed directly beside the live 16:9 vector stage. Generous concentric curves (`22px` outer module shells stepping down to `16px` stage frames, `14px` control tiles, and `999px` capsule tracks) give technical diagnostics an approachable, gallery-object warmth suited for both long design sessions and exhibition floors.

Color and motion act strictly as precision telemetry. The neutral mineral surface recedes so three mineral pigments—Atelier Vermilion, Qiushi Cobalt, and Celadon Clearance—can signal synthesis, active flow trajectories, and verified frame pass/fail states at a glance while six multi-hue motion styles play uncorrupted inside the stage plinth. The visual world explicitly refuses cold dark-neon AI video wrappers, rigid sharp-cornered technical spreadsheets, uppercase eyebrow kickers above headings, one-sided card accent borders, and emoji chrome.

**Key Characteristics:**
- Warm three-plane mineral surfaces (`#F4F2EC` ground, `#EAE6DC` recessed wells, `#FCFBF8` contoured shells) that keep multi-palette vector stages color-accurate in bright rooms.
- Concentric soft-sculpted geometry (`22px` -> `16px` -> `14px` -> `999px`) replacing boxy NLE panes with tactile capsules and rounded control tiles.
- Tri-pigment semantic telemetry pairing Atelier Vermilion (`#C83C1E`) for synthesis and collision alerts, Qiushi Cobalt (`#12469C`) for active flow selection, and Celadon (`#0E6B4B`) for verified zero-overlap clearance.
- Frame-locked bilingual grotesque and monospace typography (`Schibsted Grotesk` with CJK grotesque fallbacks plus tabular `Fira Mono`) anchored to a compact `14px` workbench root.
- Quiet, border-led module hierarchy where ambient drop shadows are reserved strictly for the 16:9 stage plinth, the primary vermilion CTA, and floating popovers.

## Colors

A warm porcelain-and-stone mineral base punctuated by three calibrated industrial pigments—vermilion, cobalt, and celadon—each paired with a dedicated hover shade, borderless soft wash, and high-contrast label ink.

### Primary
- **Atelier Vermilion** (`#C83C1E`): Primary synthesis and duration re-choreography pill CTA fill, text caret color, and hatched collision timeline capsule fill (`vermilion`).
- **Deep Kiln Vermilion** (`#AD3116`): Hover fill for primary vermilion action pills (`vermilion-hover`).
- **Vermilion Blush Wash** (`#FCECE7`): Soft flood surface for collision alert strips, failing clearance gauge tiles, warning provenance pills, and `FAIL` / `CONFLICT` verdict badges (`vermilion-soft`).
- **Vermilion Iron Ink** (`#96260F`): High-contrast text and stroke icon color on Vermilion Blush Wash (`vermilion-ink`).

### Secondary
- **Qiushi Cobalt** (`#12469C`): Active timeline layer capsule fill, active duration and blind-vote pill fill, export action pill fill, range slider `accent-color`, and `2px` keyboard `:focus-visible` outline (`cobalt`).
- **Deep Cobalt** (`#0D377D`): Hover fill on cobalt action pills (`cobalt-hover`).
- **Cobalt Mist Wash** (`#E8EFFB`): Selected style swatch pill surface, selected timeline layer row highlight, projected provenance badge fill, and highlighted benchmark table row fill (`cobalt-soft`).
- **Cobalt Indigo Ink** (`#0E377C`): Text and catalog-code ink inside Cobalt Mist Wash surfaces (`cobalt-ink`).

### Tertiary
- **Celadon Clearance** (`#0E6B4B`): Verified zero-collision MotionFlow capsule bar fill inside the Tolerance Diff Timeline (`celadon`).
- **Celadon Glaze Wash** (`#E5F3EC`): Live Python/ELF bridge status pill surface, `PASS` verdict pill surface, and export completion toast banner (`celadon-soft`).
- **Celadon Pine Ink** (`#0A533A`): High-contrast status text, live status dot, and `PASS` icon ink on Celadon Glaze Wash (`celadon-ink`).

### Neutral
- **Warm Porcelain Ground** (`#F4F2EC`): Application canvas background, scrollbar track, and recessed interactive control tiles including brief textareas, style swatch pills, locked slot capsules, gauge tiles, and `MF-DSL` editors (`ground`).
- **Soft-Stone Well** (`#EAE6DC`): Recessed 16:9 stage well, segmented control tracks, inactive capsule timeline tracks, brand emblem tile, subtle circular buttons, and `1px` internal section dividers (`well`).
- **Deep Stone Well** (`#DFDAD0`): Tactile hover fill for subtle stone circular icon buttons (`well-deep`).
- **Elevated Ivory Card** (`#FCFBF8`): Floating atelier top bar, primary module shells, transport bar, active mode chips, focused input backgrounds, export popover, and crisp reversed text on solid dark/accent fills (`card`).
- **Warm-Stone Contour** (`#D6D1C4`): Standard `1px` full-perimeter hairline border across module shells, stage wells, inputs, swatch pills, and table headers (`contour`).
- **Strong Stone Contour** (`#B7B0A0`): Hover border emphasis on neutral buttons and style pills, plus custom pill scrollbar thumbs (`contour-strong`).
- **Charcoal Ink** (`#18191C`): Primary UI text, active top-level workspace switcher pill fill, and primary play/pause circular transport button fill (`ink`).
- **Secondary Stone Ink** (`#4B4943`): Supporting descriptions, brand metadata, inactive segmented tab labels, timecode readouts, timeline lane labels, and table column headers (`ink-secondary`).
- **Muted Graphite** (`#65625A`): Input placeholder copy, resting style catalog index codes, `0.68rem` timeline beat-scale ruler ticks, and the `0.77rem` workspace colophon footer (`ink-muted`).

### Named Rules

**The Dual-Duty Vermilion Rule.** Atelier Vermilion (`#C83C1E`) appears exclusively on the primary synthesis CTA and on active spatiotemporal violation states (hatched conflict timeline bars, `FAIL` badges, and alert gauge tiles on `#FCECE7`); never spend warm red-orange on neutral navigation, decorative badges, or passing tracks. Audit test: outside the primary synthesis button, any vermilion pixel on screen must correspond to an active constraint failure or naive-baseline collision preview.

**The Three-Plane Porcelain Nesting Rule.** Recess interactive wells and input fields into Warm Porcelain (`#F4F2EC`) or Soft-Stone Well (`#EAE6DC`), elevate module shells into Ivory Card (`#FCFBF8`), and separate planes with `1px` Warm-Stone Contours (`#D6D1C4`) rather than dark drop shadows. Audit test: no two sibling containers may stack pure `#FFFFFF` on `#FFFFFF`, and recessed controls inside an `#FCFBF8` shell must drop to `#F4F2EC` or `#EAE6DC` until focused.

**The Semantic Flood Pill Rule.** Status, provenance, and active selection states flood borderless soft semantic washes (`#E5F3EC` with `#0A533A` for verified pass, `#E8EFFB` with `#0E377C` for projected cobalt focus, `#FCECE7` with `#96260F` for violations) instead of wrapping white chips in thick colored outlines. Audit test: every `.status-pill`, `.provenance-badge`, and `.verdict-pill` renders with `border: none` and derives legibility from its paired soft-wash and deep-ink tokens.

## Typography

**Display / Body / Label-Mono Fonts:** Self-hosted `Schibsted Grotesk` (variable weight `400–700` `.woff2`) paired with clean CJK grotesque fallbacks (`PingFang SC`, `Hiragino Sans GB`, `Noto Sans CJK SC`, `Microsoft YaHei`) handles all bilingual headings, prose, and tactile controls, while self-hosted `Fira Mono` (weights `400` and `500`) renders `MF-DSL` source code, frame counters, slot identifiers, and style index codes. Anchored to a compact `14px` root size with antialiased rendering, the pairing keeps dense Chinese/English technical telemetry crisp without crowding the 16:9 motion stage.

### Hierarchy
- **Workspace Brand & Lab Headline** (`700`, `1.08rem` topbar brand title with `-0.02em` tracking and `1.2` line-height; scaling up to `1.12rem–1.18rem` only on full-width Benchmark and Double-Blind A/B Lab headers): Establishes workspace identity without hero-banner bloat (`headline`).
- **Tabular Metric Readout** (`700`, `1.06rem`, line-height `1.25`, tracking `-0.02em`, `font-variant-numeric: tabular-nums`): Drives the four geometric clearance gauge values (`5.0%`, `0 帧`, `62f / 58f`, `6 / 6`) and dataset summary tiles (`metric`).
- **Module Section Title** (`700`, `1.02rem`, line-height `1.25`, tracking `-0.015em`; `0.94rem–0.96rem` on nested `h3` subsections): Names each sculpted workbench module and subsection directly (`title`).
- **Workbench Body & Brief Copy** (`400`, `14px` root at `1.5` line-height; `0.86rem` at `1.48` line-height inside `.brief-textarea`): Carries natural-language motion briefs and primary table cells (`body`).
- **Secondary Supporting Prose** (`400`, `0.82rem`, line-height `1.48`, `max-width: 68ch` measure; `0.77rem` in `#65625A` on the `.atelier-colophon` footer): Explains slot decoupling, academic attribution, and evaluation instructions in `#4B4943` (`body-secondary`).
- **Tactile Control & Pill Label** (`600`, `0.84rem` on standard action pills and tables; `0.88rem` on top workspace switcher pills and rating axes; `0.9rem` weight `700` on primary vermilion CTA; `0.8rem` on segmented duration, mode, and vote chips; `0.77rem` at `1.28` line-height with unclipped `word-break: keep-all` wrapping on `.style-pill-name`): Keeps interactive capsules legible without truncating style names (`label`).
- **Verdict & Capsule Telemetry Badge** (`700` at `0.76rem` on `PASS` / `CONFLICT` verdict pills; `600` at `0.71rem` inside 26px timeline capsule bars, `tabular-nums`): Packs frame-exact pass/fail telemetry inside compact pills (`badge`).
- **Monospace Code & Frame Timecode** (`Fira Mono`, `400` at `0.75rem`, line-height `1.52`, `tabular-nums`; `0.8rem` weight `600` on transport timecode `F038 / 90`; `0.71rem–0.73rem` on style codes `L33` and frame spans `0..90`; `0.68rem` `#65625A` on `.beat-scale-ruler` marks `0f..90f` and `120BPM`): Renders bidirectional `MF-DSL` trajectories, calibrated timeline rulers, and frame indices with fixed glyph widths (`mono`).

**The Tabular Frame-Lock Rule.** Every live frame counter, percentage margin, duration pill, clearance ratio, and `MF-DSL` coordinate applies `font-variant-numeric: tabular-nums` (via `Fira Mono` or `.tabular` on `Schibsted Grotesk`) so scrubbing at `30 fps` never causes horizontal layout jitter. Audit test: scrubbing the playhead from `F000` to `F180` shifts zero adjacent control pixels in the transport bar, timeline rail, or clearance grid.

**The Kicker-Free Heading Rule.** Module headers open directly with a bold `Schibsted Grotesk` title (`1.02rem`, weight `700`, `-0.015em` tracking) paired inline with a live status pill or compact reset action—never preceded by a tiny tracked-out uppercase eyebrow or numbered kicker label. Audit test: no heading element in the DOM is preceded by an all-caps micro-label sibling.

## Layout

The application shell (`.atelier-app`) centers within a `1680px` maximum width, padded by `12px` top, `18px` horizontal (`lg`), and `24px` bottom (`xl`), with a consistent `14px` vertical gutter (`md`) separating the floating top bar, the active workspace, and the quiet `.atelier-colophon` footer (`padding: 6px 10px 0`, `0.77rem` `#65625A`).

- **Desktop Studio Three-Column Workbench:** `.studio-grid` establishes an asymmetric `350px minmax(0, 1fr) 332px` CSS Grid (`14px` gap, `align-items: start`). The `350px` left rail gives two-column bilingual style titles room to wrap cleanly without ellipsis while stacking the Brief Composer shell `14px` above the Style & Locked Slots shell (with `.slots-list` flowing at `7px` vertical gap without nested scroll clipping); the fluid center column pairs the Soft-Stone Stage Well (`16:9` plinth capped at `max-height: 416px` so the timeline stays above the fold) over the Capsule Tolerance Diff Timeline; the `332px` right rail houses Per-Frame Geometric Clearance, the selected Layer Fine-Tuner, and the `MF-DSL` drawer in one continuous vertical shell subdivided by `1px` `#EAE6DC` top borders (`margin-top: 10px; padding-top: 14px`).
- **Double-Blind A/B Lab & Benchmark Layout:** Switching workspaces transitions to `.lab-stack` (`18px` vertical rhythm) containing side-by-side `1fr 1fr` candidate stages (`16px` gap), a two-column rating-axis grid (`repeat(2, minmax(0, 1fr))`, `10px` gap), and an asymmetric `356px minmax(0, 1fr)` dataset-facts-to-benchmark-table split (`20px` gap) using borderless `.bench-flat-pane` columns (`10px` gap) directly inside `.atelier-shell` so `.gauge-tile` cells and `.atelier-table` never suffer triple-nested card borders.
- **Responsive Breakpoints:**
  - **Tablet Workbench (`1260px` / `@media (max-width: 1260px)`):** Collapses the three-column Studio grid to two columns (`300px minmax(0, 1fr)`) while spanning the right diagnostic rail across the full bottom row (`grid-column: 1 / -1`), and stacks the `356px | 1fr` benchmark split into a single column.
  - **Mobile Stack (`860px` / `@media (max-width: 860px)`):** Tightens outer padding to `8px 10px 18px` and grid gaps to `10px` (`sm`), unwraps `.studio-left-col` via `display: contents` to prioritize task flow (`order: 1` Brief Composer with `min-height: 82px` textarea -> `order: 2` Live Stage & Timeline -> `order: 3` Styles & Slots -> `order: 4` Clearance Inspector), softens the wrapped top bar from `999px` pill to `22px` shell radius, hides secondary brand metadata, stacks dual A/B players to `1fr`, and narrows timeline ruler and lane columns from `112px` to `84px` (`84px minmax(0, 1fr) 44px` on `.beat-scale-ruler`).
- **Spacing Scale Rhythm:** Built around five core intervals—`6px` (`xs`) for tight intra-stack layer tracks and badge gaps, `10px` (`sm`) for internal shell rhythm and rating grids, `14px` (`md`) for primary inter-column and inter-card gutters, `18px` (`lg`) for horizontal frame padding and Lab section stacks, and `24px` (`xl`) for bottom viewport clearance.

## Elevation & Depth

Depth is achieved primarily through **matte tonal recession and `1px` stone contours**, keeping structural cards completely flat (`box-shadow: none`) so visual lift is reserved exclusively for active motion planes, primary synthesis, and transient menus.

### Shadow Vocabulary
- **Stage Plinth Shadow** (`0 16px 36px -14px rgba(24, 25, 28, 0.18)`): Grounds the dark `#101114` 16:9 `@remotion/player` plinth inside its recessed `#EAE6DC` stone well in both Studio and Double-Blind A/B views.
- **Vermilion CTA Glow** (`0 10px 22px -8px rgba(200, 60, 30, 0.38)`): Lifts the primary vermilion synthesis CTA and the active vermilion baseline-conflict toggle pill off the ivory shell with a warm, pigment-matched ambient glow.
- **Floating Menu Shadow** (`0 18px 38px -12px rgba(24, 25, 28, 0.22)`): Separates the absolute-positioned `.export-popover` menu (`z-index: 40`, `min-width: 248px`) cleanly above top-bar controls.

**The Silent Card, Lifted Plinth Rule.** Structural `.atelier-shell` modules, swatch pills, slot capsules, and clearance gauge tiles never carry `box-shadow`; depth on the workbench comes from `1px` Warm-Stone Contours (`#D6D1C4`), recessed `#EAE6DC` wells, and reserving single-declaration ambient shadows strictly for the 16:9 motion plinth, the primary vermilion CTA, and floating popovers. Audit test: inspecting any static `.atelier-shell` or `.gauge-tile` must report `box-shadow: none`.

## Shapes

MotionFlow Studio replaces sharp-cornered engineering boxes with a concentric four-step soft-sculpted radius system where inner radii nest harmoniously inside outer enclosures:

- **Outer Module Shells (`22px` / `shell`):** Frames every primary `.atelier-shell`, the center `.stage-well`, A/B `.ab-candidate-card` enclosures, and the mobile-wrapped `.atelier-topbar`.
- **Framed Plinths & Nested Sub-Cards (`16px` / `card`):** Shapes the clipped `16:9` `.stage-plinth` and `.ab-stage-frame`, the `.tolerance-compare-rail`, `.tuner-controls`, `.axis-card` blocks, and `.export-popover`, maintaining concentric inset alignment inside `22px`-radius shells with `14px–16px` padding.
- **Control Tiles & Editable Wells (`14px` / `control`):** Shapes `.brief-textarea`, `.style-pill` swatch buttons, `.slot-capsule` fields, `.gauge-tile` diagnostic cells, `.shot-capsule-card` tiles, `.conflict-alert-strip` banners, and the `.dsl-editor`.
- **Tactile Pills & Capsule Tracks (`999px` / `pill`):** Shapes the desktop floating `.atelier-topbar`, segmented switchers (`.nav-segmented`, `.mode-switch-row`, `.duration-segmented`, `.vote-pill-group`), action buttons (`.primary-cta-btn`, `.pill-btn`, `.icon-circle-btn`), `.transport-bar`, `.status-pill`, `.verdict-pill`, `13px` `.pigment-drop` dots, and the `26px`-tall `.capsule-track` and `.capsule-bar` timeline lanes.
- **Contour Hairlines & Dividers:** Surfaces use uniform full-perimeter `1px solid #D6D1C4` contours (stepping up to `#B7B0A0` on hover and `#12469C` on focus) and `1px solid #EAE6DC` internal horizontal dividers—never asymmetric `border-left` or `border-top` accent stripes.

## Components

### Sculpted Atelier Top Bar & Segmented Workspace Switcher
A floating pill-shaped instrument header (`min-height: 58px`) that anchors brand identity, workspace switching, live bridge telemetry, language toggle, and artifact export in a single horizontal sweep.
- **Shape & Anatomy:** `999px` pill radius on desktop (`22px` shell radius below `860px`), `#FCFBF8` surface, `1px solid #D6D1C4` contour, `8px 14px 8px 18px` asymmetric padding so the `36px x 36px` (`12px`-radius `#EAE6DC`) geometric brand emblem nests optically on the left.
- **Segmented Nav Pills:** `.nav-segmented` recesses two `.nav-pill` buttons (`7px 16px` padding, `0.88rem` weight `600`, `999px` radius) inside an `#EAE6DC` track with `4px` inset padding.
- **States:** Resting tabs render transparent in `#4B4943`; `:hover` darkens text to `#18191C` over `180ms cubic-bezier(0.16, 1, 0.3, 1)`; `.active` floods `#18191C` with `#FCFBF8` text and `1.8px`-stroke icons; `:focus-visible` draws a `2px solid #12469C` outline at `2px` offset.

### Primary Vermilion Pill CTA & Tactile Pill Buttons
Tactile, spring-damped capsule triggers calibrated so only one primary synthesis action commands maximum chromatic weight while secondary utilities stay quiet.
- **Primary Vermilion CTA (`.primary-cta-btn`):** Full-width `999px` pill (`11px 18px` padding, `0.9rem` weight `700`), `#C83C1E` fill, `#FCFBF8` label with `16px` stroke icon, and `--shadow-cta` glow. Hover shifts to `#AD3116` (`160ms`); `:active` compresses subtly to `transform: scale(0.988)`.
- **Neutral & Cobalt Pill Buttons (`.pill-btn`, `.pill-btn.cobalt`):** `999px` pill (`7px 14px` standard padding; `4px 10px`–`6px 12px` compact inline variants, `0.84rem` weight `600`). Neutral rests on `#FCFBF8` with `1px solid #D6D1C4` border and `#18191C` ink, shifting to `#EAE6DC` background and `#B7B0A0` border on `:hover`. Cobalt variant drops the border for solid `#12469C` fill with `#FCFBF8` ink, darkening to `#0D377D` on `:hover`.
- **Circular Transport Buttons (`.icon-circle-btn`):** `34px x 34px` `999px` circles inside the `#FCFBF8` transport pill; primary play/pause uses `#18191C` fill shifting to `#12469C` on `:hover`, while `.subtle` restart uses `#EAE6DC` shifting to `#DFDAD0`.
- **Focus, Active & Disabled:** All pill buttons compress on press (`scale(0.985)`), expose `2px solid #12469C` `:focus-visible` rings (`2px` offset), and dim to `opacity: 0.52` with `cursor: not-allowed` when `:disabled`.

### Artistic Pigment Swatch Pill
Compact two-column catalog chips (`grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)`, `7px` gap) inside the `350px` left rail that preview each motion style's real three-color palette alongside its full unclipped bilingual title and archival index code (`L33`, `V11`, `L36`, `L42`, `L28`, `L19`, `2.5D`).
- **Shape & Anatomy:** `14px` control radius, `7px 9px` padding (`7px` internal gap), `#F4F2EC` resting ground with `1px solid #D6D1C4` border. Left cluster overlaps three `13px x 13px` `999px` `.pigment-drop` circles (`-4px` negative margin, `1.5px solid #FCFBF8` knockout ring) beside an unclipped `0.77rem` weight `600` (`1.28` line-height, `white-space: normal`, `word-break: keep-all`) style title and `0.71rem` `Fira Mono` code in `#65625A`.
- **States:** `:hover` lifts surface to `#FCFBF8` with `#B7B0A0` border; `.active` floods `#E8EFFB` with `1px solid #12469C` border and shifts both title and monospace code to `#0E377C`; `:focus-visible` adds the `2px` `#12469C` focus ring.

### Locked Slot Capsule & Editable Code/Brief Wells
Recessed porcelain input wells that decouple immutable user copy and bidirectional `MF-DSL` code from generative layout trajectories.
- **Locked Slot Capsule (`.slot-capsule`):** `14px` radius, `7px 10px` padding, `#F4F2EC` background, `1px solid #D6D1C4` contour. Top metadata row (`0.73rem` `#4B4943`) pairs the `Fira Mono` slot key (`t_title`, `t_unit`) with a right-aligned lock label above a borderless `0.85rem` weight `600` `#18191C` text input.
- **Brief Textarea & MF-DSL Drawer (`.brief-textarea`, `.dsl-editor`):** `14px` radius, `#F4F2EC` fill, `1px solid #D6D1C4` contour; Brief uses `10px 12px` padding (`min-height: 76px`, `0.86rem` sans), while `MF-DSL` uses `10px 11px` padding (`min-height: 128px`, `0.75rem` `Fira Mono` at `1.52` line-height).
- **States:** Placeholder copy renders in `#65625A`; `:focus` and `:focus-within` elevate the well background from `#F4F2EC` to `#FCFBF8` while turning the `1px` border to `#12469C` (`160ms cubic-bezier(0.16, 1, 0.3, 1)`), with `#C83C1E` text caret; syntax errors surface immediately below in a `#FCECE7` / `#96260F` `.issue-capsule` (`12px` radius, `8px 10px` padding).

### Sculpted Module Shells, Flat Benchmark Panes & Colophon Footer
The primary structural containers framing authoring controls on the flanks, the live `30 fps` vector stage at center, borderless data splits inside Benchmark views, and the quiet academic colophon below.
- **Atelier Shell & Flat Benchmark Panes (`.atelier-shell`, `.bench-flat-pane`):** `.atelier-shell` uses `22px` shell radius, `#FCFBF8` background, `1px solid #D6D1C4` contour, `16px` padding, `10px` vertical flex gap, and zero drop shadow. Multi-column data sections inside an `.atelier-shell` (such as `.bench-two-col` at `356px minmax(0, 1fr)`, `20px` gap) use borderless `.bench-flat-pane` flex columns (`10px` gap) rather than wrapping `.gauge-tile` grids or `.atelier-table` tables in an extra intermediate bordered box.
- **Stage Well & Plinth (`.stage-well`, `.stage-plinth`):** `.stage-well` drops to `#EAE6DC` (`22px` radius, `1px solid #D6D1C4`, `14px 16px` padding) to cradle the `16:9` `#101114` `.stage-plinth` (`16px` card radius, `--shadow-stage`) between a provenance/audio header bar and the `999px` `#FCFBF8` `.transport-bar` (`6px 12px` padding).
- **Atelier Colophon Footer (`.atelier-colophon`):** Quiet borderless footer row (`margin-top: 2px; padding: 6px 10px 0`, `0.77rem` `#65625A`) pairing academic attribution on the left with `MF-DSL v0.1 · 30 FPS · 120 BPM` in `Fira Mono` on the right.

### Capsule Tolerance Diff Timeline (Signature Component)
A rounded spatiotemporal diagnostic instrument comparing MotionFlow's 1ms constraint-projected choreography directly against naive linear duration scaling beneath a calibrated 120 BPM (`15`-frame) `Fira Mono` frame-scale ruler.
- **Scale Ruler, Comparison Rail & Track Anatomy:** `.tolerance-compare-rail` (`16px` card radius, `#F4F2EC` ground, `1px solid #D6D1C4`, `10px 12px` padding) leads with `.beat-scale-ruler` (`112px minmax(0, 1fr) 54px`, `16px`-tall `.ruler-track` bearing `0.68rem` `#65625A` `Fira Mono` `0f..90f` frame marks and a right-aligned `120BPM` stamp), followed by `112px minmax(0, 1fr) auto` comparison lanes above per-layer `.layer-track-row` lanes (`112px minmax(0, 1fr) 64px`, `12px` row radius). Each `.capsule-track` is a `26px`-tall `999px` `#EAE6DC` trough scored with `1px` vertical beat ticks (`rgba(24, 25, 28, 0.12)` every 15 frames) and a `2px` `rgba(24, 25, 28, 0.55)` playhead needle.
- **Semantic Capsule Bars (`.capsule-bar`):** Inset `4px` from top and bottom (`18px` inner height, `999px` pill radius, `0 11px` padding, `0.71rem` weight `600` `#FCFBF8` label), animating `left` and `width` over `260ms cubic-bezier(0.16, 1, 0.3, 1)`:
  - **Verified MotionFlow Pass (`.celadon`):** Solid `#0E6B4B` capsule paired with a `#E5F3EC` / `#0A533A` `PASS` verdict pill.
  - **Active Selected Layer (`.cobalt`) & Resting Layer (`.stone`):** `#12469C` fill when the layer row is selected (row highlighted in `#E8EFFB` with `#0E377C` monospace ID); `#6B675E` warm stone when unselected and valid.
  - **Hatched Vermilion Conflict (`.vermilion-conflict`):** `#C83C1E` fill overlaid with a `-45deg` `repeating-linear-gradient` (`rgba(252, 251, 248, 0.22)` `0–5px`, transparent `5–10px`) and `Fira Mono` failure callouts (`OVERLAP F052`, `HOLD 58F < 60F`), paired with an interactive `FAIL` verdict pill that scrubs directly to the first colliding frame.

### Geometric Clearance Gauge Tiles & Verdict Pills
A `2x2` diagnostic matrix (`8px` gap) quantifying per-frame spatial margin, collision frame count, minimum readable hold, and locked slot integrity in real time.
- **Shape & Color Roles:** Each `.gauge-tile` uses `14px` control radius, `10px 11px` padding, `#F4F2EC` surface, and `1px solid #D6D1C4` contour, stacking a `0.75rem` `#4B4943` metric label over a `1.06rem` weight `700` tabular readout in `#18191C`.
- **Alert & Verdict States:** Any violated metric switches `.gauge-tile` to `.alert` (`#FCECE7` fill, `#E8B4A7` contour, `#96260F` label and readout), while the module header `.verdict-pill` (`999px` radius, `4px 11px` padding, `0.76rem` weight `700`) flips from `.pass` (`#E5F3EC` / `#0A533A`) to `.fail` (`#FCECE7` / `#96260F`) and reveals `.issue-capsule` diagnostics plus a full-width `#12469C` 1ms auto-repair pill button.

## Do's and Don'ts

### Do:
- **Do** nest surfaces across the three warm mineral planes—`#F4F2EC` ground and input wells, `#EAE6DC` recessed stage and segmented troughs, and `#FCFBF8` `1px`-contoured (`#D6D1C4`) module shells.
- **Do** step corner radii concentrically from `22px` outer `.atelier-shell` containers to `16px` nested plinths/rails, `14px` control tiles, and `999px` pills and timeline capsules.
- **Do** reserve Atelier Vermilion (`#C83C1E`) and Vermilion Blush (`#FCECE7`) strictly for the single primary synthesis CTA and active spatiotemporal collision or hold-duration failures.
- **Do** pair diagonal `-45deg` ivory hatching (`repeating-linear-gradient`) with `#C83C1E` on colliding timeline bars so conflict spans remain distinguishable by pattern as well as hue.
- **Do** enforce `font-variant-numeric: tabular-nums` (via `.tabular` or `Fira Mono`) on every frame counter, duration option, slider value, and clearance metric so `30 fps` playback never jitters layout width.
- **Do** keep keyboard `:focus-visible` rings at `2px solid #12469C` with `2px` offset, and elevate focused textareas and slot capsules from `#F4F2EC` to `#FCFBF8` with a `#12469C` border.

### Don't:
- **Don't** apply dark-mode slate or neon-glow chrome around the workspace; keep dark `#101114` backing strictly inside the clipped `16:9` `.stage-plinth` and `.ab-stage-frame` viewports.
- **Don't** place `box-shadow` on `.atelier-shell` cards, `.gauge-tile` blocks, or `.slot-capsule` inputs; restrict shadows to `--shadow-stage`, `--shadow-cta`, and `--shadow-menu`.
- **Don't** add tracked-out uppercase kickers, numbered eyebrows, or decorative accent pills above `.section-title` headings.
- **Don't** use one-sided `border-left` or `border-top` accent stripes on cards, alerts, or timeline rows; use full-perimeter `1px` `#D6D1C4` contours or borderless semantic soft-wash floods (`#E5F3EC`, `#E8EFFB`, `#FCECE7`).
- **Don't** substitute emoji glyphs for interface iconography; use `1.8px–2px` geometric stroke SVGs sized `12px–16px` inline with text labels.
- **Don't** triple-nest bordered containers (such as wrapping `.gauge-tile` grids or `.atelier-table` inside another `1px`-bordered sub-card inside `.atelier-shell`); use borderless `.bench-flat-pane` columns instead.
- **Don't** collapse corners below the `14px` control / `16px` card / `22px` shell family into sharp `0px–4px` spreadsheet boxes.
