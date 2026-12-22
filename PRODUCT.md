# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React 18 + TypeScript mounting the live `@motionflow/renderer` (`@remotion/player`, `MotionFlowCanvas`, `MotionFlowStoryboard`, and shared kinematics) with an optional local Python bridge API (works completely standalone in the browser with bundled flagship scenes and evaluated model predictions, and upgrades seamlessly when connected to the local Python server for live `ELF-B` MPS/CPU inference, 1ms Python constraint projection, and 1-click 1080p MP4 + 120 BPM procedural audio export).

## Users

- **Primary (Thesis Defense & Academic Reviewers):** Zhejiang University Industrial Design thesis committee advisors and reviewers inspecting how continuous flow matching (`ELF-B`, 105M) and 1ms deterministic spatiotemporal verification solve layout collisions, safe-area violations, and slot loss during MG generation and duration compression (`6s -> 4s / 3s` and `30s` multi-shot storyboards).
- **Primary (Graduation Exhibition Visitors & Motion Designers):** Exhibition visitors and communication designers interacting hands-on with briefs, locking bilingual text/number slots, switching across 6 orthogonal visual & musical design styles (`bauhaus`, `swiss`, `blueprint`, `keynote`, `riso`, `ink`) plus 2.5D `onda`, and dragging total duration to experience instant conflict detection vs. re-choreographed zero-overlap layouts.
- **Secondary (Human Study Participants):** 16–20 participants (design specialists and general viewers) completing randomized, side-by-side double-blind A/B visual evaluations with exportable JSON/CSV rating records for Chapter 4 human-factors analysis.

## Product Purpose

MotionFlow Studio makes spatiotemporal-constrained, editable component motion graphics accessible from natural briefs and locked copy slots, while exposing every frame's geometric and temporal validity transparently. Success means visitors and reviewers can verify in real time—at 30 fps—why naive time scaling or unguided code generation breaks layout readability and how continuous flow matching + deterministic 1ms verification guarantees zero overlap, safe margins, and preserved copy across durations and styles.

## Positioning

Unlike black-box pixel video diffusion (uneditable raster pixels, garbled CJK/numeric text) or slow sequential autoregressive LLM code-writing (thousands of tokens, fragile syntax, full rewrites upon changing duration), MotionFlow decouples mandatory bilingual copy into locked `slots`, generates compact zero-`<unk>` `MF-DSL` trajectories in parallel via a 105M continuous flow model (`ELF-B`), and enforces exact per-frame 2D/2.5D bounding-box, safe-zone, and readable-duration constraints in 1 millisecond before deterministic Remotion vector rendering.

## Operating Context

- Operated live on a laptop/large display at the ZJU Industrial Design graduation exhibition and thesis defense, as well as captured for bilingual (`zh` / `en` one-click toggle, defaulting to Chinese) thesis figures and research demonstrations.
- Two coordinated workspaces within one cohesive application:
  1. **Studio Workbench:** Prompt & locked-slot editor, 6-style + 2.5D selector, live 30fps `@remotion/player` stage with toggleable safe-zone & AABB diagnostic overlay, multi-track layer & multi-shot timeline, interactive `6s -> 4s / 3s` Duration Compression Inspector comparing naive linear scaling failures against MotionFlow's re-choreographed valid timeline, and live bidirectional `MF-DSL` inspector.
  2. **Benchmark & Double-Blind A/B Lab:** Objective dual-track metric explorer (`MotionFlow-Bench` ID/OOD/Duration-Edit & `Code2Video-Compass`) paired with an interactive randomized Left/Right blind A/B evaluation station (4 rating axes + tie option + downloadable participant JSON/CSV results).

## Capabilities and Constraints

- **Live Vector Playback:** Must render actual `SceneSpec` and 30-second `StoryboardSpec` compositions directly in the browser via `@remotion/player` at `1920x1080` (`16:9`, `30 fps`) with frame-accurate scrubbing, zero video-encode wait during editing, and deterministic safe-area/collision overlays.
- **Dual Connectivity Mode:** Must function 100% offline/standalone in pure frontend mode (using in-browser TypeScript `MF-DSL` parser, per-frame AABB/safe-zone validator, constraint projection, flagship 6-style scenes, and real Colab evaluation predictions) AND automatically detect an optional local Python bridge (`http://127.0.0.1:8787`) to unlock live local `ELF-B` (`best_elf_mfdsl_ema_fp16.pt`) sampling and MP4 + stereo score export.
- **Bilingual Toggle:** Instant `中文 / EN` UI chrome switch without losing active scene state, timeline playhead, or A/B study progress.
- **Honest Provenance:** Clearly distinguish curated reference/oracle `MF-DSL` scenes, rule-scaled baselines, autoregressive `T5-Small` outputs, and trained `ELF-B` continuous flow predictions—never mislabeling reference scenes as model outputs.

## Brand Commitments

- **Name:** MotionFlow Studio
- **Academic Attribution:** Graduation Design by Yike Jin (Zhejiang University, Industrial Design; Advisor: Zejian Li).
- **Six Canonical Motion Styles Supported Inside the Stage:** `bauhaus` (V11 Geometric Poster), `swiss` (L33 International Typographic Grid), `blueprint` (L36 Cyanotype Engineering CAD), `keynote` (L42 Dark Tech Launch), `riso` (L28 Risograph Overprint & L40 Data Narrative), `ink` (L19 Oriental Ink & Xuan Paper Negative Space), plus `onda` (2.5D Perspective Stage).

## Evidence on Hand

- Validated `MF-DSL v0.1` grammar, parser, and 1ms spatiotemporal validator in `dsl/` (Python) and `renderer/src/shared/` (TypeScript kinematics).
- Production Remotion 6-style + 2.5D vector & procedural 120 BPM multi-genre audio renderer in `renderer/` and `scripts/score_mfdsl.py`.
- Curated 6-second and 30-second flagship scenes/storyboards in `data/samples/` (`bauhaus_motionflow_30s.json`, `motionflow_6styles_30s.json`, `onda_keynote_25d_30s.json`, `swiss_poster_6s.json`, `blueprint_engine_6s.json`, `keynote_launch_6s.json`, `riso_data_6s.json`, `ink_landscape_6s.json`, `city_commute_draft.json`, `battery_launch_6s.json`).
- `v2.0-multistyle-compositional` dataset & benchmark (`6,180` validated records across 8 splits in `data/datasets/`), with `ELF-B` (105M) and `T5-Small` AR baseline actively training/evaluating on Colab GPU (`results/experiments/v2_benchmark/`).

## Product Principles

1. **Constraint Truth Over Black-Box Magic:** Every spatial margin, layer collision, and readable-frame count is measured per frame and shown directly on the canvas and timeline.
2. **Copy Integrity by Construction:** Locked user numbers, units, and Chinese/English titles remain immutable across style transfers and duration compressions.
3. **Instant Loop, Zero Render Wait:** Editing a slot, nudging a layer, or compressing `6s -> 3s` updates the live 30fps vector stage and constraint report immediately.
4. **Research Rigor Built Into the Interface:** Controlled baselines, failure-bucket diagnostics, and double-blind human evaluation live inside the same workbench rather than disconnected scripts.
