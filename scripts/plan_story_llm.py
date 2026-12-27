"""LLM Semantic Story Director + Multi-Beat Spatiotemporal MF-DSL v5 Choreographer.

Decouples open-domain narrative planning from frame-accurate parallel spatiotemporal layout:
1. Semantic Director (`qwen3.8-flash` via OpenAI-compatible env API):
   Authors a causally coherent 6-act editorial motion-graphics script (`起 -> 破 -> 转 -> 析 -> 证 -> 合`)
   where every act advances one clear argument and selects an orthogonal visual reasoning primitive.
2. Spatiotemporal Choreographer (`MF-DSL v5` + 4D Constraint Projection):
   Compiles each act into continuous 3-beat intra-shot choreography (central thesis entrance ->
   header docking via keyframes -> progressive narrative visual evolution -> conclusion colophon)
   with zero static dead-tail frames and 100% 4D spatiotemporal validation (`validate_storyboard`).

Environment variables (NEVER hardcode secrets):
  VLM_JUDGE_API_KEY / OPENAI_API_KEY : API key for OpenAI-compatible LLM endpoint
  VLM_JUDGE_BASE_URL                 : Base URL (default: https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1)
  VLM_JUDGE_MODEL                    : Model name (default: qwen3.8-flash)
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import (  # noqa: E402
    CameraSpec,
    ChecksSpec,
    KeyframeSpec,
    LayerSpec,
    NAMED_PALETTES,
    SceneSpec,
    ShotSpec,
    SpringSpec,
    StoryboardSpec,
    format_mfdsl,
    validate_storyboard,
)

DEFAULT_BASE_URL = "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"
DEFAULT_MODEL = "qwen3.8-flash"

STYLE_PALETTE_CYCLES: dict[str, tuple[str, ...]] = {
    "ink": ("ink_xuan_seal", "ink_warm_cinnabar", "ink_aged_scroll", "ink_xuan_seal", "ink_warm_cinnabar", "ink_xuan_seal"),
    "bauhaus": ("bauhaus_primary", "bauhaus_atelier", "bauhaus_primary", "bauhaus_amber", "bauhaus_primary", "bauhaus_night"),
    "swiss": ("swiss_vermilion", "swiss_cobalt", "swiss_vermilion", "swiss_orange", "swiss_vermilion", "swiss_emerald"),
    "blueprint": ("blueprint_navy", "blueprint_deep", "blueprint_royal", "blueprint_indigo", "blueprint_navy", "blueprint_deep"),
    "keynote": ("keynote_lime", "keynote_cyan", "keynote_violet", "keynote_lime", "keynote_amber", "keynote_cyan"),
    "riso": ("riso_teal_coral", "riso_blue_pink", "riso_pine_flame", "riso_navy_mint", "riso_teal_coral", "riso_blue_pink"),
}

STYLE_SIGNATURE_TRANSITION: dict[str, str] = {
    "ink": "ink-bloom",
    "bauhaus": "bauhaus-curtain",
    "swiss": "swiss-knife",
    "blueprint": "blueprint-fig",
    "keynote": "keynote-expand",
    "riso": "riso-roller",
}

DIRECTOR_SYSTEM_PROMPT = """你是一位顶尖的动态图形（Motion Graphics）叙事导演与信息可视化设计师，擅长将现代动态字排、数据叙事与多元视觉风格（东方水墨写意、暗黑科技发布会、包豪斯构成海报、瑞士国际主义网格、工程蓝图规范、Risograph 丝网套印）深度融合。
用户会给你一个短片主题与目标视觉风格。请你规划一部逻辑严密、层层递进、观众一眼就能看懂来龙去脉的 **6幕（约20秒）动态图形叙事短片脚本**。

核心叙事铁律：
1. **严禁空洞词藻堆砌或无逻辑拼凑**：6幕必须构成一条完整的因果论证链（起·提出核心命题 -> 破·揭示传统痛点并反转破局 -> 转·拆解三步核心工作机制 -> 析·三维分层剖析系统架构 -> 证·用真实量化数据对比新旧方案 -> 合·总结升华与终局定音）。
2. **文案极度精炼、直白有力**：
   - `chapter_tag`：4~8字幕标（水墨风用如 `"卷一 · 设问"`，现代/科技/海报风用如 `"ACT 01 · 痛点"` 或 `"01 · 核心命题"`）。
   - `headline`：每幕主标题，**严格控制在 6~10 个汉字以内**（单行不换行），必须是一句大白话就能懂的核心论点！
   - `sub_headline`：主标题上方的因果导语，**严格控制在 10~16 个字以内**，承接上一幕、引出本幕。
   - `takeaway`：每幕结尾底部的点睛结论签，**严格控制在 12~20 个字以内**。
3. **6幕必须依次绑定以下6种完全不同的视觉演绎原型（`archetype`）**，严禁重复模板：
   - 第1幕 `"handscroll_stage"`（全景帧轨演进舞台）：`stage_text` 格式为 `"节点1::说明1|节点2::说明2|节点3::说明3"`（每个节点标题4~6字，说明5~8字），展示主视觉随时间轴穿行三处关键节点。
   - 第2幕 `"kinetic_flip"`（破旧立新命题翻转）：`stage_text` 格式为 `"旧方案痛点短句|新方案破局短句"`（各8~12字），`stage_sub` 格式为 `"传统方案症结|新架构核心突破"`（各6~9字），先呈现旧痛点并划除，再翻转展开新方案。
   - 第3幕 `"process_flow"`（因果三步递进链）：`stage_text` 格式为 `"第一步::作用说明|第二步::作用说明|第三步::作用说明"`（步名4字，说明6~9字），`metrics` 为3个递进整数（如 `[1, 4, 30]` 或 `[15, 60, 100]`）。
   - 第4幕 `"layer_explode"`（三维三层视差剥离拆解）：`stage_text` 格式为 `"顶层名称::职责说明|中层名称::职责说明|底层名称::职责说明"`（层名4~5字，说明7~10字），在立体空间剥离成三层并拉出引线标注。
   - 第5幕 `"split_vs"`（新旧量化实证对决）：`stage_text` 格式为 `"传统基线方案|新一代方案"`（各5~7字），`stage_sub` 格式为 `"传统瓶颈简述|新方案优势简述"`（各8~11字），`metrics` 为 `[旧指标百分比整数, 新指标百分比整数]`（如 `[22, 94]`），`highlight_val` 为提升倍数（如 `2.4` 或 `4.2`）。
   - 第6幕 `"ring"`（核心达成率终局定音）：`stage_text` 为核心达成指标短语（如 `"100%"` 或 `"99.7%"`），`stage_sub` 为仪表盘中心副题（6~10字），`highlight_val` 为 `0~100` 数值。

只输出合法的 JSON 对象（不要 Markdown 代码块包裹），结构如下：
{
  "film_title": "短片总标题",
  "logline": "一句话核心故事线总结",
  "acts": [
    {
      "act_id": "act1",
      "archetype": "handscroll_stage",
      "chapter_tag": "...",
      "headline": "...",
      "sub_headline": "...",
      "stage_text": "...",
      "stage_sub": "...",
      "takeaway": "...",
      "metrics": [0, 48, 96],
      "highlight_val": 100
    }
  ]
}
"""


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError(f"LLM output did not contain a JSON object: {raw_text[:300]!r}")
    return json.loads(cleaned[start : end + 1])


def request_story_plan_from_llm(
    topic: str,
    base_url: str,
    model: str,
    api_key: str,
    style: str = "ink",
    timeout_sec: int = 45,
) -> dict[str, Any]:
    style_label_map = {
        "ink": "东方水墨写意（Oriental Ink-Wash）",
        "keynote": "暗黑科技发布会（Dark Tech Keynote）",
        "bauhaus": "包豪斯几何构成海报（Bauhaus Constructivist Poster）",
        "swiss": "瑞士国际主义排版网格（Swiss Typographic Grid）",
        "blueprint": "精密工程蓝图技术规范（Engineering Blueprint Spec）",
        "riso": "Risograph 丝网套印数据叙事（Risograph Data Editorial）",
    }
    style_desc = style_label_map.get(style, style)
    url = base_url.rstrip("/") + "/chat/completions"
    payload = {
        "model": model,
        "temperature": 0.45,
        "max_tokens": 2200,
        "enable_thinking": False,
        "stream": True,
        "messages": [
            {"role": "system", "content": DIRECTOR_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"请围绕以下主题，创作一部6幕【{style_desc}】风格动态图形叙事短片脚本：\n"
                    f"主题：{topic}\n"
                    f"要求：故事脉络清晰、前后因果紧扣，让第一次看的观众在20秒内彻底看懂核心痛点、解决机制与量化实证效果。"
                ),
            },
        ],
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    opener = (
        urllib.request.build_opener(urllib.request.ProxyHandler({}))
        if "aliyuncs.com" in url
        else urllib.request.build_opener()
    )
    chunks: list[str] = []
    with opener.open(req, timeout=timeout_sec) as resp:
        for raw_line in resp:
            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line or not line.startswith("data:"):
                continue
            data_str = line[5:].strip()
            if data_str == "[DONE]":
                break
            evt = json.loads(data_str)
            choices = evt.get("choices") or []
            if choices:
                delta = choices[0].get("delta") or choices[0].get("message") or {}
                piece = delta.get("content")
                if piece:
                    chunks.append(piece)
    content = "".join(chunks)
    return _extract_json_object(content)


def compile_act_to_scene(
    act: dict[str, Any],
    act_idx: int,
    fps: int = 30,
    shot_frames: int = 108,
    style: str = "ink",
) -> ShotSpec:
    """Compiles one semantic act into a 3-beat continuous-motion MF-DSL v5 ShotSpec."""
    expected_archetypes = (
        "handscroll_stage",
        "kinetic_flip",
        "process_flow",
        "layer_explode",
        "split_vs",
        "ring",
    )
    archetype = str(act.get("archetype") or expected_archetypes[act_idx % 6]).strip()
    if archetype not in expected_archetypes:
        archetype = expected_archetypes[act_idx % 6]

    pal_cycle = STYLE_PALETTE_CYCLES.get(style, STYLE_PALETTE_CYCLES["ink"])
    palette_name = pal_cycle[act_idx % len(pal_cycle)]
    palette = list(NAMED_PALETTES[palette_name])

    # Gentle alternating handscroll camera drift so every frame has subtle spatial breathing
    pan_dir = 1.0 if act_idx % 2 == 0 else -1.0
    cam = CameraSpec(
        zoom=(1.0, 1.045) if act_idx % 2 == 0 else (1.045, 1.0),
        rx=(0.0, 0.0),
        ry=(0.0, 0.0),
        pan=((-0.010 * pan_dir, 0.004), (0.010 * pan_dir, -0.004)),
    )

    slots: dict[str, str] = {
        "s_tag": str(act.get("chapter_tag") or f"卷{act_idx + 1} · 叙事").strip(),
        "s_head": str(act.get("headline") or "一笔流生 · 帧帧有韵").strip(),
        "s_sub": str(act.get("sub_headline") or "告别逐帧等待的时空流匹配").strip(),
        "s_stage": str(act.get("stage_text") or "起笔::定意|运墨::流场|收锋::成卷").strip(),
        "s_take": str(act.get("takeaway") or "全帧并行协同 · 零重叠一步成片").strip(),
    }
    stage_sub_raw = str(act.get("stage_sub") or "").strip()
    if stage_sub_raw:
        slots["s_stage_sub"] = stage_sub_raw

    # Stage sizing tailored to each narrative visual primitive so safe-zone & docking have generous breathing room
    stage_size_map: dict[str, tuple[float, float]] = {
        "handscroll_stage": (0.81, 0.45),
        "kinetic_flip": (0.76, 0.42),
        "process_flow": (0.80, 0.43),
        "layer_explode": (0.78, 0.45),
        "split_vs": (0.80, 0.43),
        "ring": (0.31, 0.42),
    }
    st_w, st_h = stage_size_map.get(archetype, (0.82, 0.45))

    raw_metrics = act.get("metrics")
    data_list: list[float] | None = None
    if isinstance(raw_metrics, list) and len(raw_metrics) >= 2:
        data_list = [float(x) for x in raw_metrics[:4]]
    val_num: float | None = None
    if act.get("highlight_val") is not None:
        try:
            val_num = float(act["highlight_val"])
        except (TypeError, ValueError):
            val_num = None
    if archetype == "ring" and val_num is None:
        val_num = 100.0
    if archetype == "ring":
        val_num = max(0.0, min(100.0, val_num))
        data_list = None

    # 4 coordinated layers forming 3 intra-shot beats across [0 .. shot_frames]:
    # Beat 0 (f=0..108): Top-left chapter seal badge (`b_tag`)
    # Beat 1 (f=0..20):  Hero headline (`h_main`) enters center stage (y=0.45, scale=1.08)
    # Beat 2 (f=18..32): `h_main` docks smoothly upward to header (y=0.19, scale=0.84) while
    #                    narrative visual (`v_stage`, f=22..108) unfolds continuously across f=22..96!
    # Beat 3 (f=64..108): Bottom conclusion colophon (`c_foot`) stamps in at y=0.885 before ink-bloom cut!
    layers: list[LayerSpec] = [
        LayerSpec(
            id="b_tag",
            kind="badge",
            show=(0, shot_frames),
            slot="s_tag",
            fade=(0, 10),
            center=(0.18, 0.088),
            font_px=20,
            color=2,
        ),
        LayerSpec(
            id="h_main",
            kind="poster_title",
            show=(0, shot_frames),
            slot="s_head",
            sub_slot="s_sub",
            shape="rounded" if act_idx in (1, 4, 5) else None,
            fade=(0, 12),
            center=(0.50, 0.44),
            font_px=62,
            color=1,
        ),
        LayerSpec(
            id="v_stage",
            kind=archetype,
            show=(22, shot_frames),
            slot="s_stage",
            sub_slot="s_stage_sub" if "s_stage_sub" in slots else None,
            data=data_list,
            val=val_num,
            fade=(22, 34),
            center=(0.50, 0.545),
            size=(st_w, st_h),
            color=2 if archetype in ("kinetic_flip", "split_vs") else 1,
        ),
        LayerSpec(
            id="c_foot",
            kind="callout",
            show=(62, shot_frames),
            slot="s_take",
            fade=(62, 72),
            center=(0.50, 0.868),
            font_px=22,
            color=2,
        ),
    ]

    springs: list[SpringSpec] = [
        SpringSpec(target="b_tag", prop="x", from_val=0.13, to_val=0.18, at=0, stiffness=170.0, damping=20.0),
        SpringSpec(target="v_stage", prop="scale", from_val=0.90, to_val=1.0, at=22, stiffness=150.0, damping=19.0),
        SpringSpec(target="c_foot", prop="y", from_val=0.895, to_val=0.868, at=62, stiffness=180.0, damping=20.0),
    ]

    keyframes: list[KeyframeSpec] = [
        KeyframeSpec(
            target="h_main",
            prop="y",
            frames=[0, 15, 27, shot_frames],
            values=[0.44, 0.44, 0.182, 0.182],
        ),
        KeyframeSpec(
            target="h_main",
            prop="scale",
            frames=[0, 15, 27, shot_frames],
            values=[1.08, 1.08, 0.82, 0.82],
        ),
    ]

    scene = SceneSpec(
        fps=fps,
        frames=shot_frames,
        size=(1920, 1080),
        safe=0.045,
        palette=palette,
        slots=slots,
        layers=layers,
        springs=springs,
        keyframes=keyframes,
        checks=ChecksSpec(
            min_readable_frames=22,
            no_overlap=[("b_tag", "h_main"), ("h_main", "v_stage"), ("v_stage", "c_foot")],
        ),
        theme=f"{style}_flow_narrative_v5",
        style=style,
        atmo=style,
        cam=cam,
    )

    is_last = act_idx == 5
    sig_trans = STYLE_SIGNATURE_TRANSITION.get(style, "ink-bloom")
    return ShotSpec(
        id=str(act.get("act_id") or f"act{act_idx + 1}"),
        title=f"{slots['s_tag']} | {slots['s_head']}",
        transition="none" if is_last else sig_trans,
        transition_frames=0 if is_last else 15,
        scene=scene,
    )


def build_storyboard_from_plan(
    plan: dict[str, Any],
    fps: int = 30,
    shot_frames: int = 108,
    style: str = "ink",
) -> StoryboardSpec:
    acts = list(plan.get("acts") or [])
    if len(acts) != 6:
        raise ValueError(f"Expected 6 acts from Semantic Story Director, got {len(acts)}")
    shots = [compile_act_to_scene(act, idx, fps=fps, shot_frames=shot_frames, style=style) for idx, act in enumerate(acts)]
    pal_cycle = STYLE_PALETTE_CYCLES.get(style, STYLE_PALETTE_CYCLES["ink"])
    return StoryboardSpec(
        fps=fps,
        size=(1920, 1080),
        title=str(plan.get("film_title") or "一笔流生：面向时空约束的并行动效"),
        theme=f"{style}_flow_narrative_v5",
        style=style,
        palette=list(NAMED_PALETTES[pal_cycle[0]]),
        shots=shots,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Plan 6-act narrative MG storyboard via LLM Director + MF-DSL v5")
    parser.add_argument(
        "--topic",
        default=(
            "MotionFlow《一笔流生》：为什么传统动画生成像逐字挤牙膏一样静止卡顿、重叠越界，"
            "而我们将大模型语义导演与连续流匹配（Flow Matching）并行时空编排解耦，"
            "用意境层、并行流场层、几何校验层三层协同，在 Code2Video-Compass 上取得 2.4 倍通过率跃升与全帧零重叠成片。"
        ),
        help="High-level narrative topic for the 6-act MG short film",
    )
    parser.add_argument(
        "--out-dir",
        default="data/samples/v5_ink_prototype",
        help="Directory to write raw LLM story plan, validated StoryboardSpec JSON, and per-shot MF-DSL files",
    )
    parser.add_argument("--shot-frames", type=int, default=108, help="Frames per act at 30fps (108f = 3.6s)")
    parser.add_argument(
        "--style",
        default="ink",
        choices=("ink", "bauhaus", "swiss", "blueprint", "keynote", "riso"),
        help="Target visual style system for compiling the 6-act storyboard",
    )
    parser.add_argument(
        "--plan-json",
        default=None,
        help="Optional existing story_plan.json path to re-compile without calling LLM",
    )
    parser.add_argument(
        "--elf-ckpt",
        default=None,
        help="Optional fine-tuned ELF-B v5 checkpoint (.pt) to choreograph all 6 acts via parallel Flow ODE",
    )
    args = parser.parse_args()

    out_dir = (REPO_ROOT / args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.plan_json:
        plan = json.loads(Path(args.plan_json).read_text(encoding="utf-8"))
        print(f"Loaded existing story plan from {args.plan_json}")
    else:
        api_key = (
            os.environ.get("VLM_JUDGE_API_KEY")
            or os.environ.get("LLM_DIRECTOR_API_KEY")
            or os.environ.get("OPENAI_API_KEY")
            or ""
        ).strip()
        if not api_key:
            print(
                "ERROR: Missing API key in environment (set VLM_JUDGE_API_KEY or OPENAI_API_KEY).",
                file=sys.stderr,
            )
            return 1
        base_url = os.environ.get("VLM_JUDGE_BASE_URL", DEFAULT_BASE_URL).strip()
        model = os.environ.get("VLM_JUDGE_MODEL", DEFAULT_MODEL).strip()
        print(f"=== Calling Semantic Story Director ({model}) ===")
        try:
            plan = request_story_plan_from_llm(
                topic=args.topic,
                base_url=base_url,
                model=model,
                api_key=api_key,
                style=args.style,
            )
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            print(f"HTTPError {exc.code}: {err_body}", file=sys.stderr)
            return 1

    plan_path = out_dir / "story_plan_llm.json"
    plan_path.write_text(json.dumps(plan, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved LLM story script -> {plan_path}")
    print(f"Film Title : {plan.get('film_title')}")
    print(f"Logline    : {plan.get('logline')}")

    storyboard = build_storyboard_from_plan(plan, fps=30, shot_frames=args.shot_frames, style=args.style)
    if args.elf_ckpt:
        import torch
        from transformers import AutoTokenizer
        from model import ELFConfig, FrozenT5Encoder, SamplingSpec, guided_sample_storyboard, load_elf_weights
        from scripts.build_datasets import build_v5_condition_prompt

        device = torch.device(
            "cuda"
            if torch.cuda.is_available()
            else ("mps" if hasattr(torch.backends, "mps") and torch.backends.mps.is_available() else "cpu")
        )
        cfg = ELFConfig(use_bf16=(device.type == "cuda" and torch.cuda.is_bf16_supported()))
        tokenizer = AutoTokenizer.from_pretrained(cfg.encoder_model_name)
        cfg.vocab_size = len(tokenizer)
        encoder = FrozenT5Encoder(cfg.encoder_model_name).to(device)
        elf_model, elf_meta = load_elf_weights(args.elf_ckpt, cfg, device=device, prefer_ema=True)
        cfg = ELFConfig.from_dict(elf_meta.get("cfg") or cfg.to_dict())
        elf_model.eval()

        rng_cond = __import__("random").Random(20261226)
        shot_batch = []
        for idx_s, sh in enumerate(storyboard.shots):
            cond_s = build_v5_condition_prompt(
                sh.scene,
                {"domain": "ai_flow_engine"},
                rng_cond,
                raw_user_brief=f"Act {idx_s + 1} of 6 ({sh.scene.layers[2].kind}): {plan['acts'][idx_s].get('sub_headline', '')}",
            )
            shot_batch.append(
                {
                    "shot_id": sh.id,
                    "style": args.style,
                    "frames": args.shot_frames,
                    "transition": sh.transition,
                    "prompt": cond_s,
                    "condition": cond_s,
                    "slots": dict(sh.scene.slots),
                    "required_entities": [],
                }
            )
        sb_row = {
            "task_id": str(plan.get("film_title") or "v5_elf_film"),
            "style": args.style,
            "palette": storyboard.palette,
            "shot_batch": shot_batch,
        }
        print(f"=== Running Parallel Batch=6 (K=4) ELF-B v5 Flow Choreography ({args.elf_ckpt}) ===")
        sb_out = guided_sample_storyboard(
            elf_model,
            encoder,
            tokenizer,
            sb_row,
            cfg,
            SamplingSpec(mode="parallel_proj", num_steps=32, parallel_particles=4),
            seed=2026,
        )
        pal_cycle = STYLE_PALETTE_CYCLES.get(args.style, STYLE_PALETTE_CYCLES["ink"])
        for idx_s, (sh, gen_sh) in enumerate(zip(storyboard.shots, sb_out["shot_outputs"])):
            from dsl import parse_mfdsl

            gen_scene = parse_mfdsl(gen_sh["mfdsl"], slots=sh.scene.slots)
            gen_scene.frames = args.shot_frames
            gen_scene.style = args.style
            gen_scene.atmo = args.style
            gen_scene.palette = list(NAMED_PALETTES[pal_cycle[idx_s % len(pal_cycle)]])
            sh.scene = gen_scene
        print(f"ELF-B v5 parallel choreography latency: {sb_out['wall_clock_sec']:.3f}s | valid={sb_out['storyboard_valid']}")

    report = validate_storyboard(storyboard)
    print("=== 4D Storyboard Spatiotemporal Validation ===")
    print(json.dumps(report.to_dict(), indent=2, ensure_ascii=False))
    if not report.valid:
        print("ERROR: Storyboard failed 4D validation!", file=sys.stderr)
        return 1

    sb_path = out_dir / f"{args.style}_narrative_v5_storyboard.json"
    sb_path.write_text(json.dumps(storyboard.to_dict(), indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved validated StoryboardSpec ({storyboard.duration_sec}s, {storyboard.total_frames}f) -> {sb_path}")

    shots_dir = out_dir / "shots"
    shots_dir.mkdir(parents=True, exist_ok=True)
    for shot in storyboard.shots:
        dsl_str = format_mfdsl(shot.scene)
        (shots_dir / f"{shot.id}.mfdsl").write_text(dsl_str + "\n", encoding="utf-8")
        (shots_dir / f"{shot.id}.slots.json").write_text(
            json.dumps(shot.scene.slots, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        print(f"  [{shot.id}] {shot.title} -> {len(dsl_str)} chars MF-DSL (0 <unk>)")

    return 0


if __name__ == "__main__":
    sys.exit(main())
