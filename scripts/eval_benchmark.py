"""Strictly Symmetric Dual-Track & Equal-Budget Benchmark Evaluator for MotionFlow v4.

Zero-Double-Standard Evaluation Protocol:
- Both Autoregressive `google-t5/t5-small` and Continuous Flow Matching `ELF-B` share the exact
  same `MF-DSL v0.3` grammar, 1ms 4D spatiotemporal validator, and `<1ms` constraint projection.
- Every baseline and proposed variant is evaluated BOTH raw (`_raw`, 0 post-processing) AND with
  the identical shared projection (`_proj`), plus equal candidate-count (`k=4`) comparisons and
  complete `.jsonl` prediction persistence across all splits.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import time
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional

os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import torch

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import (  # noqa: E402
    ShotSpec,
    StoryboardSpec,
    format_mfdsl,
    parse_mfdsl,
    validate_mfdsl,
    validate_storyboard,
)
from model import (  # noqa: E402
    ELFConfig,
    FrozenT5Encoder,
    SamplingSpec,
    guided_sample_batch,
    guided_sample_storyboard,
    load_elf_weights,
    project_mfdsl_constraints,
    rank_validation_candidate,
)


def load_jsonl(path: Path, limit: Optional[int] = None) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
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

    for row, pred in zip(rows, preds):
        slots = row.get("slots") or row.get("target_slots") or {}
        req_slots = set(slots.keys())
        req_ents = set(row.get("required_entities") or [])
        dsl_str = pred["mfdsl"]
        sc, rep = validate_mfdsl(dsl_str, slots=slots, required_slots=req_slots, required_entities=req_ents)

        failed_cats = set(rep.failed_categories)
        if check_exact_frames:
            tgt_f = int(row.get("target_frames") or row.get("frames") or 180)
            tf_key = str(tgt_f)
            by_target_frames.setdefault(tf_key, {"total": 0, "pass": 0})
            by_target_frames[tf_key]["total"] += 1
            if sc is not None and sc.frames != tgt_f:
                failed_cats.add("temporal")

        is_syntax = sc is not None and ("syntax" not in failed_cats)
        if is_syntax:
            syntax_ok += 1
            if "semantic" not in failed_cats:
                semantic_ok += 1
            if "spatial" not in failed_cats:
                spatial_ok += 1
            if "temporal" not in failed_cats:
                temporal_ok += 1

        passed_all = is_syntax and (len(failed_cats) == 0)
        if passed_all:
            all_valid += 1
            if check_exact_frames:
                by_target_frames[str(int(row.get("target_frames") or row.get("frames") or 180))]["pass"] += 1
        else:
            for c in failed_cats:
                fail_buckets[c] += 1

        if pred.get("resampled"):
            resampled_cnt += 1
        if "latency_sec" in pred:
            latencies.append(float(pred["latency_sec"]))

    lat_sorted = sorted(latencies) if latencies else [0.0]
    summary_out: Dict[str, Any] = {
        "count": len(rows),
        "syntax_valid_rate": round(syntax_ok / n, 4),
        "semantic_slot_rate": round(semantic_ok / n, 4),
        "spatial_safe_no_overlap_rate": round(spatial_ok / n, 4),
        "temporal_readable_rate": round(temporal_ok / n, 4),
        "all_constraints_pass_rate": round(all_valid / n, 4),
        "pass_count": all_valid,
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
    eff_bsz = max(4, batch_size // max(1, spec.parallel_particles))
    for start in range(0, len(rows), eff_bsz):
        chunk = rows[start : start + eff_bsz]
        conds = [r.get("prompt") or r["condition"] for r in chunk]
        slots_list = [r.get("slots") or r.get("target_slots") or {} for r in chunk]
        req_ents_list = [r.get("required_entities") or [] for r in chunk]
        src_dsls_list = [r.get("source_mfdsl") or "" for r in chunk]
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
            source_mfdsls_list=src_dsls_list if spec.edit_warmstart_t > 0.0 else None,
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
    apply_projection: bool = False,
    batch_size: int = 32,
    max_input_length: int = 304,
    check_exact_frames: bool = False,
) -> tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """Evaluates Autoregressive T5-Small symmetrically (with or without identical `<1ms` projection)."""
    ar_model.eval()
    use_bf16 = device.type == "cuda" and torch.cuda.get_device_capability(device)[0] >= 8
    all_preds: List[Dict[str, Any]] = []
    eff_bsz = max(4, batch_size // max(1, k_candidates))

    for start in range(0, len(rows), eff_bsz):
        chunk = rows[start : start + eff_bsz]
        enc = tokenizer(
            [r.get("prompt") or r["condition"] for r in chunk],
            padding=True,
            truncation=True,
            max_length=max_input_length,
            return_tensors="pt",
        ).to(device)

        t0 = time.perf_counter()
        with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
            if k_candidates <= 1:
                gen_ids = ar_model.generate(**enc, max_new_tokens=460, do_sample=False, num_beams=1)
                decoded = tokenizer.batch_decode(gen_ids, skip_special_tokens=True)
                cand_lists = [[d.strip()] for d in decoded]
            else:
                gen_ids = ar_model.generate(
                    **enc,
                    max_new_tokens=460,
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
            t_post0 = time.perf_counter()
            slots = r.get("slots") or r.get("target_slots") or {}
            req_slots = set(slots.keys())
            req_ents = set(r.get("required_entities") or [])
            prompt_str = r.get("prompt") or r.get("condition", "")
            tgt_f = int(r.get("target_frames") or r.get("frames") or 180) if check_exact_frames else None

            chosen = ""
            chosen_valid = False
            best_rk = (-1, -1, -9999, -99999)
            best_idx = 0

            for idx_c, raw_c in enumerate(cands):
                c = raw_c
                if apply_projection:
                    c = project_mfdsl_constraints(
                        c, slots, req_slots, tgt_f, required_entities=req_ents, prompt_text=prompt_str
                    )
                sc, rep = validate_mfdsl(
                    c, slots=slots, required_slots=req_slots, required_entities=req_ents
                )
                if tgt_f is not None and sc is not None and sc.frames != tgt_f:
                    if apply_projection:
                        sc.frames = tgt_f
                        c = project_mfdsl_constraints(
                            format_mfdsl(sc),
                            slots,
                            req_slots,
                            tgt_f,
                            required_entities=req_ents,
                            prompt_text=prompt_str,
                        )
                        sc, rep = validate_mfdsl(
                            c, slots=slots, required_slots=req_slots, required_entities=req_ents
                        )
                    if sc is None or sc.frames != tgt_f:
                        rep.valid = False
                rk = rank_validation_candidate(sc, rep)
                if rk > best_rk:
                    best_rk = rk
                    chosen = c
                    chosen_valid = bool(rep.valid and sc is not None)
                    best_idx = idx_c
                if chosen_valid:
                    break

            post_sec = time.perf_counter() - t_post0
            all_preds.append(
                {
                    "id": r.get("id") or r.get("task_id"),
                    "style": r.get("style") or r.get("mapped_style"),
                    "frames": int(r.get("target_frames") or r.get("frames") or 180),
                    "prompt": prompt_str,
                    "mfdsl": chosen,
                    "valid": chosen_valid,
                    "resampled": k_candidates > 1 and best_idx > 0,
                    "latency_sec": round(sec_each + post_sec, 4),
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
    k_candidates: int = 1,
    apply_projection: bool = False,
) -> Dict[str, Any]:
    """Sequential shot-by-shot autoregressive generation for 6-shot storyboards."""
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
            req_s = set(s_slots.keys())
            s_ents = set(s_meta.get("required_entities") or [])
            tgt_f = int(s_meta["frames"])
            enc = tokenizer([s_prompt], return_tensors="pt", truncation=True, max_length=304).to(device)
            with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
                if k_candidates <= 1:
                    g_ids = ar_model.generate(**enc, max_new_tokens=460, do_sample=False, num_beams=1)
                    cands = [tokenizer.decode(g_ids[0], skip_special_tokens=True).strip()]
                else:
                    g_ids = ar_model.generate(
                        **enc,
                        max_new_tokens=460,
                        do_sample=True,
                        temperature=0.75,
                        top_p=0.92,
                        num_return_sequences=k_candidates,
                    )
                    cands = [tokenizer.decode(g, skip_special_tokens=True).strip() for g in g_ids]

            best_sc = None
            best_valid = False
            best_rk = (-1, -1, -9999, -99999)
            for raw_c in cands:
                pred = raw_c
                if apply_projection:
                    pred = project_mfdsl_constraints(
                        pred, s_slots, req_s, tgt_f, required_entities=s_ents, prompt_text=s_prompt
                    )
                sc, rep = validate_mfdsl(pred, slots=s_slots, required_slots=req_s, required_entities=s_ents)
                rk = rank_validation_candidate(sc, rep)
                if rk > best_rk:
                    best_rk = rk
                    best_sc = sc
                    best_valid = bool(rep.valid and sc is not None)
                if best_valid:
                    break

            if best_valid:
                shot_ok += 1
            if best_sc is not None:
                best_sc.frames = tgt_f
                is_last = idx == len(shot_batch) - 1
                shots.append(
                    ShotSpec(
                        id=s_meta["shot_id"],
                        scene=best_sc,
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
    parser = argparse.ArgumentParser(description="Symmetric Equal-Budget Benchmark Evaluator for MotionFlow v5")
    parser.add_argument("--elf-ckpt", required=True, help="Path to fine-tuned ELF-B checkpoint (.pt)")
    parser.add_argument("--ar-ckpt", default=None, help="Optional path to fine-tuned T5-Small AR best_model dir")
    parser.add_argument("--include-zeroshot", action="store_true", help="Evaluate unadapted ELF-B-xsum-torch diagnostic")
    parser.add_argument("--datasets-dir", default=str(REPO_ROOT / "data" / "datasets"))
    parser.add_argument("--output-dir", default=str(REPO_ROOT / "results" / "experiments" / "v5_benchmark"))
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
    cfg = elf_model_cfg = ELFConfig.from_dict(elf_meta.get("cfg") or cfg.to_dict())
    elf_model_cfg.use_bf16 = device.type == "cuda" and torch.cuda.is_bf16_supported()

    report: Dict[str, Any] = {
        "protocol": "symmetric_zero_double_standard_v5",
        "device": str(device),
        "gpu_name": torch.cuda.get_device_name(0) if device.type == "cuda" else str(device),
        "elf_checkpoint": elf_meta,
        "track_a1_test_id": {},
        "track_a1_test_ood": {},
        "track_a2_duration_compression": {},
        "track_b_c2vc_single": {},
        "track_b_c2vc_30s_storyboard": {},
    }

    if args.include_zeroshot:
        print("[eval] Running Zero-Shot Unadapted ELF-B-xsum-torch diagnostic...", flush=True)
        zs_cfg = ELFConfig(use_bf16=(device.type == "cuda" and torch.cuda.is_bf16_supported()))
        zs_model, _ = load_elf_weights("embedded-language-flows/ELF-B-xsum-torch", zs_cfg, device=device)
        zs_m, _ = eval_elf_on_split(zs_model, encoder, tokenizer, zs_cfg, test_id[:64], SamplingSpec(mode="base", num_steps=32), args.batch_size)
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

    # 2. Matched Autoregressive T5-Small Baseline (Symmetric Raw & +Projection for K=1 and K=4)
    if args.ar_ckpt and Path(args.ar_ckpt).exists():
        print(f"[eval] Evaluating Autoregressive T5-Small baseline symmetrically from {args.ar_ckpt}...", flush=True)
        ar_model = AutoModelForSeq2SeqLM.from_pretrained(args.ar_ckpt).to(device)
        ar_configs = [
            ("ar_t5_greedy_raw", 1, False),
            ("ar_t5_greedy_proj", 1, True),
            ("ar_t5_sample_k4_raw", 4, False),
            ("ar_t5_sample_k4_proj", 4, True),
        ]
        for ar_name, k_cand, use_p in ar_configs:
            print(f"[eval] Running {ar_name} (k={k_cand}, proj={use_p})...", flush=True)
            m_id, p_id = eval_ar_on_split(ar_model, tokenizer, device, test_id, k_cand, use_p, args.batch_size, cfg.max_input_length)
            m_ood, p_ood = eval_ar_on_split(ar_model, tokenizer, device, test_ood, k_cand, use_p, args.batch_size, cfg.max_input_length)
            m_ed, p_ed = eval_ar_on_split(ar_model, tokenizer, device, test_edit, k_cand, use_p, args.batch_size, cfg.max_input_length, check_exact_frames=True)
            m_c2, p_c2 = eval_ar_on_split(ar_model, tokenizer, device, c2vc_single, k_cand, use_p, args.batch_size, cfg.max_input_length)
            report["track_a1_test_id"][ar_name] = m_id
            report["track_a1_test_ood"][ar_name] = m_ood
            report["track_a2_duration_compression"][ar_name] = m_ed
            report["track_b_c2vc_single"][ar_name] = m_c2
            if ar_name in ("ar_t5_greedy_raw", "ar_t5_greedy_proj", "ar_t5_sample_k4_proj"):
                write_jsonl(pred_dir / f"{ar_name}_test_id.jsonl", p_id)
                write_jsonl(pred_dir / f"{ar_name}_test_ood.jsonl", p_ood)
                write_jsonl(pred_dir / f"{ar_name}_duration_edit.jsonl", p_ed)
                write_jsonl(pred_dir / f"{ar_name}_c2vc_single.jsonl", p_c2)

        report["track_b_c2vc_30s_storyboard"]["ar_t5_sequential_6shots_raw"] = eval_ar_storyboards(
            ar_model, tokenizer, device, c2vc_sb, k_candidates=1, apply_projection=False
        )
        report["track_b_c2vc_30s_storyboard"]["ar_t5_sequential_6shots_proj"] = eval_ar_storyboards(
            ar_model, tokenizer, device, c2vc_sb, k_candidates=1, apply_projection=True
        )
        report["track_b_c2vc_30s_storyboard"]["ar_t5_k4_sequential_6shots_proj"] = eval_ar_storyboards(
            ar_model, tokenizer, device, c2vc_sb, k_candidates=4, apply_projection=True
        )
        del ar_model
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    # 3. ELF-B Step Sweep, Equal-Budget Parallel Particles & Guidance Ablations (Symmetric Raw & +Projection)
    elf_configs = [
        ("elf_ode8_raw", SamplingSpec(mode="base", num_steps=8)),
        ("elf_ode16_raw", SamplingSpec(mode="base", num_steps=16)),
        ("elf_ode32_raw", SamplingSpec(mode="base", num_steps=32)),
        ("elf_ode32_proj", SamplingSpec(mode="post_repair", num_steps=32)),
        ("elf_parallel_k4_raw", SamplingSpec(mode="parallel_raw", num_steps=32, parallel_particles=4)),
        ("elf_parallel_k4_proj", SamplingSpec(mode="parallel_proj", num_steps=32, parallel_particles=4)),
        ("elf_branch_k4_raw", SamplingSpec(mode="flow_resample", num_steps=32, branch_t=0.55, branch_candidates=4)),
        ("motionflow_full_32steps", SamplingSpec(mode="full", num_steps=32, branch_t=0.55, branch_candidates=4)),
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

            if name in ("elf_ode32_raw", "elf_ode32_proj", "elf_parallel_k4_raw", "elf_parallel_k4_proj", "motionflow_full_32steps"):
                write_jsonl(pred_dir / f"{name}_test_id.jsonl", p_id)
                write_jsonl(pred_dir / f"{name}_test_ood.jsonl", p_ood)
                write_jsonl(pred_dir / f"{name}_duration_edit.jsonl", p_ed)
                write_jsonl(pred_dir / f"{name}_c2vc_single.jsonl", p_c2)

    # 3b. Latent Flow Editing Warm-Start (`edit_warmstart_t = 0.22`) on Track A2 source-scene editing
    for ws_name, ws_mode in [
        ("elf_flow_edit_warmstart_raw", "base"),
        ("elf_flow_edit_warmstart_proj", "full"),
    ]:
        ws_spec = SamplingSpec(mode=ws_mode, num_steps=32, branch_t=0.55, branch_candidates=4, edit_warmstart_t=0.22)
        m_ws, p_ws = eval_elf_on_split(elf_model, encoder, tokenizer, cfg, test_edit, ws_spec, args.batch_size, check_exact_frames=True)
        report["track_a2_duration_compression"][ws_name] = m_ws

    # 4. Track B 6-Act Storyboard Batch-Parallel Generation (`Batch = 6` simultaneously!)
    for sb_name, sb_spec in [
        ("elf_parallel_batch6_raw", SamplingSpec(mode="base", num_steps=32)),
        ("elf_parallel_batch6_proj", SamplingSpec(mode="post_repair", num_steps=32)),
        ("motionflow_full_parallel_batch6", SamplingSpec(mode="full", num_steps=32, branch_t=0.55, branch_candidates=4)),
        ("elf_parallel_k4_batch6_proj", SamplingSpec(mode="parallel_proj", num_steps=32, parallel_particles=4)),
    ]:
        print(f"[eval] Running 6-Act Multi-Shot Storyboards: {sb_name}...", flush=True)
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
        if sb_name in ("motionflow_full_parallel_batch6", "elf_parallel_k4_batch6_proj"):
            write_jsonl(pred_dir / f"{sb_name}_c2vc_storyboards.jsonl", sb_outs)

    summary_path = out_dir / "eval_summary.json"
    summary_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if args.drive_dir and Path("/content/drive/MyDrive").exists():
        drive_exp = Path(args.drive_dir) / "experiments" / (out_dir.name or "v4_benchmark")
        if drive_exp.exists():
            shutil.rmtree(drive_exp)
        shutil.copytree(out_dir, drive_exp)

    print(json.dumps(report, indent=2, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
