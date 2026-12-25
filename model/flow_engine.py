"""Continuous Flow Matching training step, ODE/SDE sampler, and 1ms verifier-guided resampling.

Implements:
1. Prefix-conditioned tokenization & mask construction (`MFDSLFlowDataset`, `collate_mfdsl_batch`)
   compatible with official `ELF-B-xsum-torch` (`pad_token="eos"`, `latent_std=0.2`).
2. Dual-branch Flow Matching + Discrete Decoder training step (`elf_train_step`).
3. Single-variable ablation sampling modes (`SamplingSpec`):
   - `base`:          Single-pass parallel ODE rollout (no guidance, no post-repair).
   - `post_repair`:   Single-pass ODE + deterministic `<1ms` constraint projection.
   - `flow_resample`: Single-pass ODE + mid-trajectory parallel flow branching (`t_b`, `M` branches)
                      triggered by the 1ms spatiotemporal validator (no post-repair).
   - `full`:          MotionFlow Full (`flow_resample` + `post_repair`).
4. Multi-shot 30s Storyboard parallel batch sampling (`guided_sample_storyboard`) with
   localized single-shot repair (`Batch = K` shots denoised simultaneously).
"""

from __future__ import annotations

import copy
import json
import math
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import Dataset

from dsl import (
    ShotSpec,
    StoryboardSpec,
    format_mfdsl,
    parse_mfdsl,
    validate_mfdsl,
    validate_scene,
    validate_storyboard,
)
from .elf_arch import ELF, ELFConfig, FrozenT5Encoder
from .projection import project_mfdsl_constraints, rank_validation_candidate


@dataclass
class SamplingSpec:
    """Sampling & guidance hyperparameters (supports clean single-variable & equal-budget ablation)."""

    mode: str = "full"  # "base" | "post_repair" | "parallel_raw" | "parallel_proj" | "flow_resample" | "full"
    num_steps: int = 32
    cfg_scale: float = 1.0
    self_cond_cfg_scale: float = 1.0
    time_schedule: str = "logit_normal"  # "logit_normal" | "uniform"
    sampling_method: str = "ode"  # "ode" | "sde"
    sde_gamma: float = 0.0
    parallel_particles: int = 1
    branch_t: float = 0.55
    branch_candidates: int = 4
    branch_sde_gamma: float = 1.1
    edit_warmstart_t: float = 0.0


# ============================================================================
# Dataset & Prefix Conditioning Masks
# ============================================================================

def get_pad_token_id(tokenizer, pad_token: str = "eos") -> int:
    tok_id = tokenizer.eos_token_id if pad_token == "eos" else tokenizer.pad_token_id
    if tok_id is None:
        raise ValueError("Tokenizer missing pad_token_id / eos_token_id")
    return int(tok_id)


def build_self_attn_cond_masks(
    is_cond: np.ndarray,
    is_valid: np.ndarray,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Condition sees condition; target sees condition + valid target."""
    encoder_attn = (
        (is_cond[:, :, None] & is_cond[:, None, :])
        | (~is_cond[:, :, None] & is_valid[:, None, :])
    ).astype(np.float32)
    attn = is_valid.astype(np.float32)
    cond_mask = is_cond.astype(np.float32)
    return encoder_attn, attn, cond_mask


class MFDSLFlowDataset(Dataset):
    """Pre-tokenized `(condition -> target_mfdsl)` dataset for `ELF` training & eval."""

    def __init__(
        self,
        jsonl_path: str | Path,
        tokenizer,
        max_input_length: int = 304,
        limit: Optional[int] = None,
    ):
        self.rows: List[Dict[str, Any]] = []
        path = Path(jsonl_path)
        eos_id = int(tokenizer.eos_token_id or 1)
        with path.open("r", encoding="utf-8") as fh:
            for idx, line in enumerate(fh):
                if limit is not None and idx >= limit:
                    break
                line = line.strip()
                if not line:
                    continue
                raw = json.loads(line)
                cond_str = raw.get("prompt") or raw["condition"]
                tgt_str = raw.get("target_mfdsl") or raw.get("oracle_target_mfdsl") or raw.get("reference_valid_mfdsl") or ""
                cond_ids = tokenizer(cond_str, add_special_tokens=False)["input_ids"][:max_input_length]
                tgt_ids = tokenizer(tgt_str, add_special_tokens=False)["input_ids"] + [eos_id]
                self.rows.append(
                    {
                        "index": idx,
                        "id": raw.get("id") or raw.get("task_id") or f"row_{idx:04d}",
                        "condition": cond_str,
                        "target_mfdsl": tgt_str,
                        "source_mfdsl": raw.get("source_mfdsl") or "",
                        "slots": raw.get("slots") or raw.get("target_slots") or {},
                        "required_entities": list(raw.get("required_entities") or []),
                        "frames": int(raw.get("frames") or raw.get("target_frames") or 180),
                        "style": raw.get("style") or raw.get("mapped_style") or "bauhaus",
                        "condition_input_ids": np.asarray(cond_ids, dtype=np.int64),
                        "target_input_ids": np.asarray(tgt_ids, dtype=np.int64),
                    }
                )

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, idx: int) -> Dict[str, Any]:
        return self.rows[idx]


def collate_mfdsl_batch(
    batch_list: Sequence[Dict[str, Any]],
    max_seq_length: int = 672,
    pad_token_id: int = 1,
    include_target: bool = True,
) -> Dict[str, Any]:
    bsz = len(batch_list)
    padded = np.full((bsz, max_seq_length), pad_token_id, dtype=np.int64)
    cond_lens = np.zeros((bsz,), dtype=np.int64)
    total_lens = np.zeros((bsz,), dtype=np.int64)

    for i, item in enumerate(batch_list):
        c_ids = np.asarray(item["condition_input_ids"], dtype=np.int64)
        c_len = min(len(c_ids), max_seq_length - 4)
        cond_lens[i] = c_len
        if include_target and len(item.get("target_input_ids", [])) > 0:
            t_ids = np.asarray(item["target_input_ids"], dtype=np.int64)
            seq = np.concatenate([c_ids[:c_len], t_ids])[:max_seq_length]
        else:
            seq = c_ids[:c_len]
        padded[i, : len(seq)] = seq
        total_lens[i] = len(seq)

    pos = np.arange(max_seq_length)[None, :]
    is_cond = pos < cond_lens[:, None]
    is_valid = pos < (total_lens[:, None] if include_target else cond_lens[:, None])
    encoder_attn, attn, cond_mask = build_self_attn_cond_masks(is_cond, is_valid)

    return {
        "input_ids": torch.from_numpy(padded),
        "encoder_attention_mask": torch.from_numpy(encoder_attn),
        "attention_mask": torch.from_numpy(attn),
        "cond_seq_mask": torch.from_numpy(cond_mask),
        "cond_lens": torch.from_numpy(cond_lens),
        "ids": [item["id"] for item in batch_list],
        "conditions": [item["condition"] for item in batch_list],
        "targets": [item.get("target_mfdsl", "") for item in batch_list],
        "slots": [item.get("slots", {}) for item in batch_list],
        "required_entities": [item.get("required_entities", []) for item in batch_list],
        "frames": [int(item.get("frames", 180)) for item in batch_list],
        "styles": [item.get("style", "") for item in batch_list],
    }


def prepare_inference_conditions(
    conditions: Sequence[str],
    tokenizer,
    cfg: ELFConfig,
    slots_list: Optional[Sequence[Dict[str, str]]] = None,
    frames_list: Optional[Sequence[int]] = None,
) -> Dict[str, Any]:
    pad_id = get_pad_token_id(tokenizer, cfg.pad_token)
    items = []
    for i, cond in enumerate(conditions):
        c_ids = tokenizer(cond, add_special_tokens=False)["input_ids"][: cfg.max_input_length]
        items.append(
            {
                "id": f"inf_{i:04d}",
                "condition": cond,
                "target_mfdsl": "",
                "slots": slots_list[i] if slots_list is not None else {},
                "frames": int(frames_list[i]) if frames_list is not None else 180,
                "condition_input_ids": np.asarray(c_ids, dtype=np.int64),
                "target_input_ids": np.asarray([], dtype=np.int64),
            }
        )
    return collate_mfdsl_batch(
        items,
        max_seq_length=cfg.max_length,
        pad_token_id=pad_id,
        include_target=False,
    )


# ============================================================================
# Latent Encoding & Continuous Flow Primitives
# ============================================================================

def _cuda_amp_ctx(enabled: bool, device: torch.device, allow_fp16: bool = True):
    if not enabled or device.type != "cuda":
        return torch.amp.autocast("cuda", enabled=False)
    major = torch.cuda.get_device_capability(device)[0]
    if major >= 8:
        return torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=True)
    if allow_fp16:
        return torch.amp.autocast("cuda", dtype=torch.float16, enabled=True)
    return torch.amp.autocast("cuda", enabled=False)


_GRAD_SCALER: Optional[torch.amp.GradScaler] = None


def _get_grad_scaler(device: torch.device, enabled: bool) -> torch.amp.GradScaler:
    global _GRAD_SCALER
    use_fp16_scaler = enabled and device.type == "cuda" and torch.cuda.get_device_capability(device)[0] < 8
    if _GRAD_SCALER is None:
        _GRAD_SCALER = torch.amp.GradScaler("cuda", enabled=use_fp16_scaler)
    return _GRAD_SCALER


@torch.no_grad()
def encode_text(
    input_ids: torch.Tensor,
    attention_mask: torch.Tensor,
    encoder: FrozenT5Encoder,
    cfg: ELFConfig,
) -> torch.Tensor:
    # T5 v1.0 activations overflow fp16 (>65504); use bf16 on Ampere+ and fp32 on Turing T4
    with _cuda_amp_ctx(cfg.use_bf16, input_ids.device, allow_fp16=False):
        latents = encoder(input_ids=input_ids, attention_mask=attention_mask)
    return ((latents.float() - cfg.latent_mean) / cfg.latent_std).to(torch.float32)


def sample_timesteps(
    batch_size: int,
    p_mean: float,
    p_std: float,
    time_schedule: str,
    device: torch.device,
    dtype: torch.dtype = torch.float32,
) -> torch.Tensor:
    if time_schedule == "logit_normal":
        z = torch.randn((batch_size,), dtype=dtype, device=device) * p_std + p_mean
        return torch.sigmoid(z)
    if time_schedule == "uniform":
        return torch.rand((batch_size,), dtype=dtype, device=device)
    raise ValueError(f"Unknown time_schedule={time_schedule}")


def get_sampling_steps(
    n_steps: int,
    time_schedule: str,
    p_mean: float,
    p_std: float,
    device: torch.device,
    dtype: torch.dtype = torch.float32,
    t_start: float = 0.0,
) -> torch.Tensor:
    """Deterministic quantile grid (for reproducible eval) or uniform grid from `t_start -> 1.0`."""
    if t_start > 0.0 or time_schedule == "uniform":
        return torch.linspace(float(t_start), 1.0, n_steps + 1, dtype=dtype, device=device)
    # Deterministic logit-normal quantiles avoid stochastic step-grid variance during benchmark eval
    q = torch.linspace(0.0, 1.0, n_steps + 1, dtype=torch.float32, device=device)
    mid_q = q[1:-1]
    normal_icdf = math.sqrt_2 * torch.erfinv(2.0 * mid_q - 1.0) if hasattr(math, "sqrt_2") else (2.0 ** 0.5) * torch.erfinv(2.0 * mid_q - 1.0)
    mid_t = torch.sigmoid(normal_icdf * p_std + p_mean).to(dtype)
    return torch.cat([torch.zeros((1,), dtype=dtype, device=device), mid_t, torch.ones((1,), dtype=dtype, device=device)], dim=0)


def sample_cfg_scale(
    batch_size: int,
    cfg_min: float,
    cfg_max: float,
    device: torch.device,
    dtype: torch.dtype = torch.float32,
) -> torch.Tensor:
    u = torch.rand((batch_size,), dtype=dtype, device=device)
    a = 1.0 + cfg_min
    b = 1.0 + cfg_max
    return a * torch.exp(u * float(np.log(b / a))) - 1.0


def restore_cond(z_updated: torch.Tensor, cond_seq: torch.Tensor, cond_seq_mask: torch.Tensor) -> torch.Tensor:
    mask = cond_seq_mask
    while mask.dim() < max(z_updated.dim(), cond_seq.dim()):
        mask = mask.unsqueeze(-1)
    return torch.where(mask > 0, cond_seq, z_updated)


def restore_vx(
    v: torch.Tensor,
    x: torch.Tensor,
    cond_seq: Optional[torch.Tensor],
    cond_seq_mask: torch.Tensor,
) -> Tuple[torch.Tensor, torch.Tensor]:
    if cond_seq is not None:
        x = restore_cond(x, cond_seq, cond_seq_mask)
        v = restore_cond(v, torch.zeros_like(cond_seq), cond_seq_mask)
    return v, x


def add_noise(
    x0: torch.Tensor,
    noise: torch.Tensor,
    t: torch.Tensor,
    cfg: ELFConfig,
    cond_seq_mask: Optional[torch.Tensor] = None,
) -> torch.Tensor:
    t_exp = t.reshape(-1, 1, 1)
    z = t_exp * x0 + (1.0 - t_exp) * noise * cfg.denoiser_noise_scale
    if cond_seq_mask is not None:
        z = restore_cond(z, x0, cond_seq_mask)
    return z


def net_out_to_v_x(
    net_out: Any,
    z: torch.Tensor,
    t: torch.Tensor,
    t_eps: float = 0.05,
) -> Tuple[torch.Tensor, torch.Tensor]:
    x = net_out[0] if isinstance(net_out, tuple) else net_out
    denom = torch.clamp(1.0 - t.reshape(-1, 1, 1), min=t_eps)
    v = (x - z) / denom
    return v, x


# ============================================================================
# Dual-Branch Flow Matching + Decoder Training Step
# ============================================================================

def update_ema(ema_params: Dict[str, torch.Tensor], model: nn.Module, decay: float) -> None:
    with torch.no_grad():
        for name, param in model.named_parameters():
            if name in ema_params:
                ema_params[name].lerp_(param.detach(), 1.0 - decay)


def elf_train_step(
    model: ELF,
    encoder: FrozenT5Encoder,
    optimizer: torch.optim.Optimizer,
    lr_scheduler: Optional[Any],
    ema_params: Dict[str, torch.Tensor],
    batch: Dict[str, Any],
    cfg: ELFConfig,
    step_idx: int,
    grad_accum_steps: int = 1,
) -> Dict[str, float]:
    """Executes one official ELF mixed (denoiser L2 velocity + decoder CE) forward/backward step."""
    device = next(model.parameters()).device
    dtype = next(model.parameters()).dtype
    use_bf16 = cfg.use_bf16 and device.type == "cuda"

    input_ids = batch["input_ids"].to(device, non_blocking=True).long()
    enc_attn = batch["encoder_attention_mask"].to(device, dtype=torch.float32, non_blocking=True)
    cond_seq_mask = batch["cond_seq_mask"].to(device, dtype=torch.float32, non_blocking=True)
    attn_mask = batch["attention_mask"].to(device, dtype=torch.float32, non_blocking=True)
    bsz, seq_len = input_ids.shape

    label_drop = (
        torch.rand((bsz,), device=device) < cfg.label_drop_prob
        if cfg.label_drop_prob > 0
        else torch.zeros((bsz,), dtype=torch.bool, device=device)
    )
    if cfg.label_drop_prob > 0:
        drop_f = label_drop.to(torch.float32).view(-1, 1, 1)
        block_mask = (1.0 - cond_seq_mask).unsqueeze(-1) * cond_seq_mask.unsqueeze(1)
        enc_attn = enc_attn * (1.0 - drop_f * block_mask)

    x0 = encode_text(input_ids, enc_attn, encoder, cfg).to(dtype)
    t = sample_timesteps(
        bsz,
        p_mean=cfg.denoiser_p_mean,
        p_std=cfg.denoiser_p_std,
        time_schedule=cfg.time_schedule,
        device=device,
        dtype=dtype,
    )
    noise = torch.randn_like(x0)

    loss_mask = attn_mask if cfg.pad_token == "pad" else torch.ones_like(attn_mask)
    loss_mask = loss_mask * (1.0 - cond_seq_mask)
    cond_mask_3d = cond_seq_mask.unsqueeze(-1)

    denoiser_z = add_noise(x0, noise, t, cfg, cond_seq_mask=cond_mask_3d)
    if cfg.label_drop_prob > 0:
        drop_3d = label_drop.view(-1, 1, 1) & (cond_mask_3d > 0)
        denoiser_z = torch.where(drop_3d, torch.zeros_like(denoiser_z), denoiser_z)
        x0 = torch.where(drop_3d, torch.zeros_like(x0), x0)

    decoder_active = torch.bernoulli(
        torch.full((bsz,), cfg.decoder_prob, dtype=torch.float32, device=device)
    ).to(dtype)
    dec_mask_3d = decoder_active.view(-1, 1, 1)
    dec_mask_2d = decoder_active.view(-1, 1)

    dec_z_vals = torch.randn((bsz * seq_len,), dtype=dtype, device=device) * cfg.decoder_p_std + cfg.decoder_p_mean
    dec_lambda = torch.sigmoid(dec_z_vals).view(bsz, seq_len, 1)
    dec_noise = torch.randn_like(x0) * cfg.decoder_noise_scale
    decoder_z = dec_lambda * x0 + (1.0 - dec_lambda) * dec_noise

    v_target = (x0 - denoiser_z) / torch.clamp(1.0 - t.view(-1, 1, 1), min=cfg.t_eps)

    use_sc_mask = (
        (torch.rand((bsz,), device=device) < cfg.self_cond_prob).view(-1, 1, 1).to(dtype)
        if cfg.self_cond_prob > 0
        else torch.zeros((bsz, 1, 1), dtype=dtype, device=device)
    )
    sc_cfg_scale = (
        sample_cfg_scale(bsz, cfg.self_cond_cfg_min, cfg.self_cond_cfg_max, device=device, dtype=dtype)
        if cfg.num_self_cond_cfg_tokens > 0
        else None
    )

    # Shared unconditional self-cond pass (no grad)
    z_uncond = restore_cond(torch.zeros_like(denoiser_z), x0, cond_mask_3d)
    z_in_uncond = torch.cat([denoiser_z, z_uncond], dim=-1)
    with torch.no_grad(), _cuda_amp_ctx(use_bf16, device):
        shared_uncond_out = model(
            z_in_uncond,
            t,
            deterministic=True,
            self_cond_cfg_scale=sc_cfg_scale,
        )

    v_uncond, x_pred_init = net_out_to_v_x(shared_uncond_out, denoiser_z, t, cfg.t_eps)
    x_pred_init = restore_cond(x_pred_init, x0, cond_mask_3d)

    if cfg.num_self_cond_cfg_tokens > 0 and cfg.self_cond_prob > 0 and sc_cfg_scale is not None:
        z_in_cond = torch.cat([denoiser_z, x_pred_init], dim=-1)
        with torch.no_grad(), _cuda_amp_ctx(use_bf16, device):
            net_out_cond = model(
                z_in_cond,
                t,
                deterministic=True,
                self_cond_cfg_scale=sc_cfg_scale,
            )
        v_cond, _ = net_out_to_v_x(net_out_cond, denoiser_z, t, cfg.t_eps)
        sc_w = sc_cfg_scale.view(bsz, 1, 1)
        sc_guid = (1.0 - 1.0 / sc_w) * (v_cond - v_uncond)
        sc_guid = torch.where(use_sc_mask > 0, sc_guid, torch.zeros_like(sc_guid))
        v_final_target = (v_target + sc_guid).detach()
    else:
        v_final_target = v_target.detach()

    model.train()
    t_mixed = decoder_active * torch.ones_like(t) + (1.0 - decoder_active) * t
    z_mixed = dec_mask_3d * decoder_z + (1.0 - dec_mask_3d) * denoiser_z

    if cfg.self_cond_prob > 0:
        x_pred_cond = restore_cond(x_pred_init * use_sc_mask, x0, cond_mask_3d)
        sc_half = x_pred_cond * (1.0 - dec_mask_3d)
        model_input = torch.cat([z_mixed, sc_half], dim=-1)
    else:
        model_input = z_mixed

    with _cuda_amp_ctx(use_bf16, device):
        net_out, decoder_logits = model(
            model_input,
            t_mixed,
            deterministic=False,
            self_cond_cfg_scale=sc_cfg_scale,
            decoder_step_active=decoder_active,
        )

    assert decoder_logits is not None
    log_probs = F.log_softmax(decoder_logits.float(), dim=-1)
    ce_per_tok = -log_probs.gather(-1, input_ids.unsqueeze(-1)).squeeze(-1)

    v_pred, _ = net_out_to_v_x(net_out, denoiser_z, t, cfg.t_eps)
    l2_per_tok = ((v_pred.float() - v_final_target.float()) ** 2).mean(dim=-1)

    loss_mask_f = loss_mask.float()
    anchor_w = getattr(cfg, "anchor_ce_weight", 0.0)
    anchor_min_t = getattr(cfg, "anchor_min_t", 0.30)
    if anchor_w > 0.0:
        t_f = t.float().view(-1, 1)
        anchor_gate = (t_f >= anchor_min_t).to(torch.float32) * (t_f ** 2) * float(anchor_w)
    else:
        anchor_gate = torch.zeros_like(dec_mask_2d.float())

    ce_mask = loss_mask_f * (dec_mask_2d.float() + (1.0 - dec_mask_2d.float()) * anchor_gate)
    l2_mask = loss_mask_f * (1.0 - dec_mask_2d.float())

    loss = ((ce_per_tok * ce_mask).sum() + (l2_per_tok * l2_mask).sum()) / torch.clamp(
        loss_mask_f.sum(), min=1.0
    )
    scaler = _get_grad_scaler(device, use_bf16)
    scaler.scale(loss / max(1, grad_accum_steps)).backward()

    if (step_idx % max(1, grad_accum_steps)) == 0:
        scaler.unscale_(optimizer)
        torch.nn.utils.clip_grad_norm_(
            [p for p in model.parameters() if p.requires_grad], max_norm=1.0
        )
        scaler.step(optimizer)
        scaler.update()
        if lr_scheduler is not None:
            lr_scheduler.step()
        eff_decay = min(cfg.ema_decay, (1.0 + step_idx) / (10.0 + step_idx))
        update_ema(ema_params, model, eff_decay)
        optimizer.zero_grad(set_to_none=True)

    ce_val = float(((ce_per_tok * ce_mask).sum() / torch.clamp(ce_mask.sum(), min=1.0)).detach().item())
    l2_val = float(((l2_per_tok * l2_mask).sum() / torch.clamp(l2_mask.sum(), min=1.0)).detach().item())
    return {
        "loss": float(loss.detach().item()),
        "l2_loss": l2_val,
        "ce_loss": ce_val,
    }


# ============================================================================
# Continuous ODE/SDE Rollout & Terminal Decoding
# ============================================================================

def _forward_sample_self_cond(
    model: ELF,
    z: torch.Tensor,
    t_batch: torch.Tensor,
    x_pred_prev: Optional[torch.Tensor],
    cfg: ELFConfig,
    self_cond_cfg_scale: float,
    cond_seq: torch.Tensor,
    cond_seq_mask: torch.Tensor,
) -> Tuple[torch.Tensor, torch.Tensor]:
    if cfg.num_self_cond_cfg_tokens > 0:
        if x_pred_prev is None:
            x_pred_prev = restore_cond(torch.zeros_like(z), cond_seq, cond_seq_mask)
        z_in = torch.cat([z, x_pred_prev], dim=-1)
        sc_batch = torch.full((z.shape[0],), float(self_cond_cfg_scale), dtype=z.dtype, device=z.device)
        net_out = model(z_in, t_batch, deterministic=True, self_cond_cfg_scale=sc_batch)
        v_c, x_c = net_out_to_v_x(net_out, z, t_batch, cfg.t_eps)
        return restore_vx(v_c, x_c, cond_seq, cond_seq_mask)

    net_out = model(z, t_batch, deterministic=True)
    v, x = net_out_to_v_x(net_out, z, t_batch, cfg.t_eps)
    return restore_vx(v, x, cond_seq, cond_seq_mask)


def _forward_sample_cfg(
    model: ELF,
    z: torch.Tensor,
    t_batch: torch.Tensor,
    x_pred_prev: Optional[torch.Tensor],
    cfg: ELFConfig,
    cfg_scale: float,
    self_cond_cfg_scale: float,
    cond_seq: torch.Tensor,
    cond_seq_mask: torch.Tensor,
) -> Tuple[torch.Tensor, torch.Tensor]:
    v_cond, x_cond = _forward_sample_self_cond(
        model, z, t_batch, x_pred_prev, cfg, self_cond_cfg_scale, cond_seq, cond_seq_mask
    )
    if abs(cfg_scale - 1.0) < 1e-6:
        return v_cond, x_cond

    # Batch-efficient unconditional CFG branch
    zeros_cond = torch.zeros_like(cond_seq)
    z_uncond = restore_cond(z, zeros_cond, cond_seq_mask)
    x_prev_uncond = None if x_pred_prev is None else restore_cond(x_pred_prev, zeros_cond, cond_seq_mask)
    v_uncond, x_uncond = _forward_sample_self_cond(
        model, z_uncond, t_batch, x_prev_uncond, cfg, self_cond_cfg_scale, zeros_cond, cond_seq_mask
    )
    v_out = v_uncond + cfg_scale * (v_cond - v_uncond)
    x_out = x_uncond + cfg_scale * (x_cond - x_uncond)
    return restore_vx(v_out, x_out, cond_seq, cond_seq_mask)


def _shift_left_and_mask_eos(
    predicted_ids: torch.Tensor,
    cond_lens: torch.Tensor,
    eos_token_id: int,
    pad_token_id: int,
    max_gen_len: int,
) -> torch.Tensor:
    bsz, seq_len = predicted_ids.shape
    base_idx = torch.arange(seq_len, device=predicted_ids.device)[None, :]
    gather_idx = cond_lens[:, None].to(predicted_ids.device) + base_idx
    valid = gather_idx < seq_len
    shifted = torch.gather(predicted_ids, 1, gather_idx.clamp(0, seq_len - 1))
    shifted = torch.where(valid, shifted, torch.full_like(shifted, pad_token_id))[:, :max_gen_len]
    eos_mask = shifted == eos_token_id
    keep_mask = eos_mask.to(torch.int32).cumsum(dim=1) == 0
    return torch.where(keep_mask, shifted, torch.full_like(shifted, pad_token_id))


@torch.no_grad()
def _rollout_and_decode(
    model: ELF,
    z_init: torch.Tensor,
    t_steps: torch.Tensor,
    cond_seq: torch.Tensor,
    cond_seq_mask: torch.Tensor,
    cond_lens: torch.Tensor,
    tokenizer,
    cfg: ELFConfig,
    spec: SamplingSpec,
    use_sde: bool = False,
    sde_gamma: float = 0.0,
) -> Tuple[List[str], torch.Tensor]:
    """Integrates continuous velocity ODE/SDE along `t_steps` and decodes discrete tokens at `t=1`."""
    model.eval()
    z = restore_cond(z_init, cond_seq, cond_seq_mask)
    x_pred = restore_cond(torch.zeros_like(z), cond_seq, cond_seq_mask)
    use_bf16 = cfg.use_bf16 and z.is_cuda

    n = t_steps.shape[0]
    with _cuda_amp_ctx(use_bf16, z.device):
        for i in range(n - 1):
            t_cur = float(t_steps[i].item())
            t_nxt = float(t_steps[i + 1].item())
            is_last = i == (n - 2)
            if use_sde and not is_last and sde_gamma > 0.0:
                h = t_nxt - t_cur
                alpha = max(0.0, min(1.0, 1.0 - sde_gamma * h))
                t_back = alpha * t_cur
                eps = torch.randn_like(z) * cfg.denoiser_noise_scale
                z_step = restore_cond(alpha * z + (1.0 - alpha) * eps, cond_seq, cond_seq_mask)
                t_batch = torch.full((z.shape[0],), t_back, dtype=z.dtype, device=z.device)
                v_p, x_pred = _forward_sample_cfg(
                    model, z_step, t_batch, x_pred, cfg,
                    spec.cfg_scale, spec.self_cond_cfg_scale, cond_seq, cond_seq_mask,
                )
                z = z_step + (t_nxt - t_back) * v_p
            else:
                t_batch = torch.full((z.shape[0],), t_cur, dtype=z.dtype, device=z.device)
                v_p, x_pred = _forward_sample_cfg(
                    model, z, t_batch, x_pred, cfg,
                    spec.cfg_scale, spec.self_cond_cfg_scale, cond_seq, cond_seq_mask,
                )
                z = z + (t_nxt - t_cur) * v_p

        # Terminal t=1 discrete token decoding via shared-weight network
        t_final = torch.ones((z.shape[0],), dtype=z.dtype, device=z.device)
        sc_batch = (
            torch.full((z.shape[0],), float(spec.self_cond_cfg_scale), dtype=z.dtype, device=z.device)
            if cfg.num_self_cond_cfg_tokens > 0
            else None
        )
        z_dec_in = torch.cat([z, torch.zeros_like(z)], dim=-1) if cfg.self_cond_prob > 0 else z
        _, decoder_logits = model(
            z_dec_in,
            t_final,
            deterministic=True,
            self_cond_cfg_scale=sc_batch,
            decoder_step_active=True,
        )
        assert decoder_logits is not None
        raw_ids = decoder_logits.argmax(dim=-1)

    pad_id = get_pad_token_id(tokenizer, cfg.pad_token)
    eos_id = int(tokenizer.eos_token_id or 1)
    max_gen = cfg.max_length - 8
    trimmed_ids = _shift_left_and_mask_eos(raw_ids, cond_lens, eos_id, pad_id, max_gen)
    texts = [
        tokenizer.decode(trimmed_ids[i].detach().cpu().tolist(), skip_special_tokens=True).strip()
        for i in range(z.shape[0])
    ]
    return texts, x_pred


@torch.no_grad()
def sample_mfdsl_batch(
    model: ELF,
    encoder: FrozenT5Encoder,
    tokenizer,
    conditions: Sequence[str],
    cfg: ELFConfig,
    spec: Optional[SamplingSpec] = None,
    seed: int = 42,
) -> List[str]:
    """Single-pass batch-parallel continuous flow ODE/SDE generation."""
    spec = spec or SamplingSpec(mode="base")
    device = next(model.parameters()).device
    dtype = next(model.parameters()).dtype
    batch = prepare_inference_conditions(conditions, tokenizer, cfg)

    input_ids = batch["input_ids"].to(device).long()
    enc_attn = batch["encoder_attention_mask"].to(device).float()
    cond_mask = batch["cond_seq_mask"].to(device).to(dtype)
    cond_lens = batch["cond_lens"].to(device)

    cond_seq = encode_text(input_ids, enc_attn, encoder, cfg).to(dtype)
    gen = torch.Generator(device="cpu").manual_seed(seed)
    z0 = (
        torch.randn((len(conditions), cfg.max_length, model.text_encoder_dim), generator=gen, dtype=torch.float32)
        * cfg.denoiser_noise_scale
    ).to(device=device, dtype=dtype)

    t_steps = get_sampling_steps(
        spec.num_steps,
        spec.time_schedule,
        cfg.denoiser_p_mean,
        cfg.denoiser_p_std,
        device=device,
        dtype=dtype,
    )
    texts, _ = _rollout_and_decode(
        model=model,
        z_init=z0,
        t_steps=t_steps,
        cond_seq=cond_seq,
        cond_seq_mask=cond_mask,
        cond_lens=cond_lens,
        tokenizer=tokenizer,
        cfg=cfg,
        spec=spec,
        use_sde=(spec.sampling_method == "sde"),
        sde_gamma=spec.sde_gamma,
    )
    return texts


# ============================================================================
# Deterministic <1ms Post-Decode Constraint Projection & Mid-Trajectory Resampling
# ============================================================================

@torch.no_grad()
def guided_sample_batch(
    model: ELF,
    encoder: FrozenT5Encoder,
    tokenizer,
    conditions: Sequence[str],
    slots_list: Optional[Sequence[Dict[str, str]]] = None,
    cfg: Optional[ELFConfig] = None,
    spec: Optional[SamplingSpec] = None,
    target_frames_list: Optional[Sequence[int]] = None,
    required_entities_list: Optional[Sequence[Sequence[str]]] = None,
    source_mfdsls_list: Optional[Sequence[str]] = None,
    seed: int = 42,
) -> List[Dict[str, Any]]:
    """Evaluates controlled sampling modes (`base`, `post_repair`, `parallel_raw`, `parallel_proj`, `flow_resample`, `full`)."""
    cfg = cfg or ELFConfig()
    spec = spec or SamplingSpec(mode="full")
    device = next(model.parameters()).device
    dtype = next(model.parameters()).dtype
    bsz = len(conditions)
    use_proj = spec.mode in ("post_repair", "parallel_proj", "full")
    k_particles = max(1, int(spec.parallel_particles)) if spec.mode in ("parallel_raw", "parallel_proj") else 1

    t0 = time.perf_counter()
    batch = prepare_inference_conditions(conditions, tokenizer, cfg, slots_list, target_frames_list)
    input_ids = batch["input_ids"].to(device).long()
    enc_attn = batch["encoder_attention_mask"].to(device).float()
    cond_mask = batch["cond_seq_mask"].to(device).to(dtype)
    cond_lens = batch["cond_lens"].to(device)
    cond_seq = encode_text(input_ids, enc_attn, encoder, cfg).to(dtype)

    # Optional Latent Flow Editing warm-start (`z_t0 = t_w * x_src + (1 - t_w) * eps`) for source-scene editing
    t_w = float(spec.edit_warmstart_t) if (spec.edit_warmstart_t > 0.0 and source_mfdsls_list is not None) else 0.0
    src_latents: Optional[torch.Tensor] = None
    if t_w > 0.0 and source_mfdsls_list is not None and any(bool(s) for s in source_mfdsls_list):
        pad_id = get_pad_token_id(tokenizer, cfg.pad_token)
        eos_id = int(tokenizer.eos_token_id or 1)
        src_items = []
        for idx_s, (cond_s, src_s) in enumerate(zip(conditions, source_mfdsls_list)):
            c_ids = tokenizer(cond_s, add_special_tokens=False)["input_ids"][: cfg.max_input_length]
            t_ids = (tokenizer(src_s, add_special_tokens=False)["input_ids"] + [eos_id]) if src_s else [eos_id]
            src_items.append(
                {
                    "id": f"src_{idx_s:04d}",
                    "condition": cond_s,
                    "target_mfdsl": src_s,
                    "condition_input_ids": np.asarray(c_ids, dtype=np.int64),
                    "target_input_ids": np.asarray(t_ids, dtype=np.int64),
                }
            )
        src_batch = collate_mfdsl_batch(src_items, max_seq_length=cfg.max_length, pad_token_id=pad_id, include_target=True)
        src_latents = encode_text(
            src_batch["input_ids"].to(device).long(),
            src_batch["encoder_attention_mask"].to(device).float(),
            encoder,
            cfg,
        ).to(dtype)

    if k_particles > 1:
        exp_cond = cond_seq.repeat_interleave(k_particles, dim=0)
        exp_mask = cond_mask.repeat_interleave(k_particles, dim=0)
        exp_lens = cond_lens.repeat_interleave(k_particles, dim=0)
        exp_src = src_latents.repeat_interleave(k_particles, dim=0) if src_latents is not None else None
    else:
        exp_cond, exp_mask, exp_lens, exp_src = cond_seq, cond_mask, cond_lens, src_latents

    gen = torch.Generator(device="cpu").manual_seed(seed)
    eps0 = (
        torch.randn((bsz * k_particles, cfg.max_length, model.text_encoder_dim), generator=gen, dtype=torch.float32)
        * cfg.denoiser_noise_scale
    ).to(device=device, dtype=dtype)

    if exp_src is not None and t_w > 0.0:
        z0 = restore_cond(t_w * exp_src + (1.0 - t_w) * eps0, exp_cond, exp_mask)
        t_steps = get_sampling_steps(
            max(8, round(spec.num_steps * (1.0 - t_w))),
            spec.time_schedule,
            cfg.denoiser_p_mean,
            cfg.denoiser_p_std,
            device=device,
            dtype=dtype,
            t_start=t_w,
        )
    else:
        z0 = eps0
        t_steps = get_sampling_steps(
            spec.num_steps,
            spec.time_schedule,
            cfg.denoiser_p_mean,
            cfg.denoiser_p_std,
            device=device,
            dtype=dtype,
        )

    first_texts: List[str] = []
    x_hat_chunks: List[torch.Tensor] = []
    max_fwd_bsz = 32
    for chunk_s in range(0, z0.shape[0], max_fwd_bsz):
        chunk_e = min(z0.shape[0], chunk_s + max_fwd_bsz)
        c_texts, c_xhat = _rollout_and_decode(
            model=model,
            z_init=z0[chunk_s:chunk_e],
            t_steps=t_steps,
            cond_seq=exp_cond[chunk_s:chunk_e],
            cond_seq_mask=exp_mask[chunk_s:chunk_e],
            cond_lens=exp_lens[chunk_s:chunk_e],
            tokenizer=tokenizer,
            cfg=cfg,
            spec=spec,
            use_sde=(spec.sampling_method == "sde"),
            sde_gamma=spec.sde_gamma,
        )
        first_texts.extend(c_texts)
        x_hat_chunks.append(c_xhat)
    x_hat_0 = torch.cat(x_hat_chunks, dim=0)
    pass1_sec = time.perf_counter() - t0

    def _eval_candidate_text(
        raw_text: str,
        slots: Dict[str, str],
        req_slots: Set[str],
        req_ents: Optional[Set[str]],
        tgt_f: Optional[int],
        prompt_str: str,
        apply_projection: bool,
    ) -> Tuple[str, bool, Any, Tuple[int, int, int, int]]:
        cand_dsl = raw_text
        if apply_projection:
            cand_dsl = project_mfdsl_constraints(
                cand_dsl, slots, req_slots, tgt_f, required_entities=req_ents, prompt_text=prompt_str
            )
        sc_p, rep = validate_mfdsl(cand_dsl, slots=slots, required_slots=req_slots, required_entities=req_ents)
        if tgt_f is not None and sc_p is not None and sc_p.frames != tgt_f:
            if apply_projection:
                sc_p.frames = tgt_f
                cand_dsl = project_mfdsl_constraints(
                    format_mfdsl(sc_p),
                    slots,
                    req_slots,
                    tgt_f,
                    required_entities=req_ents,
                    prompt_text=prompt_str,
                )
                sc_p, rep = validate_mfdsl(
                    cand_dsl, slots=slots, required_slots=req_slots, required_entities=req_ents
                )
            if sc_p is None or sc_p.frames != tgt_f:
                rep.valid = False
        rk = rank_validation_candidate(sc_p, rep)
        return cand_dsl, bool(rep.valid and sc_p is not None), rep, rk

    results: List[Dict[str, Any]] = []
    failed_indices: List[int] = []
    pass1_xhat_selected: List[torch.Tensor] = []

    for i in range(bsz):
        slots = slots_list[i] if slots_list is not None else {}
        req_slots = set(slots.keys())
        req_ents = set(required_entities_list[i]) if required_entities_list is not None else None
        prompt_str = conditions[i]
        tgt_f = int(target_frames_list[i]) if target_frames_list is not None else None

        best_cand = ""
        best_valid = False
        best_rep = None
        best_rk = (-1, -1, -9999, -99999)
        best_p_idx = 0

        for p_idx in range(k_particles):
            flat_idx = i * k_particles + p_idx
            c_dsl, c_val, c_rep, c_rk = _eval_candidate_text(
                first_texts[flat_idx],
                slots,
                req_slots,
                req_ents,
                tgt_f,
                prompt_str,
                apply_projection=use_proj,
            )
            if c_rk > best_rk:
                best_cand, best_valid, best_rep, best_rk, best_p_idx = c_dsl, c_val, c_rep, c_rk, p_idx
            if best_valid:
                break

        pass1_xhat_selected.append(x_hat_0[i * k_particles + best_p_idx])
        results.append(
            {
                "mfdsl": best_cand,
                "valid": best_valid,
                "report": best_rep,
                "rank": best_rk,
                "resampled": (k_particles > 1 and best_p_idx > 0),
                "nfe": (len(t_steps) - 1) * k_particles * (2 if abs(spec.cfg_scale - 1.0) > 1e-6 else 1),
                "latency_sec": pass1_sec / max(1, bsz),
            }
        )
        if not best_valid and spec.mode in ("flow_resample", "full"):
            failed_indices.append(i)

    # Mid-trajectory parallel flow branching (`t_b -> 1.0` across `M` parallel candidates!)
    if failed_indices and spec.branch_candidates > 0:
        t_rs0 = time.perf_counter()
        m_cand = spec.branch_candidates
        t_b = float(spec.branch_t)
        rem_steps = max(8, round(spec.num_steps * (1.0 - t_b)))

        sel_xhat = torch.stack(pass1_xhat_selected, dim=0)
        sub_x0 = sel_xhat[failed_indices].repeat_interleave(m_cand, dim=0)
        sub_cond = cond_seq[failed_indices].repeat_interleave(m_cand, dim=0)
        sub_mask = cond_mask[failed_indices].repeat_interleave(m_cand, dim=0)
        sub_lens = cond_lens[failed_indices].repeat_interleave(m_cand, dim=0)

        gen_b = torch.Generator(device="cpu").manual_seed(seed + 9973)
        eps_b = (
            torch.randn(sub_x0.shape, generator=gen_b, dtype=torch.float32) * cfg.denoiser_noise_scale
        ).to(device=device, dtype=dtype)
        z_tb = restore_cond(t_b * sub_x0 + (1.0 - t_b) * eps_b, sub_cond, sub_mask)

        branch_steps = get_sampling_steps(
            rem_steps,
            "uniform",
            cfg.denoiser_p_mean,
            cfg.denoiser_p_std,
            device=device,
            dtype=dtype,
            t_start=t_b,
        )
        branch_texts: List[str] = []
        max_branch_bsz = 16
        for b_start in range(0, z_tb.shape[0], max_branch_bsz):
            b_end = min(z_tb.shape[0], b_start + max_branch_bsz)
            chunk_texts, _ = _rollout_and_decode(
                model=model,
                z_init=z_tb[b_start:b_end],
                t_steps=branch_steps,
                cond_seq=sub_cond[b_start:b_end],
                cond_seq_mask=sub_mask[b_start:b_end],
                cond_lens=sub_lens[b_start:b_end],
                tokenizer=tokenizer,
                cfg=cfg,
                spec=spec,
                use_sde=True,
                sde_gamma=spec.branch_sde_gamma,
            )
            branch_texts.extend(chunk_texts)
        rs_sec_each = (time.perf_counter() - t_rs0) / max(1, len(failed_indices))
        extra_nfe = rem_steps * m_cand * (2 if abs(spec.cfg_scale - 1.0) > 1e-6 else 1)

        for local_k, orig_i in enumerate(failed_indices):
            slots = slots_list[orig_i] if slots_list is not None else {}
            req_slots = set(slots.keys())
            req_ents = set(required_entities_list[orig_i]) if required_entities_list is not None else None
            prompt_str = conditions[orig_i]
            tgt_f = int(target_frames_list[orig_i]) if target_frames_list is not None else None
            best_entry = dict(results[orig_i])
            best_rk = best_entry["rank"]

            for c_idx in range(m_cand):
                raw_cand = branch_texts[local_k * m_cand + c_idx]
                c_dsl, c_val, c_rep, c_rk = _eval_candidate_text(
                    raw_cand,
                    slots,
                    req_slots,
                    req_ents,
                    tgt_f,
                    prompt_str,
                    apply_projection=use_proj,
                )
                if c_rk > best_rk:
                    best_rk = c_rk
                    best_entry["mfdsl"] = c_dsl
                    best_entry["valid"] = c_val
                    best_entry["report"] = c_rep
                    best_entry["rank"] = c_rk
                if best_entry["valid"]:
                    break

            best_entry["resampled"] = True
            best_entry["nfe"] = results[orig_i]["nfe"] + extra_nfe
            best_entry["latency_sec"] = results[orig_i]["latency_sec"] + rs_sec_each
            results[orig_i] = best_entry

    for entry in results:
        entry.pop("rank", None)
    return results


@torch.no_grad()
def guided_sample_storyboard(
    model: ELF,
    encoder: FrozenT5Encoder,
    tokenizer,
    storyboard_row: Dict[str, Any],
    cfg: ELFConfig,
    spec: Optional[SamplingSpec] = None,
    seed: int = 42,
) -> Dict[str, Any]:
    """Generates a full 30s K-shot Storyboard in a SINGLE parallel GPU batch (`Batch = K`)!"""
    spec = spec or SamplingSpec(mode="full")
    shot_batch = storyboard_row["shot_batch"]
    conds = [s.get("prompt") or s["condition"] for s in shot_batch]
    slots_list = [s.get("slots") or {} for s in shot_batch]
    req_ents_list = [s.get("required_entities") or [] for s in shot_batch]
    frames_list = [int(s["frames"]) for s in shot_batch]

    t0 = time.perf_counter()
    shot_outs = guided_sample_batch(
        model=model,
        encoder=encoder,
        tokenizer=tokenizer,
        conditions=conds,
        slots_list=slots_list,
        cfg=cfg,
        spec=spec,
        target_frames_list=frames_list,
        required_entities_list=req_ents_list,
        seed=seed,
    )
    wall_sec = time.perf_counter() - t0

    shots: List[ShotSpec] = []
    all_shots_parsed = True
    shared_pal = list(storyboard_row.get("palette") or ["#11141A", "#F7F1DF", "#163FD2", "#F3462B"])
    st_style = storyboard_row.get("style", "bauhaus")

    for idx, (s_meta, s_out) in enumerate(zip(shot_batch, shot_outs)):
        is_last = idx == len(shot_batch) - 1
        trans = "none" if is_last else s_meta.get("transition", "cross-fade")
        t_frames = 0 if is_last else 15
        try:
            sc = parse_mfdsl(s_out["mfdsl"], slots=s_meta.get("slots") or {})
            sc.frames = int(s_meta["frames"])
            if not sc.style:
                sc.style = st_style
            shots.append(
                ShotSpec(
                    id=s_meta["shot_id"],
                    scene=sc,
                    title=s_meta.get("event", f"Shot {idx + 1}"),
                    transition=trans,
                    transition_frames=t_frames,
                )
            )
        except Exception:
            all_shots_parsed = False

    sb_valid = False
    total_frames = 0
    if all_shots_parsed and len(shots) == len(shot_batch):
        sb = StoryboardSpec(
            fps=30,
            size=(1920, 1080),
            title=storyboard_row.get("task_id", "storyboard"),
            theme="c2vc_storyboard",
            style=st_style,
            palette=shared_pal,
            shots=shots,
        )
        sb_rep = validate_storyboard(sb)
        sb_valid = sb_rep.valid
        total_frames = sb.total_frames
    else:
        sb = None

    return {
        "task_id": storyboard_row.get("task_id"),
        "style": st_style,
        "storyboard_valid": sb_valid,
        "shot_valid_count": sum(1 for o in shot_outs if o["valid"]),
        "shot_total": len(shot_batch),
        "resampled_shots": sum(1 for o in shot_outs if o["resampled"]),
        "total_frames": total_frames,
        "wall_clock_sec": round(wall_sec, 4),
        "shot_outputs": [
            {
                "shot_id": s_meta["shot_id"],
                "valid": s_out["valid"],
                "resampled": s_out["resampled"],
                "mfdsl": s_out["mfdsl"],
                "prompt": s_meta.get("prompt") or s_meta.get("condition", ""),
                "slots": s_meta.get("slots") or {},
            }
            for s_meta, s_out in zip(shot_batch, shot_outs)
        ],
        "storyboard_dict": sb.to_dict() if sb is not None else None,
    }
