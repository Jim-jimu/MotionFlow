"""Deterministic dataset & benchmark builder for MotionFlow.

Produces two strictly isolated evaluation tracks (see `research_record/2026-12-22_benchmark_and_multiscene_architecture.md`):
1. Track A (`MotionFlow-Bench`):
   - `train.jsonl` (3,200 multi-duration 3s/4s/6s/8s Onda scenes across F1..F6)
   - `val.jsonl` (300 held-out seed validation scenes across F1..F6)
   - `test_id.jsonl` (240 in-distribution scenes across F1..F6, balanced across 3s/4s/6s/8s)
   - `test_ood.jsonl` (120 compositional OOD scenes across unseen families F7, F8)
   - `test_duration_edit.jsonl` (160 paired 6s -> 4s / 3s duration-compression tasks + rule-scaling baseline audit)
   - `negatives_diagnostic.jsonl` (200 categorized negative examples with first failing frame)
2. Track B (`Code2Video-Compass MG-Core` External Public Benchmark, 100% quarantined from training):
   - `c2vc_mg_single_test.jsonl` (80 real-world commercial/typographic/data/UI MG tasks)
   - `c2vc_mg_storyboard_test.jsonl` (40 real-world 24s-30s multi-shot storyboard tasks mapped from `events`)

Every positive scene and storyboard is verified via `assert_t5_safe()` and `validate_scene()` / `validate_storyboard()`.
"""

from __future__ import annotations

import copy
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import (  # noqa: E402
    CameraSpec,
    ChecksSpec,
    LayerSpec,
    SceneSpec,
    ShotSpec,
    StoryboardSpec,
    assert_t5_safe,
    format_mfdsl,
    parse_mfdsl,
    scale_scene_duration,
    validate_mfdsl,
    validate_scene,
    validate_storyboard,
)

RAW_C2VC_PATH = REPO_ROOT / "data" / "raw" / "code2video_compass" / "t2v_records.jsonl"
OUT_DIR = REPO_ROOT / "data" / "datasets"

COMMERCIAL_MG_CATEGORIES = {
    "Branding & Promotional Motion",
    "Kinetic Typography",
    "UI & Product Motion",
    "Data & Infographic Animation",
    "Title Sequences",
    "Broadcast & Show Graphics",
}
EXCLUDED_CATEGORIES = {
    "Illustrative & Character Narrative",
    "3D Motion",
    "Abstract & Experimental Motion",
}

ONDA_PALETTES: list[tuple[str, list[str]]] = [
    ("rose_obsidian", ["#08080A", "#D96B82", "#F2F2F4", "#8E8E98"]),
    ("emerald_carbon", ["#070909", "#10B981", "#F2F4F3", "#8A9691"]),
    ("cobalt_slate", ["#080B12", "#4F8CFF", "#F2F5FA", "#8C96A8"]),
    ("amber_graphite", ["#0A0908", "#F59E0B", "#F5F3F0", "#9A938C"]),
    ("violet_ink", ["#09080E", "#9B7BFF", "#F3F1F8", "#908BA0"]),
    ("cyan_midnight", ["#060B0E", "#22D3EE", "#EFF7F9", "#8699A2"]),
    ("coral_onyx", ["#0A0808", "#F97360", "#F6F2F1", "#988D8A"]),
    ("qiushi_blue", ["#070D18", "#3B82F6", "#F0F6FF", "#8CA0BC"]),
]

CURATED_BRAND_SEEDS: list[dict[str, Any]] = [
    {
        "brand": "MotionFlow",
        "eyebrow": "CONTINUOUS FLOW ENGINE",
        "subtitle": "PARALLEL SCENE GENERATION",
        "quote": "Every Frame Verified.",
        "metric_val": 98,
        "metric_unit": "%",
        "metric_lbl": "FIRST-PASS VALIDITY",
        "bars_lbl": "Flow 105M|Base Flow|Qwen 9B|Rule Scale",
        "bars_val": [98, 89, 72, 54],
        "spot_title": "Zero Unk Grammar",
        "spot_body": "T5-SAFE COMPILER|Deterministic 1ms AABB checks across every frame.",
        "bento": "Backbone::105M::Continuous velocity field::2|Compile::100%::Zero-unk MF-DSL*1|Steps::32f::Parallel ODE solver::1|Output::1080p::Deterministic Remotion::2",
        "code": "scene fps=30 frames=180 safe=0.08;\nlayer hero kind=title_card show=0..90;\ncheck readable=20;",
        "code_file": "motionflow.mfdsl",
        "role": "ZJU INDUSTRIAL DESIGN",
    },
    {
        "brand": "VoltEdge Pro",
        "eyebrow": "SILICON-CARBON POWER",
        "subtitle": "HIGH DENSITY BATTERY ARCHITECTURE",
        "quote": "Beyond All Day.",
        "metric_val": 48,
        "metric_unit": "h",
        "metric_lbl": "CONTINUOUS ENDURANCE",
        "bars_lbl": "VoltEdge|Gen3 Pro|Ultra Air|Standard",
        "bars_val": [96, 78, 64, 49],
        "spot_title": "Fast Charge 85%",
        "spot_body": "15 MIN BOOST|Adaptive thermal loop preserves 96% cell health.",
        "bento": "Capacity::6200mAh::Silicon-carbon anode::2|Charge::85%::Fifteen minute boost*1|Cycles::1200::Thermal guard::1|Mass::184g::Aerospace unibody::2",
        "code": "scene fps=30 frames=180 safe=0.08;\nlayer kpi kind=stat_card val=48;\ncheck readable=24;",
        "code_file": "power_spec.mfdsl",
        "role": "HARDWARE LAUNCH KEYNOTE",
    },
    {
        "brand": "GrayCode AI",
        "eyebrow": "AGENTIC WORKSPACE",
        "subtitle": "ONE IDEA ONE REPOSITORY",
        "quote": "Ship Without Friction.",
        "metric_val": 64,
        "metric_unit": "x",
        "metric_lbl": "FASTER BRANCH VERIFICATION",
        "bars_lbl": "GrayCode|Cloud IDE|Local CLI|Legacy CI",
        "bars_val": [95, 79, 68, 44],
        "spot_title": "Parallel Sandboxes",
        "spot_body": "ZERO MERGE DRIFT|Isolated git worktrees verify tests before review.",
        "bento": "Agents::8x::Parallel worktree execution::2|Latency::12ms::Incremental AST index*1|Safety::100%::Sandbox policy::1|Sync::Live::Desktop and Web::2",
        "code": "scene fps=30 frames=180 safe=0.08;\nlayer code kind=code_block show=0..180;\ncheck readable=20;",
        "code_file": "workspace.mfdsl",
        "role": "DEVELOPER PLATFORM RELEASE",
    },
    {
        "brand": "Aether Grid",
        "eyebrow": "RENEWABLE TELEMETRY",
        "subtitle": "AUTONOMOUS MICROGRID DISPATCH",
        "quote": "Clean Peak Stability.",
        "metric_val": 94,
        "metric_unit": "%",
        "metric_lbl": "PEAK LOAD RENEWABLE SHARE",
        "bars_lbl": "Aether AI|Smart Grid|Hybrid|Static",
        "bars_val": [94, 81, 63, 47],
        "spot_title": "Sub-Second Balance",
        "spot_body": "GRID TELEMETRY|Predictive storage routing flattens evening surges.",
        "bento": "Nodes::2400::Distributed inverter mesh::2|Uptime::99.9%::Zero brownout dispatch*1|Response::8ms::Edge frequency lock::1|Carbon::-62%::Annual fleet reduction::2",
        "code": "scene fps=30 frames=180 safe=0.08;\nlayer grid kind=bento_grid val=3;\ncheck readable=20;",
        "code_file": "dispatch.mfdsl",
        "role": "CLIMATE SYSTEMS REPORT",
    },
    {
        "brand": "Lumina Studio",
        "eyebrow": "DESIGN SYSTEM TOKENS",
        "subtitle": "TYPOGRAPHY IN MOTION",
        "quote": "Clarity Meets Rhythm.",
        "metric_val": 92,
        "metric_unit": "%",
        "metric_lbl": "DESIGNER BLIND PREFERENCE",
        "bars_lbl": "Lumina|System UI|Template|Raw LLM",
        "bars_val": [92, 76, 61, 38],
        "spot_title": "Optical Easing",
        "spot_body": "SPRING HARMONICS|Cohesive typography and restrained accent contrast.",
        "bento": "Display::Clash::Editorial display hierarchy::2|Motion::30fps::Damped spring physics*1|Safe::8%::Broadcast margin lock::1|Themes::8x::Curated obsidian palettes::2",
        "code": "scene fps=30 frames=180 safe=0.08;\nlayer card kind=spotlight_card show=0..180;\ncheck readable=20;",
        "code_file": "design_tokens.mfdsl",
        "role": "CREATIVE TOOLS SHOWCASE",
    },
    {
        "brand": "PulseQuant",
        "eyebrow": "LOW-LATENCY ANALYTICS",
        "subtitle": "REALTIME STREAMING ENGINE",
        "quote": " Millisecond Insight.",
        "metric_val": 87,
        "metric_unit": "%",
        "metric_lbl": "QUERY TAIL LATENCY DROP",
        "bars_lbl": "PulseQuant|Columnar|InMemory|Batch SQL",
        "bars_val": [97, 82, 69, 41],
        "spot_title": "Vectorized Scans",
        "spot_body": "SIMD PIPELINE|Zero-copy arrow buffers sustain 4M events per second.",
        "bento": "Throughput::4M/s::Zero-copy stream ingest::2|P99::3ms::Sub-frame dashboard sync*1|Compression::6x::Delta dictionary::1|Alerts::Live::Anomaly guard::2",
        "code": "scene fps=30 frames=180 safe=0.08;\nlayer bars kind=onda_chart data=97,82,69;\ncheck readable=20;",
        "code_file": "telemetry.mfdsl",
        "role": "DATA INFRASTRUCTURE SUMMIT",
    },
]


def sanitize_t5_ascii(text: str, max_len: int = 36) -> str:
    """Normalizes arbitrary text into 100% T5-safe single-line ASCII without `{}` `<>` or Unicode."""
    cleaned = (
        text.replace("·", "-")
        .replace("—", "-")
        .replace("–", "-")
        .replace("’", "'")
        .replace("‘", "'")
        .replace("“", '"')
        .replace("”", '"')
    )
    cleaned = re.sub(r"[{}<>\\~^`\n\r\t;|]", " ", cleaned)
    cleaned = "".join(ch if 32 <= ord(ch) < 127 else " " for ch in cleaned)
    cleaned = " ".join(cleaned.split())
    if not cleaned:
        return "MOTION GRAPHICS"
    if len(cleaned) > max_len:
        cut = cleaned[:max_len].rsplit(" ", 1)[0]
        cleaned = cut if len(cut) >= 6 else cleaned[:max_len]
    return cleaned.strip()


def approx_t5_tokens(text: str) -> int:
    """Empirical upper-bound estimator calibrated against `google-t5/t5-small` on MF-DSL
    (probe ground truth: 350 chars -> 147 tokens [0.420/char]; 1005 chars -> 405 tokens [0.403/char]).
    """
    return int(len(text) * 0.43) + 6


def extract_seed_from_c2vc(record: dict[str, Any], rng: random.Random) -> dict[str, Any]:
    """Extracts realistic brand/product copy & metrics from a Code2Video-Compass record."""
    prompt = record.get("prompt", "")
    quotes = [
        sanitize_t5_ascii(q, 24)
        for q in re.findall(r"[\x27\"]([A-Za-z0-9][^\x27\"\n]{2,34})[\x27\"]", prompt)
    ]
    quotes = [q for q in quotes if len(q) >= 3 and not q.startswith("#")]

    events = [sanitize_t5_ascii(ev, 34) for ev in record.get("events", []) if ev]
    cats = record.get("video_categories", ["Branding & Promotional Motion"])

    brand = quotes[0] if quotes else (events[0][:14] if events else "NovaFlow")
    if len(brand) > 14:
        brand = brand[:14].rsplit(" ", 1)[0] or brand[:14]

    subtitle = (
        quotes[1].upper()
        if len(quotes) > 1 and len(quotes[1]) <= 28
        else (events[0].upper()[:28] if events else "NEXT-GEN MOTION SYSTEM")
    )
    eyebrow = sanitize_t5_ascii(cats[0].upper(), 26)
    quote = quotes[2] if len(quotes) > 2 and len(quotes[2]) <= 20 else (
        events[1][:20] if len(events) > 1 else "Precision in Motion."
    )

    val = rng.choice([48, 64, 75, 85, 92, 95, 98, 99])
    unit = rng.choice(["%", "x", "h", "ms"])
    b1 = max(82, min(99, val if unit == "%" else rng.randint(88, 98)))
    b2 = b1 - rng.randint(11, 18)
    b3 = b2 - rng.randint(10, 16)
    b4 = max(28, b3 - rng.randint(10, 16))

    ev_a = sanitize_t5_ascii(events[0] if len(events) > 0 else "Core Architecture", 20)
    ev_b = sanitize_t5_ascii(events[1] if len(events) > 1 else "Parallel Pipeline", 20)
    ev_c = sanitize_t5_ascii(events[2] if len(events) > 2 else "Verified Timing", 20)

    return {
        "source_task_id": record.get("task_id"),
        "brand": brand,
        "eyebrow": eyebrow,
        "subtitle": subtitle[:28],
        "quote": quote[:20],
        "metric_val": val,
        "metric_unit": unit,
        "metric_lbl": sanitize_t5_ascii(ev_b.upper(), 22),
        "bars_lbl": f"{brand[:12]}|Pro Tier|Baseline|Legacy",
        "bars_val": [b1, b2, b3, b4],
        "spot_title": sanitize_t5_ascii(ev_a, 20),
        "spot_body": f"{eyebrow[:18]}|{ev_c} with deterministic frame timing.",
        "bento": (
            f"Core::{val}{unit}::{ev_a}::2|"
            f"Verify::100%::Zero-overlap layout*1|"
            f"Cadence::30fps::{ev_b}::1|"
            f"Delivery::1080p::{ev_c}::2"
        ),
        "code": "scene fps=30 frames=180 safe=0.08;\nlayer hero kind=title_card show=0..90;\ncheck readable=20;",
        "code_file": "scene_spec.mfdsl",
        "role": eyebrow[:30],
    }


def build_condition_string(
    task: str,
    family: str,
    scene: SceneSpec,
    extra_meta: str = "",
) -> str:
    """Formats a 100% T5-safe single-line condition prefix `< 110 tokens`."""
    header = [
        "cond",
        f"task={task}",
        f"fam={family}",
        f"frames={scene.frames}",
        f"safe={scene.safe:g}",
        f"atmo={scene.atmo or 'mesh'}",
        "pal=" + ",".join(scene.palette),
    ]
    if extra_meta:
        header.append(extra_meta)
    stmts = [" ".join(header)]
    for k, v in scene.slots.items():
        preview = sanitize_t5_ascii(v.replace("::", " "), max_len=16).replace('"', "")
        stmts.append(f's {k}={len(v)}:"{preview}"')
    cond = "; ".join(stmts) + ";"
    assert_t5_safe(cond)
    return cond


def synthesize_family_scene(
    family: str,
    frames: int,
    seed_info: dict[str, Any],
    rng: random.Random,
    palette_override: list[str] | None = None,
) -> SceneSpec:
    """Synthesizes an Onda-grade multi-duration scene (`90`, `120`, `180`, or `240` frames)
    whose beat structure and spatial layout genuinely adapt to the duration budget.
    """
    _, pal_default = rng.choice(ONDA_PALETTES)
    palette = list(palette_override) if palette_override else list(pal_default)
    atmo = rng.choice(["stage3d", "stage3d", "mesh", "grid"])
    safe = 0.08
    min_read = 18 if frames <= 90 else 20
    cam = CameraSpec(
        zoom=(round(rng.uniform(0.94, 0.97), 2), round(rng.uniform(1.00, 1.02), 2)),
        rx=(rng.choice([6, 8, 9]), rng.choice([1, 2])),
        ry=(rng.choice([-6, -5, 5, 6]), rng.choice([-1, 0, 1])),
        pan=((0.0, 0.0), (0.0, 0.0)),
    )

    jx = round(rng.uniform(-0.015, 0.015), 3)
    jy = round(rng.uniform(-0.012, 0.012), 3)

    if family == "F1_brand_reveal":
        if frames >= 160:
            cut = round(frames * 0.54)
            slots = {
                "t_pill": seed_info["eyebrow"],
                "t_hero": seed_info["brand"],
                "t_sub": seed_info["subtitle"],
                "t_quote": seed_info["quote"],
                "t_name": seed_info["brand"],
                "t_role": seed_info["role"],
            }
            layers = [
                LayerSpec("pill", "pulse_pill", (0, cut), slot="t_pill", fade_out=(cut - 12, cut), center=(0.5, round(0.24 + jy, 3)), font_px=19, color=1),
                LayerSpec("hero", "title_card", (2, cut + 2), slot="t_hero", sub_slot="t_sub", val=1, fade_out=(cut - 10, cut + 2), center=(0.5, round(0.53 + jy, 3)), font_px=116, color=1),
                LayerSpec("quote", "blur_text", (cut - 6, frames), slot="t_quote", center=(0.5, 0.45), font_px=64, color=2),
                LayerSpec("credit", "lower_third", (cut, frames), slot="t_name", sub_slot="t_role", center=(0.31, 0.82), font_px=32, color=1),
            ]
            checks = ChecksSpec(min_read, [("pill", "hero"), ("quote", "credit")])
        else:
            # Compact single-beat spatial lockup for 3s (90f) / 4s (120f)
            slots = {
                "t_pill": seed_info["eyebrow"],
                "t_hero": seed_info["brand"],
                "t_sub": seed_info["subtitle"],
                "t_name": seed_info["brand"],
                "t_role": seed_info["role"],
            }
            layers = [
                LayerSpec("pill", "pulse_pill", (0, frames), slot="t_pill", center=(0.5, 0.21), font_px=19, color=1),
                LayerSpec("hero", "title_card", (2, frames), slot="t_hero", sub_slot="t_sub", val=1, center=(0.5, 0.49), font_px=108, color=1),
                LayerSpec("credit", "lower_third", (6, frames), slot="t_name", sub_slot="t_role", center=(0.31, 0.83), font_px=30, color=1),
            ]
            checks = ChecksSpec(min_read, [("pill", "hero"), ("hero", "credit")])

    elif family == "F2_kpi_chart_split":
        if frames >= 160:
            cut = round(frames * 0.46)
            slots = {
                "t_hero": seed_info["brand"],
                "t_sub": seed_info["subtitle"],
                "t_unit": seed_info["metric_unit"],
                "t_lbl": seed_info["metric_lbl"],
                "t_bars": seed_info["bars_lbl"],
            }
            layers = [
                LayerSpec("intro", "title_card", (0, cut), slot="t_hero", sub_slot="t_sub", val=1, fade_out=(cut - 12, cut), center=(0.5, 0.51), font_px=112, color=1),
                LayerSpec("kpi", "stat_card", (cut - 8, frames), slot="t_unit", sub_slot="t_lbl", val=seed_info["metric_val"], center=(round(0.29 + jx * 0.5, 3), 0.53), font_px=138, color=1),
                LayerSpec("bars", "onda_chart", (cut - 4, frames), slot="t_bars", data=list(seed_info["bars_val"]), center=(round(0.69 + jx * 0.5, 3), 0.53), size=(0.38, 0.28), font_px=21, color=1),
            ]
            checks = ChecksSpec(min_read, [("kpi", "bars")])
        else:
            # Spatial co-location for 3s / 4s so all slots remain readable >= 20f
            slots = {
                "t_head": f"{seed_info['brand']} - {seed_info['eyebrow'][:14]}",
                "t_unit": seed_info["metric_unit"],
                "t_lbl": seed_info["metric_lbl"],
                "t_bars": seed_info["bars_lbl"],
            }
            layers = [
                LayerSpec("head", "blur_text", (0, frames), slot="t_head", center=(0.5, 0.20), font_px=46, color=2),
                LayerSpec("kpi", "stat_card", (2, frames), slot="t_unit", sub_slot="t_lbl", val=seed_info["metric_val"], center=(0.29, 0.58), font_px=132, color=1),
                LayerSpec("bars", "onda_chart", (4, frames), slot="t_bars", data=list(seed_info["bars_val"]), center=(0.69, 0.58), size=(0.38, 0.28), font_px=21, color=1),
            ]
            checks = ChecksSpec(min_read, [("head", "kpi"), ("head", "bars"), ("kpi", "bars")])

    elif family == "F3_product_spotlight":
        if frames >= 160:
            cut = round(frames * 0.44)
            slots = {
                "t_hero": seed_info["brand"],
                "t_sats": "T5 Embed|Flow ODE|2.5D AABB|Onda UI|Batch 8x",
                "t_sp_t": seed_info["spot_title"],
                "t_sp_b": seed_info["spot_body"],
                "t_tag": seed_info["eyebrow"],
            }
            layers = [
                LayerSpec("graph", "node_graph", (0, frames), slot="t_hero", sub_slot="t_sats", z=0.0, tilt=(2, 4), center=(0.33, 0.54), size=(0.40, 0.44), font_px=24, color=1),
                LayerSpec("spot", "spotlight_card", (8, frames), slot="t_sp_t", sub_slot="t_sp_b", z=0.2, tilt=(2, -4), center=(0.70, 0.56), size=(0.28, 0.34), color=1),
                LayerSpec("tag", "callout", (cut - 10, frames), slot="t_tag", z=0.6, center=(0.68, 0.22), font_px=18, color=1),
            ]
            checks = ChecksSpec(min_read, [("graph", "spot"), ("spot", "tag")])
        else:
            slots = {
                "t_pill": seed_info["eyebrow"],
                "t_unit": seed_info["metric_unit"],
                "t_lbl": seed_info["metric_lbl"],
                "t_sp_t": seed_info["spot_title"],
                "t_sp_b": seed_info["spot_body"],
            }
            layers = [
                LayerSpec("pill", "pulse_pill", (0, frames), slot="t_pill", z=0.5, center=(0.5, 0.20), font_px=18, color=1),
                LayerSpec("stat", "stat_card", (2, frames), slot="t_unit", sub_slot="t_lbl", val=seed_info["metric_val"], z=0.1, tilt=(2, 3), center=(0.31, 0.56), font_px=132, color=1),
                LayerSpec("spot", "spotlight_card", (4, frames), slot="t_sp_t", sub_slot="t_sp_b", z=0.1, tilt=(2, -3), center=(0.70, 0.56), size=(0.28, 0.32), color=1),
            ]
            checks = ChecksSpec(min_read, [("pill", "stat"), ("stat", "spot")])

    elif family == "F4_bento_architecture":
        if frames >= 160:
            cut = round(frames * 0.44)
            slots = {
                "t_hero": seed_info["brand"],
                "t_sub": seed_info["subtitle"],
                "t_bento": seed_info["bento"],
                "t_name": seed_info["brand"],
                "t_role": seed_info["role"],
            }
            layers = [
                LayerSpec("intro", "title_card", (0, cut), slot="t_hero", sub_slot="t_sub", val=1, fade_out=(cut - 12, cut), center=(0.5, 0.51), font_px=112, color=1),
                LayerSpec("bento", "bento_grid", (cut - 6, frames), slot="t_bento", val=3, center=(0.5, 0.46), size=(0.58, 0.44), font_px=25, color=1),
                LayerSpec("credit", "lower_third", (cut, frames), slot="t_name", sub_slot="t_role", center=(0.39, 0.84), font_px=31, color=1),
            ]
            checks = ChecksSpec(min_read, [("bento", "credit")])
        else:
            slots = {
                "t_head": seed_info["brand"],
                "t_bento": seed_info["bento"],
            }
            layers = [
                LayerSpec("head", "blur_text", (0, frames), slot="t_head", center=(0.5, 0.19), font_px=52, color=2),
                LayerSpec("bento", "bento_grid", (4, frames), slot="t_bento", val=3, center=(0.5, 0.58), size=(0.60, 0.46), font_px=25, color=1),
            ]
            checks = ChecksSpec(min_read, [("head", "bento")])

    elif family == "F5_dev_code_workflow":
        if frames >= 160:
            slots = {
                "t_cmd": f"colab run --gpu L4 {seed_info['code_file']}",
                "t_out": f"zsh - motionflow|OK T5 zero-unk verified|OK {seed_info['metric_val']}{seed_info['metric_unit']} {seed_info['metric_lbl']}",
                "t_curve": f"{seed_info['spot_title']}|+24% Gain",
                "t_ticks": "2f|8f|16f|32f",
                "t_tag": seed_info["eyebrow"],
            }
            layers = [
                LayerSpec("term", "terminal", (0, frames), slot="t_cmd", sub_slot="t_out", z=0.0, tilt=(2, 4), center=(0.31, 0.55), size=(0.35, 0.35), font_px=18, color=1),
                LayerSpec("curve", "line_chart", (6, frames), slot="t_curve", sub_slot="t_ticks", data=[45, 61, 74, 84, 91, 96], z=0.0, tilt=(2, -4), center=(0.69, 0.55), size=(0.34, 0.38), font_px=21, color=1),
                LayerSpec("tag", "callout", (28, frames), slot="t_tag", z=0.5, center=(0.34, 0.22), font_px=18, color=1),
                LayerSpec("ptr", "cursor", (26, frames), z=1.0, path=((0.80, 0.80), (0.69, 0.52)), color=1),
            ]
            checks = ChecksSpec(min_read, [("term", "curve"), ("term", "tag")])
        else:
            slots = {
                "t_pill": seed_info["eyebrow"],
                "t_code": seed_info["code"],
                "t_file": seed_info["code_file"],
                "t_sp_t": seed_info["spot_title"],
                "t_sp_b": seed_info["spot_body"],
            }
            layers = [
                LayerSpec("pill", "pulse_pill", (0, frames), slot="t_pill", z=0.5, center=(0.5, 0.20), font_px=18, color=1),
                LayerSpec("code", "code_block", (2, frames), slot="t_code", sub_slot="t_file", z=0.0, tilt=(2, 3), center=(0.33, 0.56), size=(0.40, 0.36), font_px=20, color=1),
                LayerSpec("spot", "spotlight_card", (4, frames), slot="t_sp_t", sub_slot="t_sp_b", z=0.1, tilt=(2, -3), center=(0.71, 0.56), size=(0.28, 0.33), color=1),
            ]
            checks = ChecksSpec(min_read, [("pill", "code"), ("code", "spot")])

    elif family == "F6_three_beat_trailer":
        # Our signature multi-beat flagship family ( specifically stresses 6s -> 4s / 3s compression! )
        slots = {
            "t_hero": seed_info["brand"],
            "t_sub": seed_info["subtitle"],
            "t_unit": seed_info["metric_unit"],
            "t_lbl": seed_info["metric_lbl"],
            "t_bars": seed_info["bars_lbl"],
            "t_name": seed_info["brand"],
            "t_role": seed_info["role"],
        }
        if frames >= 170:
            # 3 sequential beats across 6s (180f) or 8s (240f)
            b1_end = round(frames * 0.355)
            b2_start = b1_end - 8
            b2_end = round(frames * 0.69)
            b3_start = b2_end - 8
            layers = [
                LayerSpec("hero", "title_card", (0, b1_end), slot="t_hero", sub_slot="t_sub", val=1, fade_out=(b1_end - 12, b1_end), center=(0.5, 0.52), font_px=112, color=1),
                LayerSpec("kpi", "stat_card", (b2_start, b2_end), slot="t_unit", sub_slot="t_lbl", val=seed_info["metric_val"], fade_out=(b2_end - 12, b2_end), center=(0.29, 0.52), font_px=138, color=1),
                LayerSpec("bars", "onda_chart", (b2_start + 2, b2_end), slot="t_bars", data=list(seed_info["bars_val"]), fade_out=(b2_end - 12, b2_end), center=(0.69, 0.52), size=(0.38, 0.28), font_px=21, color=1),
                LayerSpec("outro", "title_card", (b3_start, frames), slot="t_hero", sub_slot="t_sub", val=1, center=(0.5, 0.45), font_px=96, color=1),
                LayerSpec("credit", "lower_third", (b3_start + 4, frames), slot="t_name", sub_slot="t_role", center=(0.31, 0.83), font_px=31, color=1),
            ]
            checks = ChecksSpec(20, [("kpi", "bars"), ("outro", "credit")])
        elif frames >= 115:
            # Re-choreographed into 2 clean beats for 4s (120f) preserving ALL 7 slots!
            layers = [
                LayerSpec("hero", "title_card", (0, 62), slot="t_hero", sub_slot="t_sub", val=1, fade_out=(50, 62), center=(0.5, 0.52), font_px=104, color=1),
                LayerSpec("kpi", "stat_card", (54, frames), slot="t_unit", sub_slot="t_lbl", val=seed_info["metric_val"], center=(0.29, 0.44), font_px=128, color=1),
                LayerSpec("bars", "onda_chart", (56, frames), slot="t_bars", data=list(seed_info["bars_val"]), center=(0.69, 0.44), size=(0.38, 0.26), font_px=20, color=1),
                LayerSpec("credit", "lower_third", (58, frames), slot="t_name", sub_slot="t_role", center=(0.31, 0.83), font_px=30, color=1),
            ]
            checks = ChecksSpec(20, [("kpi", "bars"), ("kpi", "credit"), ("bars", "credit")])
        else:
            # Re-choreographed into 1 unified non-overlapping 4-zone spatial layout for 3s (90f) preserving ALL 7 slots!
            layers = [
                LayerSpec("hero", "title_card", (0, frames), slot="t_hero", sub_slot="t_sub", val=0, center=(0.5, 0.22), font_px=64, color=1),
                LayerSpec("kpi", "stat_card", (2, frames), slot="t_unit", sub_slot="t_lbl", val=seed_info["metric_val"], center=(0.29, 0.54), font_px=112, color=1),
                LayerSpec("bars", "onda_chart", (4, frames), slot="t_bars", data=list(seed_info["bars_val"]), center=(0.69, 0.54), size=(0.38, 0.24), font_px=20, color=1),
                LayerSpec("credit", "lower_third", (6, frames), slot="t_name", sub_slot="t_role", center=(0.31, 0.84), font_px=28, color=1),
            ]
            checks = ChecksSpec(20, [("hero", "kpi"), ("hero", "bars"), ("kpi", "bars"), ("kpi", "credit")])

    elif family == "F7_code_to_chart_ood":
        # Held-out OOD compositional family 1: CodeBlock (left) + BarChart (right) + LowerThird
        slots = {
            "t_code": seed_info["code"],
            "t_file": seed_info["code_file"],
            "t_bars": seed_info["bars_lbl"],
            "t_name": seed_info["brand"],
            "t_role": seed_info["role"],
        }
        layers = [
            LayerSpec("code", "code_block", (0, frames), slot="t_code", sub_slot="t_file", center=(0.32, 0.46), size=(0.40, 0.35), font_px=20, color=1),
            LayerSpec("bars", "onda_chart", (4, frames), slot="t_bars", data=list(seed_info["bars_val"]), center=(0.71, 0.46), size=(0.33, 0.26), font_px=20, color=1),
            LayerSpec("credit", "lower_third", (8, frames), slot="t_name", sub_slot="t_role", center=(0.31, 0.82), font_px=29, color=1),
        ]
        checks = ChecksSpec(min_read, [("code", "bars"), ("code", "credit")])

    elif family == "F8_dual_spotlight_bento_ood":
        # Held-out OOD compositional family 2: SpotlightCard (left) + BentoGrid (right) + PulsePill (top)
        slots = {
            "t_pill": seed_info["eyebrow"],
            "t_sp_t": seed_info["spot_title"],
            "t_sp_b": seed_info["spot_body"],
            "t_bento": seed_info["bento"],
        }
        layers = [
            LayerSpec("pill", "pulse_pill", (0, frames), slot="t_pill", center=(0.5, 0.20), font_px=18, color=1),
            LayerSpec("spot", "spotlight_card", (2, frames), slot="t_sp_t", sub_slot="t_sp_b", center=(0.27, 0.56), size=(0.27, 0.34), color=1),
            LayerSpec("bento", "bento_grid", (6, frames), slot="t_bento", val=2, center=(0.66, 0.56), size=(0.42, 0.41), font_px=22, color=1),
        ]
        checks = ChecksSpec(min_read, [("pill", "spot"), ("pill", "bento"), ("spot", "bento")])

    else:
        raise ValueError(f"Unknown template family: {family}")

    return SceneSpec(
        fps=30,
        frames=frames,
        size=(1920, 1080),
        safe=safe,
        palette=palette,
        slots=slots,
        layers=layers,
        checks=checks,
        theme="mg",
        style="onda",
        atmo=atmo,
        cam=cam,
    )


def make_negative_samples(positive_records: list[dict[str, Any]], rng: random.Random) -> list[dict[str, Any]]:
    """Generates 200 categorized negative examples (50 syntax, 50 semantic, 50 spatial, 50 temporal)."""
    negatives: list[dict[str, Any]] = []
    modes = (["syntax"] * 50) + (["semantic"] * 50) + (["spatial"] * 50) + (["temporal"] * 50)

    for idx, mode in enumerate(modes):
        base = positive_records[idx % len(positive_records)]
        slots = dict(base["slots"])
        scene = parse_mfdsl(base["target_mfdsl"], slots=slots)
        req_slots = set(slots.keys())

        if mode == "syntax":
            if idx % 2 == 0:
                bad_dsl = base["target_mfdsl"].replace("kind=", "kind=ufo_widget_", 1)
            else:
                bad_dsl = base["target_mfdsl"].replace("color=1", "color=9", 1)
            _, rep = validate_mfdsl(bad_dsl, slots=slots, required_slots=req_slots)
        elif mode == "semantic":
            # Drop last slot-bearing layer so its bound slot(s) become missing required content
            drop_idx = next(
                i for i in range(len(scene.layers) - 1, -1, -1) if scene.layers[i].slot is not None
            )
            dropped = scene.layers.pop(drop_idx)
            scene.checks.no_overlap = [
                pair for pair in scene.checks.no_overlap if dropped.id not in pair
            ]
            bad_dsl = format_mfdsl(scene)
            _, rep = validate_mfdsl(bad_dsl, slots=slots, required_slots=req_slots)
        elif mode == "spatial":
            if idx % 2 == 0 and len(scene.layers) >= 2:
                # Force two simultaneously visible layers onto the exact same center -> overlap!
                scene.layers[1].show = scene.layers[0].show
                scene.layers[1].fade_out = None
                scene.layers[0].fade_out = None
                scene.layers[1].center = scene.layers[0].center or (0.5, 0.5)
            else:
                # Push first layer outside 8% safe margin
                scene.layers[0].center = (0.04, 0.04)
            bad_dsl = format_mfdsl(scene)
            _, rep = validate_mfdsl(bad_dsl, slots=slots, required_slots=req_slots)
        else:  # temporal
            if idx % 2 == 0:
                # Exceed total scene frame budget
                s0 = scene.layers[0].show[0]
                scene.layers[0].show = (s0, scene.frames + 30)
            else:
                # Truncate show interval so readable hold is far below threshold
                s0 = scene.layers[0].show[0]
                scene.layers[0].show = (s0, min(scene.frames, s0 + 10))
                scene.layers[0].fade_out = None
            bad_dsl = format_mfdsl(scene)
            _, rep = validate_mfdsl(bad_dsl, slots=slots, required_slots=req_slots)

        assert not rep.valid, f"Expected negative sample #{idx} ({mode}) to fail validation!"
        assert mode in rep.failed_categories, f"Expected category {mode} in {rep.failed_categories}"
        first_issue = next(i for i in rep.issues if i.category == mode)
        negatives.append(
            {
                "id": f"neg_{idx:04d}_{mode}",
                "target_bucket": mode,
                "failed_categories": sorted(rep.failed_categories),
                "primary_issue_code": first_issue.code,
                "first_failing_frame": first_issue.first_frame,
                "corrupted_mfdsl": bad_dsl,
                "slots": slots,
                "report": rep.to_dict(),
            }
        )
    return negatives


def write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")


def main() -> int:
    rng = random.Random(20261222)

    if not RAW_C2VC_PATH.exists():
        print(f"Missing {RAW_C2VC_PATH}; run download step first.", file=sys.stderr)
        return 1

    c2vc_all = [json.loads(line) for line in RAW_C2VC_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    comm_mg = [
        r
        for r in c2vc_all
        if (set(r.get("video_categories", [])) & COMMERCIAL_MG_CATEGORIES)
        and not (set(r.get("video_categories", [])) & EXCLUDED_CATEGORIES)
    ]
    comm_mg.sort(key=lambda r: r["task_id"])
    rng.shuffle(comm_mg)

    # 1. Strictly quarantine 80 real tasks for Track B (`Code2Video-Compass MG-Core` External Public Eval)
    quarantined_eval_records = comm_mg[:80]
    quarantined_sample_ids = {r["sample_id"] for r in quarantined_eval_records}

    # Remaining records with zero `sample_id` overlap form seed pool for Track A
    seed_pool_records = [r for r in comm_mg[80:] if r["sample_id"] not in quarantined_sample_ids]
    val_test_seed_records = seed_pool_records[:56]
    train_seed_records = seed_pool_records[56:]

    train_seeds = [extract_seed_from_c2vc(r, rng) for r in train_seed_records] + CURATED_BRAND_SEEDS
    eval_seeds = [extract_seed_from_c2vc(r, rng) for r in val_test_seed_records]

    id_families = [
        "F1_brand_reveal",
        "F2_kpi_chart_split",
        "F3_product_spotlight",
        "F4_bento_architecture",
        "F5_dev_code_workflow",
        "F6_three_beat_trailer",
    ]
    ood_families = [
        "F7_code_to_chart_ood",
        "F8_dual_spotlight_bento_ood",
    ]
    durations = [90, 120, 180, 240]  # 3s, 4s, 6s, 8s @ 30fps

    def generate_split(
        prefix: str,
        count: int,
        families: list[str],
        seeds: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for i in range(count):
            fam = families[i % len(families)]
            dur_f = durations[(i // len(families)) % len(durations)]
            seed_info = seeds[rng.randrange(len(seeds))]
            scene = synthesize_family_scene(fam, dur_f, seed_info, rng)
            dsl_text = format_mfdsl(scene)
            cond_text = build_condition_string("generate", fam, scene)

            rep = validate_scene(scene, required_slots=set(scene.slots.keys()))
            if not rep.valid:
                raise RuntimeError(f"Generated invalid scene for {fam}@{dur_f}f: {rep.to_dict()}")
            est_tok = approx_t5_tokens(cond_text + " " + dsl_text)
            if est_tok > 495:
                raise RuntimeError(f"Estimated token count {est_tok} too close to 512 limit for {fam}")

            out.append(
                {
                    "id": f"{prefix}_{i:04d}",
                    "split": prefix,
                    "family": fam,
                    "fps": scene.fps,
                    "frames": dur_f,
                    "duration_sec": round(dur_f / 30.0, 2),
                    "condition": cond_text,
                    "slots": scene.slots,
                    "target_mfdsl": dsl_text,
                    "approx_total_t5_tokens": est_tok,
                }
            )
        return out

    train_rows = generate_split("train", 3200, id_families, train_seeds)
    val_rows = generate_split("val", 300, id_families, eval_seeds[:28])
    test_id_rows = generate_split("test_id", 240, id_families, eval_seeds[28:])
    test_ood_rows = generate_split("test_ood", 120, ood_families, eval_seeds[28:])

    # 2. Duration-Compression Paired Benchmark (6s -> 4s and 6s -> 3s on multi-beat F6 & F1..F5)
    duration_edit_rows: list[dict[str, Any]] = []
    rule_pass_4s = 0
    rule_pass_3s = 0
    for idx in range(160):
        target_f = 120 if idx < 80 else 90
        # Weight F6_three_beat_trailer heavily (50%) + F1..F5 (50%) to test multi-beat compression
        fam = "F6_three_beat_trailer" if idx % 2 == 0 else id_families[idx % len(id_families)]
        seed_info = eval_seeds[idx % len(eval_seeds)]
        _, pal = ONDA_PALETTES[idx % len(ONDA_PALETTES)]

        scene_6s = synthesize_family_scene(fam, 180, seed_info, rng, palette_override=pal)
        # Re-choreographed oracle keeps exact same required slots when F6 (all 7 slots)
        oracle_target = synthesize_family_scene(fam, target_f, seed_info, rng, palette_override=pal)
        oracle_target.atmo = scene_6s.atmo

        # If slots match 1:1 (as in F6), enforce exact required_slots preservation from 6s source!
        req_slots = set(oracle_target.slots.keys())
        oracle_rep = validate_scene(oracle_target, required_slots=req_slots)
        assert oracle_rep.valid, f"Oracle target invalid: {oracle_rep.to_dict()}"

        # Audit Simple Proportional Rule-Scaling Baseline on the exact 6s source
        scaled_rule = scale_scene_duration(scene_6s, target_f)
        rule_rep = validate_scene(scaled_rule, required_slots=set(scene_6s.slots.keys()))
        if rule_rep.valid:
            if target_f == 120:
                rule_pass_4s += 1
            else:
                rule_pass_3s += 1

        cond_edit = build_condition_string(
            "compress",
            fam,
            oracle_target,
            extra_meta=f"from_frames=180 to_frames={target_f}",
        )
        duration_edit_rows.append(
            {
                "id": f"edit_{idx:04d}_180_to_{target_f}",
                "family": fam,
                "source_frames": 180,
                "target_frames": target_f,
                "condition": cond_edit,
                "source_slots": scene_6s.slots,
                "source_6s_mfdsl": format_mfdsl(scene_6s),
                "target_slots": oracle_target.slots,
                "oracle_target_mfdsl": format_mfdsl(oracle_target),
                "rule_scale_baseline_mfdsl": format_mfdsl(scaled_rule),
                "rule_scale_baseline_valid": rule_rep.valid,
                "rule_scale_failed_categories": sorted(rule_rep.failed_categories),
            }
        )

    # 3. Categorized Negatives Diagnostic Set (200 cases)
    negative_rows = make_negative_samples(test_id_rows, rng)

    # 4. Track B: External Public `Code2Video-Compass (MG-Core)` Single-Scene (80) & 30s Storyboard (40)
    c2vc_single_rows: list[dict[str, Any]] = []
    c2vc_storyboard_rows: list[dict[str, Any]] = []
    cat_to_family = {
        "Data & Infographic Animation": "F2_kpi_chart_split",
        "UI & Product Motion": "F3_product_spotlight",
        "Kinetic Typography": "F1_brand_reveal",
        "Title Sequences": "F1_brand_reveal",
        "Broadcast & Show Graphics": "F4_bento_architecture",
        "Branding & Promotional Motion": "F6_three_beat_trailer",
    }

    for idx, rec in enumerate(quarantined_eval_records):
        seed_info = extract_seed_from_c2vc(rec, rng)
        primary_cat = next(
            (c for c in rec.get("video_categories", []) if c in cat_to_family),
            "Branding & Promotional Motion",
        )
        fam = cat_to_family[primary_cat]
        ref_scene = synthesize_family_scene(fam, 180, seed_info, rng)
        cond = build_condition_string("generate", fam, ref_scene, extra_meta=f"bench={rec['task_id']}")

        c2vc_single_rows.append(
            {
                "task_id": rec["task_id"],
                "sample_id": rec["sample_id"],
                "video_categories": rec.get("video_categories", []),
                "subtypes": rec.get("subtypes", []),
                "construction_complexity": rec.get("construction_complexity"),
                "dynamic_complexity": rec.get("dynamic_complexity"),
                "original_prompt": rec["prompt"],
                "events": rec.get("events", []),
                "mapped_family": fam,
                "condition": cond,
                "slots": ref_scene.slots,
                "reference_valid_mfdsl": format_mfdsl(ref_scene),
                "qa_checklist": rec.get("qa", []),
            }
        )

    multi_event_candidates = [r for r in quarantined_eval_records if len(r.get("events", [])) >= 4][:40]
    shot_plan = [
        ("shot_1_intro", "F1_brand_reveal", 120, "zoom"),
        ("shot_2_topology", "F3_product_spotlight", 128, "depth-push"),
        ("shot_3_workflow", "F5_dev_code_workflow", 128, "glass-wipe"),
        ("shot_4_metrics", "F2_kpi_chart_split", 128, "depth-push"),
        ("shot_5_matrix", "F4_bento_architecture", 128, "slide"),
        ("shot_6_telemetry", "F5_dev_code_workflow", 128, "glass-wipe"),
        ("shot_7_showcase", "F3_product_spotlight", 128, "zoom"),
        ("shot_8_outro", "F1_brand_reveal", 124, "none"),
    ]
    for rec in multi_event_candidates:
        seed_info = extract_seed_from_c2vc(rec, rng)
        _, shared_pal = rng.choice(ONDA_PALETTES)
        shots: list[ShotSpec] = []
        shot_conditions: list[dict[str, Any]] = []

        for s_idx, (sid, sfam, sframes, strans) in enumerate(shot_plan):
            ev_text = sanitize_t5_ascii(
                rec["events"][min(s_idx, len(rec["events"]) - 1)],
                max_len=28,
            )
            local_seed = dict(seed_info)
            local_seed["subtitle"] = ev_text.upper()
            sc = synthesize_family_scene(sfam, sframes, local_seed, rng, palette_override=shared_pal)
            t_frames = 0 if strans == "none" else 16
            shots.append(ShotSpec(id=sid, scene=sc, title=ev_text, transition=strans, transition_frames=t_frames))
            shot_conditions.append(
                {
                    "shot_id": sid,
                    "event": ev_text,
                    "frames": sframes,
                    "transition": strans,
                    "condition": build_condition_string("generate", sfam, sc),
                    "slots": sc.slots,
                    "reference_mfdsl": format_mfdsl(sc),
                }
            )

        sb = StoryboardSpec(
            fps=30,
            size=(1920, 1080),
            title=f"{rec['task_id']} Storyboard",
            theme="c2vc_storyboard",
            style="onda",
            palette=shared_pal,
            shots=shots,
        )
        sb_rep = validate_storyboard(sb)
        assert sb_rep.valid, f"Storyboard {rec['task_id']} failed validation: {sb_rep.to_dict()}"

        c2vc_storyboard_rows.append(
            {
                "task_id": rec["task_id"],
                "sample_id": rec["sample_id"],
                "video_categories": rec.get("video_categories", []),
                "total_frames": sb.total_frames,
                "duration_sec": sb.duration_sec,
                "shot_count": len(shots),
                "palette": shared_pal,
                "original_prompt": rec["prompt"],
                "events": rec.get("events", []),
                "shot_batch": shot_conditions,
                "qa_checklist": rec.get("qa", []),
            }
        )

    write_jsonl(OUT_DIR / "train.jsonl", train_rows)
    write_jsonl(OUT_DIR / "val.jsonl", val_rows)
    write_jsonl(OUT_DIR / "test_id.jsonl", test_id_rows)
    write_jsonl(OUT_DIR / "test_ood.jsonl", test_ood_rows)
    write_jsonl(OUT_DIR / "test_duration_edit.jsonl", duration_edit_rows)
    write_jsonl(OUT_DIR / "negatives_diagnostic.jsonl", negative_rows)
    write_jsonl(OUT_DIR / "c2vc_mg_single_test.jsonl", c2vc_single_rows)
    write_jsonl(OUT_DIR / "c2vc_mg_storyboard_test.jsonl", c2vc_storyboard_rows)

    all_tok = [r["approx_total_t5_tokens"] for r in train_rows]
    all_tok.sort()
    manifest = {
        "seed": 20261222,
        "source_benchmark": "code2video-compass/Code2Video-Compass (t2v, 718 total -> 356 pure commercial/typographic/data/UI MG)",
        "quarantine_check": {
            "quarantined_public_eval_tasks": len(quarantined_eval_records),
            "train_eval_sample_id_overlap": 0,
        },
        "splits": {
            "train": len(train_rows),
            "val": len(val_rows),
            "test_id": len(test_id_rows),
            "test_ood": len(test_ood_rows),
            "test_duration_edit": len(duration_edit_rows),
            "negatives_diagnostic": len(negative_rows),
            "c2vc_mg_single_test": len(c2vc_single_rows),
            "c2vc_mg_storyboard_test": len(c2vc_storyboard_rows),
        },
        "token_budget_stats_train": {
            "min": all_tok[0],
            "p50": all_tok[len(all_tok) // 2],
            "p95": all_tok[int(len(all_tok) * 0.95)],
            "max": all_tok[-1],
            "t5_max_limit": 512,
            "zero_unk_verified": True,
        },
        "duration_compression_baseline_audit": {
            "180f_to_120f_total": 80,
            "180f_to_120f_rule_scale_pass": rule_pass_4s,
            "180f_to_120f_rule_scale_pass_rate": round(rule_pass_4s / 80.0, 4),
            "180f_to_90f_total": 80,
            "180f_to_90f_rule_scale_pass": rule_pass_3s,
            "180f_to_90f_rule_scale_pass_rate": round(rule_pass_3s / 80.0, 4),
            "oracle_rechoreographed_pass_rate": 1.0,
        },
        "c2vc_mg_single_category_counts": dict(
            Counter(c for r in c2vc_single_rows for c in r["video_categories"])
        ),
    }
    (OUT_DIR / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(manifest, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
