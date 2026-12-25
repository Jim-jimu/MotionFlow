"""Train matched-vocabulary Autoregressive Seq2Seq baseline (`google-t5/t5-small`) on MF-DSL v2.

Provides a strictly controlled AR counterpart sharing the exact same `google-t5/t5-small`
tokenizer, encoder backbone, training split (`train.jsonl`), and sequence budget (`<= 512`)
as `ELF-B`, isolating Parallel Continuous Flow Matching vs Sequential Autoregressive Decoding.
"""

from __future__ import annotations

import argparse
import json
import os
import random

os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
import shutil
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import torch
from torch.optim import AdamW
from torch.utils.data import DataLoader, Dataset

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import validate_mfdsl  # noqa: E402


class Seq2SeqMFDSLDataset(Dataset):
    def __init__(self, jsonl_path: str | Path, limit: Optional[int] = None):
        self.rows: List[Dict[str, Any]] = []
        with Path(jsonl_path).open("r", encoding="utf-8") as fh:
            for idx, line in enumerate(fh):
                if limit is not None and idx >= limit:
                    break
                if not line.strip():
                    continue
                r = json.loads(line)
                self.rows.append(
                    {
                        "id": r.get("id", f"row_{idx:04d}"),
                        "condition": r.get("prompt") or r["condition"],
                        "target_mfdsl": r["target_mfdsl"],
                        "slots": r.get("slots", {}),
                        "required_entities": list(r.get("required_entities") or []),
                    }
                )

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, idx: int) -> Dict[str, Any]:
        return self.rows[idx]


def main() -> int:
    parser = argparse.ArgumentParser(description="Train matched T5-Small AR baseline on MF-DSL v2")
    parser.add_argument("--model-name", default="google-t5/t5-small")
    parser.add_argument("--train-jsonl", default=str(REPO_ROOT / "data" / "datasets" / "train.jsonl"))
    parser.add_argument("--val-jsonl", default=str(REPO_ROOT / "data" / "datasets" / "val.jsonl"))
    parser.add_argument("--output-dir", default=str(REPO_ROOT / "outputs" / "ar_t5_small_v4"))
    parser.add_argument("--drive-dir", default="/content/drive/MyDrive/MotionFlow")
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--max-input-length", type=int, default=304)
    parser.add_argument("--max-target-length", type=int, default=384)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--eval-every", type=int, default=4)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--smoke-test", action="store_true")
    args = parser.parse_args()

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    device = torch.device(
        "cuda"
        if torch.cuda.is_available()
        else ("mps" if hasattr(torch.backends, "mps") and torch.backends.mps.is_available() else "cpu")
    )
    use_bf16 = device.type == "cuda" and torch.cuda.get_device_capability(device)[0] >= 8

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    drive_ckpt_dir: Optional[Path] = None
    if args.drive_dir and Path("/content/drive/MyDrive").exists():
        drive_ckpt_dir = Path(args.drive_dir) / "checkpoints" / (out_dir.name or "ar_t5_small_v3")
        drive_ckpt_dir.mkdir(parents=True, exist_ok=True)

    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer, get_cosine_schedule_with_warmup

    tokenizer = AutoTokenizer.from_pretrained(args.model_name)
    model = AutoModelForSeq2SeqLM.from_pretrained(args.model_name).to(device)

    train_ds = Seq2SeqMFDSLDataset(args.train_jsonl, limit=16 if args.smoke_test else None)
    val_ds = Seq2SeqMFDSLDataset(args.val_jsonl, limit=8 if args.smoke_test else 64)

    def collate(batch: List[Dict[str, Any]]) -> Dict[str, Any]:
        enc = tokenizer(
            [b["condition"] for b in batch],
            padding=True,
            truncation=True,
            max_length=args.max_input_length,
            return_tensors="pt",
        )
        dec = tokenizer(
            [b["target_mfdsl"] for b in batch],
            padding=True,
            truncation=True,
            max_length=args.max_target_length,
            return_tensors="pt",
        )
        labels = dec["input_ids"].clone()
        labels[labels == tokenizer.pad_token_id] = -100
        return {
            "input_ids": enc["input_ids"],
            "attention_mask": enc["attention_mask"],
            "labels": labels,
            "raw": batch,
        }

    eff_bsz = min(args.batch_size, len(train_ds))
    loader = DataLoader(train_ds, batch_size=eff_bsz, shuffle=True, collate_fn=collate)
    epochs = 1 if args.smoke_test else args.epochs
    total_steps = max(1, len(loader) * epochs)

    optimizer = AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    scheduler = get_cosine_schedule_with_warmup(optimizer, num_warmup_steps=min(120, total_steps // 5), num_training_steps=total_steps)

    best_valid = -1.0
    best_model_dir = out_dir / "best_model"
    log_path = out_dir / "ar_train_log.jsonl"

    for epoch in range(1, epochs + 1):
        t0 = time.perf_counter()
        model.train()
        loss_sum, n_b = 0.0, 0
        for b_idx, batch in enumerate(loader, start=1):
            if args.smoke_test and b_idx > 2:
                break
            input_ids = batch["input_ids"].to(device)
            attn_mask = batch["attention_mask"].to(device)
            labels = batch["labels"].to(device)
            with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
                out = model(input_ids=input_ids, attention_mask=attn_mask, labels=labels)
                loss = out.loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            optimizer.zero_grad(set_to_none=True)
            loss_sum += float(loss.detach().item())
            n_b += 1

        ep_sec = time.perf_counter() - t0
        rec: Dict[str, Any] = {
            "epoch": epoch,
            "loss": round(loss_sum / max(1, n_b), 5),
            "epoch_sec": round(ep_sec, 2),
        }

        if args.smoke_test or (epoch % args.eval_every == 0) or (epoch == epochs):
            model.eval()
            syn_ok, val_ok = 0, 0
            with torch.no_grad():
                for start in range(0, len(val_ds.rows), 32):
                    chunk = val_ds.rows[start : start + 32]
                    enc = tokenizer(
                        [r["condition"] for r in chunk],
                        padding=True,
                        truncation=True,
                        max_length=args.max_input_length,
                        return_tensors="pt",
                    ).to(device)
                    with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
                        gen_ids = model.generate(
                            **enc,
                            max_new_tokens=args.max_target_length,
                            do_sample=False,
                            num_beams=1,
                        )
                    preds = tokenizer.batch_decode(gen_ids, skip_special_tokens=True)
                    for r, p in zip(chunk, preds):
                        sc, rep = validate_mfdsl(
                            p,
                            slots=r["slots"],
                            required_slots=set(r["slots"].keys()),
                            required_entities=set(r.get("required_entities") or []),
                        )
                        if sc is not None:
                            syn_ok += 1
                        if rep.valid:
                            val_ok += 1

            n_v = max(1, len(val_ds.rows))
            rec["val_syntax_rate"] = round(syn_ok / n_v, 4)
            rec["val_valid_rate"] = round(val_ok / n_v, 4)
            if rec["val_valid_rate"] >= best_valid:
                best_valid = rec["val_valid_rate"]
                model.save_pretrained(best_model_dir)
                tokenizer.save_pretrained(best_model_dir)
                if drive_ckpt_dir is not None:
                    dst = drive_ckpt_dir / "best_model"
                    if dst.exists():
                        shutil.rmtree(dst)
                    shutil.copytree(best_model_dir, dst)

        with log_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
        if drive_ckpt_dir is not None:
            shutil.copy2(log_path, drive_ckpt_dir / "ar_train_log.jsonl")

        print(
            f"[AR epoch {epoch:02d}/{epochs:02d} | {ep_sec:.1f}s] loss={rec['loss']:.4f}"
            + (
                f" | val_syntax={rec['val_syntax_rate']*100:.1f}% val_valid={rec['val_valid_rate']*100:.1f}%"
                if "val_valid_rate" in rec
                else ""
            ),
            flush=True,
        )

    return 0


if __name__ == "__main__":
    sys.exit(main())
