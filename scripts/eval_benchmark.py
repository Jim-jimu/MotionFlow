"""Unified Dual-Track Benchmark & Single-Variable Ablation Evaluator for MotionFlow.

Evaluates on:
- Track A1 (`test_id` 320 scenes + `test_ood` 160 compositional & unseen-domain scenes)
- Track A2 (`test_duration_edit` 180 paired `180f -> 120f / 90f` duration-compression tasks)
- Track B (`c2vc_mg_single_test` 80 public tasks + `c2vc_mg_storyboard_test` 40 30s 6-shot storyboards)

Methods & Ablations compared under identical `MF-DSL` grammar & 1ms spatiotemporal validator:
1. `rule_scale_baseline` (deterministic linear time scaling on Track A2)
2. `elf_zeroshot_xsum` (optional pre-adaptation diagnostic on `test_id`)
3. `ar_t5_greedy` (1-pass autoregressive sequential decoding)
4. `ar_t5_retry4` (Best-of-4 autoregressive sampling with 1ms validator selection)
5. `elf_base_8s` / `elf_base_16s` / `elf_base_32s` (un-guided continuous flow ODE step sweep)
6. `elf_post_repair_32s` (ablation: post-decode constraint projection only)
7. `elf_flow_resample_32s` (ablation: mid-trajectory parallel flow branching `t_b=0.45, M=4` only)
8. `motionflow_full_32s` (Full Method: mid-trajectory flow branching + post-decode constraint projection)
"""

from __future__ import annotations

import argparse
import json
import os
import shutil

os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
import sys
import time
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import torch

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import parse_mfdsl, validate_mfdsl, validate_storyboard, ShotSpec, StoryboardSpec  # noqa: E402
from model import (  # noqa: E402
    ELFConfig,
    FrozenT5Encoder,
    SamplingSpec,
    guided_sample_batch,
    guided_sample_storyboard,
    load_elf_weights,
)


def load_jsonl(path: Path, limit: Optional[int] = None) -> List[Dict[str, Any]]:
    rows = []
    with path.open("r", encoding="utf-8") as fh:
        for idx, line in enumerate(fh):
            if limit is not None and idx >= limit:
                break
            if line.strip():
                rows.append(json.loads(line))
    return rows


def summarize_scene_predictions(
    rows: List[Dict[str, Any]],
    preds: List[Dict[str, Any]],
    check_exact_frames: bool = False,
) -> Dict[str, Any]:
    n = max(1, len(rows))
    syntax_ok = 0
    semantic_ok = 0
    spatial_ok = 0
    temporal_ok = 0
    all_valid = 0
    resampled_cnt = 0
    fail_buckets: Counter[str] = Counter()
    latencies: List[float] = []
    by_target_frames: Dict[str, Dict[str, int]] = {}

    for r, p in zip(rows, preds):
        dsl_str = p["mfdsl"]
        slots = r.get("slots") or r.get("target_slots") or {}
        req_slots = set(slots.keys())
        req_ents = set(r.get("required_entities") or [])
        tgt_f = int(r.get("target_frames") or r.get("frames") or 180)
        sc, rep = validate_mfdsl(
            dsl_str, slots=slots, required_slots=req_slots, required_entities=req_ents
        )
        failed_cats = set(rep.failed_categories)
        if check_exact_frames and sc is not None and sc.frames != tgt_f:
            failed_cats.add("temporal")

        if "syntax" not in failed_cats and sc is not None:
            syntax_ok += 1
            if "semantic" not in failed_cats:
                semantic_ok += 1
            if "spatial" not in failed_cats:
                spatial_ok += 1
            if "temporal" not in failed_cats:
                temporal_ok += 1
        is_ok = len(failed_cats) == 0 and sc is not None
        if is_ok:
            all_valid += 1
        else:
            for c in failed_cats:
                fail_buckets[c] += 1
        if p.get("resampled"):
            resampled_cnt += 1
        latencies.append(float(p.get("latency_sec", 0.0)))
        bkt = by_target_frames.setdefault(str(tgt_f), {"pass": 0, "total": 0})
        bkt["total"] += 1
        bkt["pass"] += int(is_ok)

    lat_sorted = sorted(latencies) if latencies else [0.0]
    summary_out: Dict[str, Any] = {
        "count": len(rows),
        "syntax_valid_rate": round(syntax_ok / n, 4),
        "semantic_slot_rate": round(semantic_ok / n, 4),
        "spatial_safe_no_overlap_rate": round(spatial_ok / n, 4),
        "temporal_readable_rate": round(temporal_ok / n, 4),
        "all_constraints_pass_rate": round(all_valid / n, 4),
        "resample_trigger_rate": round(resampled_cnt / n, 4),
        "failed_category_counts": dict(fail_buckets),
        "latency_p50_sec": round(lat_sorted[len(lat_sorted) // 2], 4),
        "latency_p95_sec": round(lat_sorted[min(len(lat_sorted) - 1, int(len(lat_sorted) * 0.95))], 4),
    }
    if check_exact_frames:
        summary_out["pass_rate_by_target_frames"] = {
            k: {
                "pass": v["pass"],
                "total": v["total"],
                "rate": round(v["pass"] / max(1, v["total"]), 4),
            }
            for k, v in sorted(by_target_frames.items())
        }
    return summary_out


def eval_elf_on_split(
    model,
    encoder: FrozenT5Encoder,
    tokenizer,
    cfg: ELFConfig,
    rows: List[Dict[str, Any]],
    spec: SamplingSpec,
    batch_size: int = 32,
    check_exact_frames: bool = False,
) -> tuple[Dict[str, Any], List[Dict[str, Any]]]:
    all_preds: List[Dict[str, Any]] = []
    for start in range(0, len(rows), batch_size):
        chunk = rows[start : start + batch_size]
        conds = [r.get("prompt") or r["condition"] for r in chunk]
        slots_list = [r.get("slots") or r.get("target_slots") or {} for r in chunk]
        req_ents_list = [r.get("required_entities") or [] for r in chunk]
        frames_list = [int(r.get("target_frames") or r.get("frames") or 180) for r in chunk]
        outs = guided_sample_batch(
            model=model,
            encoder=encoder,
            tokenizer=tokenizer,
            conditions=conds,
            slots_list=slots_list,
            cfg=cfg,
            spec=spec,
            target_frames_list=frames_list if check_exact_frames else None,
            required_entities_list=req_ents_list,
            seed=4200 + start,
        )
        for r, o in zip(chunk, outs):
            all_preds.append(
                {
                    "id": r.get("id") or r.get("task_id"),
                    "style": r.get("style") or r.get("mapped_style"),
                    "frames": int(r.get("target_frames") or r.get("frames") or 180),
                    "prompt": r.get("prompt") or r.get("condition", ""),
                    "mfdsl": o["mfdsl"],
                    "valid": o["valid"],
                    "resampled": o["resampled"],
                    "latency_sec": round(o["latency_sec"], 4),
                    "slots": r.get("slots") or r.get("target_slots") or {},
                    "required_entities": list(r.get("required_entities") or []),
                }
            )
    metrics = summarize_scene_predictions(rows, all_preds, check_exact_frames=check_exact_frames)
    return metrics, all_preds


@torch.no_grad()
def eval_ar_on_split(
    ar_model,
    tokenizer,
    device: torch.device,
    rows: List[Dict[str, Any]],
    k_candidates: int = 1,
    batch_size: int = 32,
    check_exact_frames: bool = False,
) -> tuple[Dict[str, Any], List[Dict[str, Any]]]:
    ar_model.eval()
    use_bf16 = device.type == "cuda" and torch.cuda.get_device_capability(device)[0] >= 8
    all_preds: List[Dict[str, Any]] = []

    for start in range(0, len(rows), batch_size):
        chunk = rows[start : start + batch_size]
        enc = tokenizer(
            [r.get("prompt") or r["condition"] for r in chunk],
            padding=True,
            truncation=True,
            max_length=192,
            return_tensors="pt",
        ).to(device)

        t0 = time.perf_counter()
        with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
            if k_candidates <= 1:
                gen_ids = ar_model.generate(**enc, max_new_tokens=384, do_sample=False, num_beams=1)
                decoded = tokenizer.batch_decode(gen_ids, skip_special_tokens=True)
                cand_lists = [[d.strip()] for d in decoded]
            else:
                gen_ids = ar_model.generate(
                    **enc,
                    max_new_tokens=384,
                    do_sample=True,
                    temperature=0.75,
                    top_p=0.92,
                    num_return_sequences=k_candidates,
                )
                decoded = tokenizer.batch_decode(gen_ids, skip_special_tokens=True)
                cand_lists = [
                    [decoded[i * k_candidates + j].strip() for j in range(k_candidates)]
                    for i in range(len(chunk))
                ]
        sec_each = (time.perf_counter() - t0) / max(1, len(chunk))

        for r, cands in zip(chunk, cand_lists):
            slots = r.get("slots") or r.get("target_slots") or {}
            req_slots = set(slots.keys())
            req_ents = set(r.get("required_entities") or [])
            chosen = cands[0]
            chosen_valid = False
            best_issues = 999
            for idx_c, c in enumerate(cands):
                sc, rep = validate_mfdsl(
                    c, slots=slots, required_slots=req_slots, required_entities=req_ents
                )
                if rep.valid and sc is not None:
                    chosen = c
                    chosen_valid = True
                    break
                if len(rep.issues) < best_issues:
                    best_issues = len(rep.issues)
                    chosen = c
            all_preds.append(
                {
                    "id": r.get("id") or r.get("task_id"),
                    "style": r.get("style") or r.get("mapped_style"),
                    "frames": int(r.get("target_frames") or r.get("frames") or 180),
                    "prompt": r.get("prompt") or r.get("condition", ""),
                    "mfdsl": chosen,
                    "valid": chosen_valid,
                    "resampled": k_candidates > 1
                    and not validate_mfdsl(
                        cands[0], slots=slots, required_slots=req_slots, required_entities=req_ents
                    )[1].valid,
                    "latency_sec": round(sec_each, 4),
                    "slots": slots,
                    "required_entities": list(r.get("required_entities") or []),
                }
            )

    metrics = summarize_scene_predictions(rows, all_preds, check_exact_frames=check_exact_frames)
    return metrics, all_preds


@torch.no_grad()
def eval_ar_storyboards(
    ar_model,
    tokenizer,
    device: torch.device,
    sb_rows: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Sequential shot-by-shot autoregressive generation for 30s 6-shot storyboards."""
    ar_model.eval()
    use_bf16 = device.type == "cuda" and torch.cuda.get_device_capability(device)[0] >= 8
    sb_ok = 0
    shot_ok = 0
    shot_tot = 0
    wall_times: List[float] = []

    for row in sb_rows:
        shot_batch = row["shot_batch"]
        t0 = time.perf_counter()
        shots: List[ShotSpec] = []
        all_parsed = True
        for idx, s_meta in enumerate(shot_batch):
            shot_tot += 1
            s_prompt = s_meta.get("prompt") or s_meta["condition"]
            s_slots = s_meta.get("slots") or {}
            s_ents = set(s_meta.get("required_entities") or [])
            enc = tokenizer([s_prompt], return_tensors="pt", truncation=True, max_length=192).to(device)
            with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
                g_ids = ar_model.generate(**enc, max_new_tokens=384, do_sample=False, num_beams=1)
            pred = tokenizer.decode(g_ids[0], skip_special_tokens=True).strip()
            sc, rep = validate_mfdsl(
                pred, slots=s_slots, required_slots=set(s_slots.keys()), required_entities=s_ents
            )
            if rep.valid:
                shot_ok += 1
            if sc is not None:
                is_last = idx == len(shot_batch) - 1
                shots.append(
                    ShotSpec(
                        id=s_meta["shot_id"],
                        scene=sc,
                        title=s_meta.get("event", ""),
                        transition="none" if is_last else s_meta.get("transition", "cross-fade"),
                        transition_frames=0 if is_last else 15,
                    )
                )
            else:
                all_parsed = False
        wall_times.append(time.perf_counter() - t0)
        if all_parsed and len(shots) == len(shot_batch):
            sb = StoryboardSpec(
                fps=30,
                size=(1920, 1080),
                title=row["task_id"],
                style=row.get("style", "bauhaus"),
                palette=row.get("palette", ["#11141A", "#F7F1DF", "#163FD2", "#F3462B"]),
                shots=shots,
            )
            if validate_storyboard(sb).valid:
                sb_ok += 1

    wt = sorted(wall_times) if wall_times else [0.0]
    return {
        "storyboard_count": len(sb_rows),
        "shot_pass_rate": round(shot_ok / max(1, shot_tot), 4),
        "full_30s_storyboard_pass_rate": round(sb_ok / max(1, len(sb_rows)), 4),
        "latency_p50_sec": round(wt[len(wt) // 2], 4),
        "latency_p95_sec": round(wt[min(len(wt) - 1, int(len(wt) * 0.95))], 4),
    }


def write_jsonl(path: Path, rows: List[Dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate ELF-B, ablations, and AR/Rule baselines on MotionFlow-Bench & C2VC")
    parser.add_argument("--elf-ckpt", required=True, help="Path to fine-tuned ELF-B checkpoint (.pt)")
    parser.add_argument("--ar-ckpt", default=None, help="Optional path to fine-tuned T5-Small AR best_model dir")
    parser.add_argument("--include-zeroshot", action="store_true", help="Evaluate unadapted ELF-B-xsum-torch diagnostic")
    parser.add_argument("--datasets-dir", default=str(REPO_ROOT / "data" / "datasets"))
    parser.add_argument("--output-dir", default=str(REPO_ROOT / "results" / "experiments" / "v3_benchmark"))
    parser.add_argument("--drive-dir", default="/content/drive/MyDrive/MotionFlow")
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--limit", type=int, default=None, help="Optional cap per split for smoke test")
    args = parser.parse_args()

    device = torch.device(
        "cuda"
        if torch.cuda.is_available()
        else ("mps" if hasattr(torch.backends, "mps") and torch.backends.mps.is_available() else "cpu")
    )
    ds_dir = Path(args.datasets_dir)
    out_dir = Path(args.output_dir)
    pred_dir = out_dir / "predictions"
    pred_dir.mkdir(parents=True, exist_ok=True)

    test_id = load_jsonl(ds_dir / "test_id.jsonl", args.limit)
    test_ood = load_jsonl(ds_dir / "test_ood.jsonl", args.limit)
    test_edit = load_jsonl(ds_dir / "test_duration_edit.jsonl", args.limit)
    c2vc_single = load_jsonl(ds_dir / "c2vc_mg_single_test.jsonl", args.limit)
    c2vc_sb = load_jsonl(ds_dir / "c2vc_mg_storyboard_test.jsonl", min(args.limit, 10) if args.limit else None)

    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

    cfg = ELFConfig(use_bf16=(device.type == "cuda" and torch.cuda.is_bf16_supported()))
    tokenizer = AutoTokenizer.from_pretrained(cfg.encoder_model_name)
    cfg.vocab_size = len(tokenizer)
    encoder = FrozenT5Encoder(cfg.encoder_model_name).to(device)

    print(f"[eval] Loading fine-tuned ELF-B from {args.elf_ckpt} on {device}...", flush=True)
    elf_model, elf_meta = load_elf_weights(args.elf_ckpt, cfg, device=device, prefer_ema=True)
    elf_model.eval()

    report: Dict[str, Any] = {
        "device": str(device),
        "gpu_name": torch.cuda.get_device_name(0) if device.type == "cuda" else str(device),
        "elf_checkpoint": elf_meta,
        "track_a1_test_id": {},
        "track_a1_test_ood": {},
        "track_a2_duration_compression": {},
        "track_b_c2vc_single": {},
        "track_b_c2vc_30s_storyboard": {},
    }

    # 0. Optional Zero-Shot Unadapted ELF-B-xsum-torch migration diagnostic
    if args.include_zeroshot:
        print("[eval] Running Zero-Shot Unadapted ELF-B-xsum-torch diagnostic...", flush=True)
        zs_model, _ = load_elf_weights("embedded-language-flows/ELF-B-xsum-torch", ELFConfig(use_bf16=(device.type == "cuda" and torch.cuda.is_bf16_supported())), device=device)
        zs_m, _ = eval_elf_on_split(zs_model, encoder, tokenizer, cfg, test_id[:64], SamplingSpec(mode="base", num_steps=32), args.batch_size)
        report["track_a1_test_id"]["elf_zeroshot_unadapted"] = zs_m
        del zs_model
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    # 1. Rule-Scale Baseline on Track A2 (`180f -> 120f` and `180f -> 90f`)
    rule_preds = [
        {"mfdsl": r["rule_scale_baseline_mfdsl"], "resampled": False, "latency_sec": 0.0005}
        for r in test_edit
    ]
    report["track_a2_duration_compression"]["rule_linear_scale"] = summarize_scene_predictions(
        test_edit, rule_preds, check_exact_frames=True
    )

    # 2. Matched Autoregressive T5-Small Baseline (Greedy K=1 & Verifier-Retry K=4)
    if args.ar_ckpt and Path(args.ar_ckpt).exists():
        print(f"[eval] Evaluating Autoregressive T5-Small baseline from {args.ar_ckpt}...", flush=True)
        ar_model = AutoModelForSeq2SeqLM.from_pretrained(args.ar_ckpt).to(device)
        for ar_name, k_cand in [("ar_t5_greedy_k1", 1), ("ar_t5_verifier_retry_k4", 4)]:
            m_id, p_id = eval_ar_on_split(ar_model, tokenizer, device, test_id, k_cand, args.batch_size)
            m_ood, p_ood = eval_ar_on_split(ar_model, tokenizer, device, test_ood, k_cand, args.batch_size)
            m_ed, p_ed = eval_ar_on_split(ar_model, tokenizer, device, test_edit, k_cand, args.batch_size, check_exact_frames=True)
            m_c2, p_c2 = eval_ar_on_split(ar_model, tokenizer, device, c2vc_single, k_cand, args.batch_size)
            report["track_a1_test_id"][ar_name] = m_id
            report["track_a1_test_ood"][ar_name] = m_ood
            report["track_a2_duration_compression"][ar_name] = m_ed
            report["track_b_c2vc_single"][ar_name] = m_c2
            if k_cand == 1:
                write_jsonl(pred_dir / "ar_greedy_test_id.jsonl", p_id)
                write_jsonl(pred_dir / "ar_greedy_c2vc_single.jsonl", p_c2)
        report["track_b_c2vc_30s_storyboard"]["ar_t5_sequential_6shots"] = eval_ar_storyboards(
            ar_model, tokenizer, device, c2vc_sb
        )
        del ar_model
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    # 3. ELF-B Step Sweep & Single-Variable Guidance Ablations
    elf_configs = [
        ("elf_base_8steps", SamplingSpec(mode="base", num_steps=8)),
        ("elf_base_16steps", SamplingSpec(mode="base", num_steps=16)),
        ("elf_base_32steps", SamplingSpec(mode="base", num_steps=32)),
        ("elf_post_repair_only_32steps", SamplingSpec(mode="post_repair", num_steps=32)),
        ("elf_flow_resample_only_32steps", SamplingSpec(mode="flow_resample", num_steps=32, branch_t=0.45, branch_candidates=4)),
        ("motionflow_full_32steps", SamplingSpec(mode="full", num_steps=32, branch_t=0.45, branch_candidates=4)),
    ]

    for name, spec in elf_configs:
        print(f"[eval] Running {name} ({spec})...", flush=True)
        m_id, p_id = eval_elf_on_split(elf_model, encoder, tokenizer, cfg, test_id, spec, args.batch_size)
        m_ood, p_ood = eval_elf_on_split(elf_model, encoder, tokenizer, cfg, test_ood, spec, args.batch_size)
        report["track_a1_test_id"][name] = m_id
        report["track_a1_test_ood"][name] = m_ood

        if spec.num_steps == 32:
            m_ed, p_ed = eval_elf_on_split(elf_model, encoder, tokenizer, cfg, test_edit, spec, args.batch_size, check_exact_frames=True)
            m_c2, p_c2 = eval_elf_on_split(elf_model, encoder, tokenizer, cfg, c2vc_single, spec, args.batch_size)
            report["track_a2_duration_compression"][name] = m_ed
            report["track_b_c2vc_single"][name] = m_c2

            if name in ("elf_base_32steps", "motionflow_full_32steps"):
                write_jsonl(pred_dir / f"{name}_test_id.jsonl", p_id)
                write_jsonl(pred_dir / f"{name}_test_ood.jsonl", p_ood)
                write_jsonl(pred_dir / f"{name}_duration_edit.jsonl", p_ed)
                write_jsonl(pred_dir / f"{name}_c2vc_single.jsonl", p_c2)

    # 4. Track B 30-Second 6-Shot Storyboard Batch-Parallel Generation (`Batch = 6` simultaneously!)
    for sb_name, sb_spec in [
        ("elf_base_parallel_batch6", SamplingSpec(mode="base", num_steps=32)),
        ("motionflow_full_parallel_batch6", SamplingSpec(mode="full", num_steps=32, branch_t=0.45, branch_candidates=4)),
    ]:
        print(f"[eval] Running 30s Multi-Shot Storyboards: {sb_name}...", flush=True)
        sb_outs = [
            guided_sample_storyboard(elf_model, encoder, tokenizer, row, cfg, sb_spec, seed=7000 + i)
            for i, row in enumerate(c2vc_sb)
        ]
        wt = sorted(o["wall_clock_sec"] for o in sb_outs) if sb_outs else [0.0]
        shot_ok = sum(o["shot_valid_count"] for o in sb_outs)
        shot_tot = max(1, sum(o["shot_total"] for o in sb_outs))
        sb_ok = sum(1 for o in sb_outs if o["storyboard_valid"])
        report["track_b_c2vc_30s_storyboard"][sb_name] = {
            "storyboard_count": len(c2vc_sb),
            "shot_pass_rate": round(shot_ok / shot_tot, 4),
            "full_30s_storyboard_pass_rate": round(sb_ok / max(1, len(c2vc_sb)), 4),
            "localized_resampled_shots_total": sum(o["resampled_shots"] for o in sb_outs),
            "latency_p50_sec": round(wt[len(wt) // 2], 4),
            "latency_p95_sec": round(wt[min(len(wt) - 1, int(len(wt) * 0.95))], 4),
        }
        if sb_name == "motionflow_full_parallel_batch6":
            write_jsonl(pred_dir / "motionflow_full_c2vc_storyboards.jsonl", sb_outs)

    summary_path = out_dir / "eval_summary.json"
    summary_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if args.drive_dir and Path("/content/drive/MyDrive").exists():
        drive_exp = Path(args.drive_dir) / "experiments" / (out_dir.name or "v3_benchmark")
        if drive_exp.exists():
            shutil.rmtree(drive_exp)
        shutil.copytree(out_dir, drive_exp)

    print(json.dumps(report, indent=2, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
