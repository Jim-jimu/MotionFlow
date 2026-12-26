"""Fine-tune official pretrained `ELF-B` (105M) on MotionFlow `MF-DSL` v2 dataset.

Features:
- Loads official Hugging Face checkpoint `embedded-language-flows/ELF-B-xsum-torch` by default
  (or `--init-from scratch` for local smoke testing / from-scratch ablation).
- Dual-backup persistence (`--output-dir` + `--drive-dir`):
  - Full resumable training state (`latest_resume.pt`, incl. optimizer & RNG) written to Drive
    in-place so session disconnects resume seamlessly without Drive bloat.
  - Compact `~198 MB` FP16 EMA inference checkpoint (`best_elf_mfdsl_ema_fp16.pt`) exported
    to both `--output-dir` and `--drive-dir/checkpoints/` for local download.
- Structured JSONL metrics (`train_log.jsonl`) + periodic online `MF-DSL` constraint pass-rate
  validation on `val.jsonl`.
"""

from __future__ import annotations

import argparse
import copy
import json
import math
import os
import random

os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
import shutil
import sys
import time
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np
import torch
from torch.optim.lr_scheduler import LambdaLR
from torch.utils.data import DataLoader

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import validate_mfdsl  # noqa: E402
from model import (  # noqa: E402
    ELFConfig,
    FrozenT5Encoder,
    MFDSLFlowDataset,
    PureMuonAuxAdam,
    SamplingSpec,
    build_elf_model,
    collate_mfdsl_batch,
    elf_train_step,
    export_inference_checkpoint,
    load_elf_weights,
    sample_mfdsl_batch,
)
from model.flow_engine import get_pad_token_id  # noqa: E402


def select_device(requested: str = "auto") -> torch.device:
    if requested != "auto":
        return torch.device(requested)
    if torch.cuda.is_available():
        return torch.device("cuda")
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def make_cosine_warmup_scheduler(
    optimizer: torch.optim.Optimizer,
    total_steps: int,
    warmup_steps: int,
    min_lr_ratio: float = 0.08,
) -> LambdaLR:
    def lr_lambda(step: int) -> float:
        if warmup_steps > 0 and step < warmup_steps:
            return float(step + 1) / float(max(1, warmup_steps))
        prog = (step - warmup_steps) / float(max(1, total_steps - warmup_steps))
        prog = min(1.0, max(0.0, prog))
        cosine = 0.5 * (1.0 + math.cos(math.pi * prog))
        return min_lr_ratio + (1.0 - min_lr_ratio) * cosine

    return LambdaLR(optimizer, lr_lambda=lr_lambda)


@torch.no_grad()
def evaluate_val_pass_rate(
    base_model,
    ema_params: Dict[str, torch.Tensor],
    encoder: FrozenT5Encoder,
    tokenizer,
    val_ds: MFDSLFlowDataset,
    cfg: ELFConfig,
    num_eval: int = 64,
    batch_size: int = 32,
    num_steps: int = 32,
) -> Dict[str, Any]:
    eval_model = copy.deepcopy(base_model)
    eval_model.load_state_dict(ema_params, strict=False)
    eval_model.eval()

    subset = val_ds.rows[: min(num_eval, len(val_ds))]
    spec = SamplingSpec(mode="base", num_steps=num_steps, cfg_scale=1.0, self_cond_cfg_scale=1.0)
    syntax_ok = 0
    full_valid = 0
    proj_valid = 0
    sample_preview = ""

    from model.projection import project_mfdsl_constraints

    t0 = time.perf_counter()
    for start in range(0, len(subset), batch_size):
        chunk = subset[start : start + batch_size]
        conds = [r["condition"] for r in chunk]
        preds = sample_mfdsl_batch(
            model=eval_model,
            encoder=encoder,
            tokenizer=tokenizer,
            conditions=conds,
            cfg=cfg,
            spec=spec,
            seed=2026 + start,
        )
        for row, pred in zip(chunk, preds):
            if not sample_preview:
                sample_preview = pred[:200]
            req_s = set(row["slots"].keys())
            req_e = set(row.get("required_entities") or [])
            sc, rep = validate_mfdsl(
                pred, slots=row["slots"], required_slots=req_s, required_entities=req_e
            )
            if sc is not None:
                syntax_ok += 1
            if rep.valid:
                full_valid += 1
            proj_pred = project_mfdsl_constraints(
                pred,
                row["slots"],
                req_s,
                row.get("frames"),
                required_entities=req_e,
                prompt_text=row["condition"],
            )
            _, rep_proj = validate_mfdsl(
                proj_pred, slots=row["slots"], required_slots=req_s, required_entities=req_e
            )
            if rep_proj.valid:
                proj_valid += 1

    elapsed = time.perf_counter() - t0
    del eval_model
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    n = max(1, len(subset))
    return {
        "val_samples": len(subset),
        "val_syntax_rate": round(syntax_ok / n, 4),
        "val_valid_rate": round(full_valid / n, 4),
        "val_projected_valid_rate": round(proj_valid / n, 4),
        "val_eval_sec": round(elapsed, 2),
        "sample_preview": sample_preview,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Fine-tune ELF-B (105M) on MotionFlow MF-DSL v2")
    parser.add_argument(
        "--init-from",
        default="embedded-language-flows/ELF-B-xsum-torch",
        help="HF repo ID, local checkpoint path, or 'scratch'",
    )
    parser.add_argument("--train-jsonl", default=str(REPO_ROOT / "data" / "datasets" / "train.jsonl"))
    parser.add_argument("--val-jsonl", default=str(REPO_ROOT / "data" / "datasets" / "val.jsonl"))
    parser.add_argument("--output-dir", default=str(REPO_ROOT / "outputs" / "elf_mfdsl_v5"))
    parser.add_argument(
        "--drive-dir",
        default="/content/drive/MyDrive/MotionFlow",
        help="Google Drive root for resumable & best inference checkpoints (ignored if not mounted)",
    )
    parser.add_argument("--epochs", type=int, default=80)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--grad-accum", type=int, default=1)
    parser.add_argument("--optimizer", choices=["muon", "adamw"], default="muon")
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--warmup-steps", type=int, default=180)
    parser.add_argument("--ema-decay", type=float, default=0.995)
    parser.add_argument("--max-length", type=int, default=672)
    parser.add_argument("--grad-ckpt", action="store_true", help="Force gradient checkpointing")
    parser.add_argument("--eval-every", type=int, default=4)
    parser.add_argument("--save-every", type=int, default=4)
    parser.add_argument("--val-samples", type=int, default=64)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--device", default="auto")
    parser.add_argument("--smoke-test", action="store_true", help="Run 2-step quick sanity check")
    args = parser.parse_args()

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
        torch.set_float32_matmul_precision("high")
        torch.backends.cuda.matmul.allow_tf32 = True

    device = select_device(args.device)
    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    drive_root = Path(args.drive_dir) if args.drive_dir else None
    drive_ckpt_dir: Optional[Path] = None
    ckpt_subdir = out_dir.name or "elf_mfdsl_v3"
    if drive_root is not None and drive_root.parent.exists() and "/content/drive" in str(drive_root):
        if Path("/content/drive/MyDrive").exists():
            drive_ckpt_dir = drive_root / "checkpoints" / ckpt_subdir
            drive_ckpt_dir.mkdir(parents=True, exist_ok=True)
            print(f"[drive] Mounted Google Drive backup active at: {drive_ckpt_dir}", flush=True)
        else:
            print("[drive] /content/drive/MyDrive not mounted; saving to --output-dir only.", flush=True)
    elif drive_root is not None and not str(drive_root).startswith("/content/drive"):
        drive_ckpt_dir = drive_root / "checkpoints" / ckpt_subdir
        drive_ckpt_dir.mkdir(parents=True, exist_ok=True)

    from transformers import AutoTokenizer

    auto_grad_ckpt = args.grad_ckpt or (
        device.type == "cuda" and (torch.cuda.get_device_properties(device).total_memory / (1024 ** 3)) < 20.0
    )
    cfg = ELFConfig(
        max_length=args.max_length,
        ema_decay=args.ema_decay,
        use_bf16=(device.type == "cuda" and torch.cuda.is_bf16_supported()),
        gradient_checkpointing=auto_grad_ckpt,
    )
    print(f"[init] Device={device} | Loading tokenizer & frozen encoder {cfg.encoder_model_name}...", flush=True)
    tokenizer = AutoTokenizer.from_pretrained(cfg.encoder_model_name)
    cfg.vocab_size = len(tokenizer)
    pad_id = get_pad_token_id(tokenizer, cfg.pad_token)

    encoder = FrozenT5Encoder(cfg.encoder_model_name).to(device)

    limit_train = 16 if args.smoke_test else None
    limit_val = 8 if args.smoke_test else None
    train_ds = MFDSLFlowDataset(args.train_jsonl, tokenizer, cfg.max_input_length, limit=limit_train)
    val_ds = MFDSLFlowDataset(args.val_jsonl, tokenizer, cfg.max_input_length, limit=limit_val)

    eff_bsz = min(args.batch_size, len(train_ds))
    train_loader = DataLoader(
        train_ds,
        batch_size=eff_bsz,
        shuffle=True,
        drop_last=(not args.smoke_test and len(train_ds) >= eff_bsz),
        num_workers=0,
        pin_memory=(device.type == "cuda"),
        collate_fn=lambda b: collate_mfdsl_batch(b, max_seq_length=cfg.max_length, pad_token_id=pad_id),
    )

    if args.init_from.lower() == "scratch":
        print("[init] Building ELF-B from random initialization...", flush=True)
        model = build_elf_model(cfg, device=device)
        init_meta = {"source": "scratch"}
    else:
        print(f"[init] Loading pretrained ELF-B weights from {args.init_from}...", flush=True)
        model, init_meta = load_elf_weights(args.init_from, cfg, device=device, prefer_ema=True)
        print(f"[init] Loaded pretrained ELF-B: {init_meta}", flush=True)

    n_params = sum(p.numel() for p in model.parameters())
    print(f"[init] ELF-B trainable parameters: {n_params:,} | Train rows: {len(train_ds)} | Val rows: {len(val_ds)}", flush=True)

    epochs = 1 if args.smoke_test else args.epochs
    steps_per_epoch = max(1, len(train_loader))
    total_opt_steps = max(1, (steps_per_epoch * epochs) // max(1, args.grad_accum))

    if args.optimizer == "muon":
        optimizer: torch.optim.Optimizer = PureMuonAuxAdam(model, lr=args.lr, weight_decay=0.0)
    else:
        optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, betas=(0.9, 0.95), weight_decay=0.01)

    scheduler = make_cosine_warmup_scheduler(
        optimizer,
        total_steps=total_opt_steps,
        warmup_steps=min(args.warmup_steps, max(1, total_opt_steps // 5)),
    )
    ema_params: Dict[str, torch.Tensor] = {k: v.detach().clone() for k, v in model.named_parameters()}

    start_epoch = 0
    global_step = 0
    best_val_valid = -1.0
    best_val_syntax = -1.0

    # Check Drive or local output-dir for automatic resume
    resume_candidates = []
    if drive_ckpt_dir is not None:
        resume_candidates.append(drive_ckpt_dir / "latest_resume.pt")
    resume_candidates.append(out_dir / "latest_resume.pt")
    for rc in resume_candidates:
        if rc.is_file() and not args.smoke_test:
            print(f"[resume] Restoring training state from {rc}...", flush=True)
            state_raw = torch.load(rc, map_location="cpu", weights_only=False)
            model.load_state_dict(state_raw["params"], strict=False)
            ema_params = {k: v.to(device) for k, v in state_raw["ema_params"].items()}
            optimizer.load_state_dict(state_raw["opt_state"])
            for pg in optimizer.param_groups:
                pg["lr"] = args.lr
                pg["initial_lr"] = args.lr
            start_epoch = int(state_raw["epoch"])
            global_step = start_epoch * steps_per_epoch
            completed_opt_steps = (start_epoch * steps_per_epoch) // max(1, args.grad_accum)
            scheduler = make_cosine_warmup_scheduler(
                optimizer,
                total_steps=total_opt_steps,
                warmup_steps=min(args.warmup_steps, max(1, total_opt_steps // 5)),
            )
            for _ in range(completed_opt_steps):
                scheduler.step()
            best_val_valid = float(state_raw.get("best_val_valid", -1.0))
            best_val_syntax = float(state_raw.get("best_val_syntax", -1.0))
            print(f"[resume] Resumed at epoch={start_epoch}, step={global_step}, best_valid={best_val_valid:.4f}", flush=True)
            break

    log_path = out_dir / "train_log.jsonl"
    best_local_fp16 = out_dir / "best_elf_mfdsl_ema_fp16.pt"

    for epoch in range(start_epoch + 1, epochs + 1):
        ep_t0 = time.perf_counter()
        sum_loss, sum_l2, sum_ce, n_batches = 0.0, 0.0, 0.0, 0

        for b_idx, batch in enumerate(train_loader, start=1):
            if args.smoke_test and b_idx > 2:
                break
            global_step += 1
            m = elf_train_step(
                model=model,
                encoder=encoder,
                optimizer=optimizer,
                lr_scheduler=scheduler,
                ema_params=ema_params,
                batch=batch,
                cfg=cfg,
                step_idx=global_step,
                grad_accum_steps=args.grad_accum,
            )
            sum_loss += m["loss"]
            sum_l2 += m["l2_loss"]
            sum_ce += m["ce_loss"]
            n_batches += 1
            if not args.smoke_test and (b_idx % 50 == 0):
                print(
                    f"  [epoch {epoch:02d} | batch {b_idx:03d}/{len(train_loader):03d} | step {global_step:04d}] "
                    f"running_loss={sum_loss/n_batches:.4f} (L2={sum_l2/n_batches:.4f}, CE={sum_ce/n_batches:.4f})",
                    flush=True,
                )

        ep_sec = time.perf_counter() - ep_t0
        cur_lr = float(optimizer.param_groups[0]["lr"])
        rec: Dict[str, Any] = {
            "epoch": epoch,
            "step": global_step,
            "lr": round(cur_lr, 7),
            "loss": round(sum_loss / max(1, n_batches), 5),
            "l2_loss": round(sum_l2 / max(1, n_batches), 5),
            "ce_loss": round(sum_ce / max(1, n_batches), 5),
            "epoch_sec": round(ep_sec, 2),
        }

        should_eval = args.smoke_test or (epoch % args.eval_every == 0) or (epoch == epochs)
        if should_eval:
            val_metrics = evaluate_val_pass_rate(
                base_model=model,
                ema_params=ema_params,
                encoder=encoder,
                tokenizer=tokenizer,
                val_ds=val_ds,
                cfg=cfg,
                num_eval=4 if args.smoke_test else args.val_samples,
                batch_size=min(32, eff_bsz),
                num_steps=8 if args.smoke_test else 32,
            )
            rec.update(val_metrics)
            is_better = (
                val_metrics["val_valid_rate"] > best_val_valid
                or (
                    val_metrics["val_valid_rate"] == best_val_valid
                    and val_metrics["val_syntax_rate"] >= best_val_syntax
                )
            )
            if is_better:
                best_val_valid = val_metrics["val_valid_rate"]
                best_val_syntax = val_metrics["val_syntax_rate"]
                rec["new_best"] = True
                export_inference_checkpoint(
                    best_local_fp16,
                    cfg=cfg,
                    ema_params=ema_params,
                    step=global_step,
                    epoch=epoch,
                    metrics=rec,
                )
                if drive_ckpt_dir is not None:
                    shutil.copy2(best_local_fp16, drive_ckpt_dir / "best_elf_mfdsl_ema_fp16.pt")

        with log_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
        if drive_ckpt_dir is not None:
            shutil.copy2(log_path, drive_ckpt_dir / "train_log.jsonl")

        print(
            f"[epoch {epoch:02d}/{epochs:02d} | step {global_step:04d} | {ep_sec:.1f}s] "
            f"loss={rec['loss']:.4f} (L2={rec['l2_loss']:.4f}, CE={rec['ce_loss']:.4f}) lr={cur_lr:.2e}"
            + (
                f" | val_syntax={rec['val_syntax_rate']*100:.1f}% val_valid={rec['val_valid_rate']*100:.1f}% val_proj={rec['val_projected_valid_rate']*100:.1f}%\n  [preview] {rec['sample_preview']}"
                if should_eval
                else ""
            ),
            flush=True,
        )

        # Save in-place resumable checkpoint to Drive (or output-dir if Drive absent)
        if not args.smoke_test and ((epoch % args.save_every == 0) or (epoch == epochs)):
            resume_payload = {
                "config": cfg.to_dict(),
                "params": {k: v.detach().cpu() for k, v in model.state_dict().items()},
                "ema_params": {k: v.detach().cpu() for k, v in ema_params.items()},
                "opt_state": optimizer.state_dict(),
                "sched_state": scheduler.state_dict(),
                "step": global_step,
                "epoch": epoch,
                "best_val_valid": best_val_valid,
                "best_val_syntax": best_val_syntax,
                "init_meta": init_meta,
            }
            resume_dst = (drive_ckpt_dir / "latest_resume.pt") if drive_ckpt_dir is not None else (out_dir / "latest_resume.pt")
            torch.save(resume_payload, resume_dst)
            print(f"[ckpt] Saved resumable state -> {resume_dst}", flush=True)

    summary = {
        "status": "completed",
        "init_from": args.init_from,
        "epochs": epochs,
        "total_steps": global_step,
        "best_val_valid_rate": best_val_valid,
        "best_val_syntax_rate": best_val_syntax,
        "best_inference_ckpt": str(best_local_fp16),
        "best_inference_ckpt_mb": round(best_local_fp16.stat().st_size / (1024 ** 2), 2) if best_local_fp16.exists() else 0.0,
        "drive_backup_dir": str(drive_ckpt_dir) if drive_ckpt_dir is not None else None,
    }
    (out_dir / "train_summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    if drive_ckpt_dir is not None:
        shutil.copy2(out_dir / "train_summary.json", drive_ckpt_dir / "train_summary.json")
    print(json.dumps(summary, indent=2, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
