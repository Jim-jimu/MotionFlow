"""Official PyTorch ELF-B architecture & pretrained checkpoint adapter for MotionFlow.

Adapted with 100% parameter-key & numerical compatibility from the official PyTorch port
of *ELF: Embedded Language Flows* (Hu, Qiu et al., arXiv:2605.10938;
https://github.com/lillian039/ELF/tree/pytorch_elf, commit `b29d883`, MIT License),
enabling direct loading of official Hugging Face weights:
  - `embedded-language-flows/ELF-B-xsum-torch` (105M conditional pretrained)
  - `embedded-language-flows/ELF-B-de-en-torch` (105M conditional pretrained)
  - `embedded-language-flows/ELF-B-owt-torch` (105M unconditional pretrained)
plus stripped `fp16` inference-only EMA checkpoints (`~198 MB`) for local MPS/CPU & Drive.
"""

from __future__ import annotations

import math
import os
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.optim import Optimizer
from torch.utils.checkpoint import checkpoint


@dataclass
class ELFConfig:
    """Unified configuration matching `train_xsum_ELF-B.yml` latent & objective conventions."""

    model_variant: str = "ELF-B"
    encoder_model_name: str = "google-t5/t5-small"
    max_length: int = 672
    max_input_length: int = 304
    pad_token: str = "eos"
    latent_mean: float = 0.0
    latent_std: float = 0.2

    bottleneck_dim: int = 128
    num_time_tokens: int = 4
    num_self_cond_cfg_tokens: int = 4
    num_model_mode_tokens: int = 4
    attn_dropout: float = 0.0
    proj_dropout: float = 0.0
    vocab_size: int = 32100

    # Pretrain-aligned denoiser schedule shifted gently toward terminal crystallization
    # without hitting (1 - t)^(-2) v-loss gradient blowup at t > 0.80 (99.5% of t <= 0.73)
    denoiser_p_mean: float = -1.20
    denoiser_p_std: float = 0.85
    denoiser_noise_scale: float = 2.0
    t_eps: float = 0.05
    time_schedule: str = "logit_normal"

    # Dedicated mode=1 terminal discrete anchor decoder over noisy ODE endpoints
    # (keeps mode=0 velocity trunk 100% free of mode=1 unembedding subspace interference)
    decoder_prob: float = 0.28
    decoder_noise_scale: float = 1.0
    decoder_p_mean: float = 0.55
    decoder_p_std: float = 0.90

    anchor_ce_weight: float = 0.0
    anchor_min_t: float = 0.30

    label_drop_prob: float = 0.10
    self_cond_prob: float = 0.50
    self_cond_cfg_min: float = 0.5
    self_cond_cfg_max: float = 5.0

    # Fine-tuning EMA (0.995 converges cleanly within 1.5k-4k steps, unlike pretraining 0.9999)
    ema_decay: float = 0.995
    use_bf16: bool = True
    gradient_checkpointing: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ELFConfig":
        valid = {f for f in cls.__dataclass_fields__}
        return cls(**{k: v for k, v in data.items() if k in valid})


# ============================================================================
# Initialization & Rotary / Attention Primitives (Exact state_dict parity)
# ============================================================================

def DEFAULT_KERNEL_INIT(weight: torch.Tensor) -> None:
    nn.init.xavier_uniform_(weight)


def DEFAULT_BIAS_INIT(bias: torch.Tensor) -> None:
    nn.init.zeros_(bias)


def ZERO_INIT(t: torch.Tensor) -> None:
    nn.init.zeros_(t)


def NORMAL_INIT_002(t: torch.Tensor) -> None:
    nn.init.normal_(t, mean=0.0, std=0.02)


def _make_linear(
    in_features: int,
    out_features: int,
    bias: bool = True,
    kernel_init=DEFAULT_KERNEL_INIT,
    bias_init=DEFAULT_BIAS_INIT,
) -> nn.Linear:
    layer = nn.Linear(in_features, out_features, bias=bias)
    kernel_init(layer.weight)
    if bias and bias_init is not None:
        bias_init(layer.bias)
    return layer


def _rotate_half(x: torch.Tensor) -> torch.Tensor:
    orig_shape = x.shape
    x2 = x.reshape(*orig_shape[:-1], orig_shape[-1] // 2, 2)
    x_even, x_odd = x2.unbind(dim=-1)
    rotated = torch.stack((-x_odd, x_even), dim=-1)
    return rotated.reshape(orig_shape)


class TextRotaryEmbeddingFast(nn.Module):
    """1D RoPE supporting prefix conditioning tokens without rotation."""

    def __init__(
        self,
        dim: int,
        pt_seq_len: int = 512,
        ft_seq_len: Optional[int] = None,
        theta: float = 10000.0,
        num_empty_token: int = 0,
    ):
        super().__init__()
        self.dim = dim
        self.pt_seq_len = pt_seq_len
        self.ft_seq_len = ft_seq_len if ft_seq_len is not None else pt_seq_len
        self.theta = theta
        self.num_empty_token = num_empty_token
        freqs_cos, freqs_sin = self._compute_freqs()
        self.register_buffer("freqs_cos", freqs_cos, persistent=False)
        self.register_buffer("freqs_sin", freqs_sin, persistent=False)

    def _compute_freqs(self) -> Tuple[torch.Tensor, torch.Tensor]:
        freqs = 1.0 / (
            self.theta
            ** (torch.arange(0, self.dim, 2, dtype=torch.float32)[: self.dim // 2] / self.dim)
        )
        pos = torch.arange(self.ft_seq_len, dtype=torch.float32) / self.ft_seq_len * self.pt_seq_len
        freqs_main = torch.einsum("i,j->ij", pos, freqs).repeat_interleave(2, dim=-1)
        d = freqs_main.shape[-1]
        cos_parts, sin_parts = [], []
        if self.num_empty_token > 0:
            cos_parts.append(torch.ones((self.num_empty_token, d), dtype=freqs.dtype))
            sin_parts.append(torch.zeros((self.num_empty_token, d), dtype=freqs.dtype))
        cos_parts.append(torch.cos(freqs_main))
        sin_parts.append(torch.sin(freqs_main))
        return torch.cat(cos_parts, dim=0), torch.cat(sin_parts, dim=0)

    def forward(self, t: torch.Tensor) -> torch.Tensor:
        seq_len = t.shape[-2]
        freqs_cos = self.freqs_cos[:seq_len].to(device=t.device, dtype=t.dtype)
        freqs_sin = self.freqs_sin[:seq_len].to(device=t.device, dtype=t.dtype)
        return t * freqs_cos + _rotate_half(t) * freqs_sin


class RMSNorm(nn.Module):
    def __init__(self, hidden_size: int, eps: float = 1e-6):
        super().__init__()
        self.hidden_size = hidden_size
        self.eps = eps
        self.weight = nn.Parameter(torch.ones(hidden_size))

    def forward(self, hidden_states: torch.Tensor) -> torch.Tensor:
        in_dtype = hidden_states.dtype
        var = hidden_states.float().pow(2).mean(dim=-1, keepdim=True)
        inv_std = torch.rsqrt(var + self.eps).to(in_dtype)
        return self.weight.to(in_dtype) * (hidden_states * inv_std)


class BottleneckTextProj(nn.Module):
    def __init__(self, text_encoder_dim: int, hidden_size: int, bottleneck_dim: int):
        super().__init__()
        self.proj1 = _make_linear(text_encoder_dim, bottleneck_dim, bias=False)
        self.proj2 = _make_linear(bottleneck_dim, hidden_size, bias=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.proj2(self.proj1(x))


class TimestepEmbedder(nn.Module):
    def __init__(self, hidden_size: int, frequency_embedding_size: int = 256):
        super().__init__()
        self.hidden_size = hidden_size
        self.frequency_embedding_size = frequency_embedding_size
        self.mlp_0 = _make_linear(
            frequency_embedding_size,
            hidden_size,
            bias=True,
            kernel_init=NORMAL_INIT_002,
            bias_init=DEFAULT_BIAS_INIT,
        )
        self.mlp_2 = _make_linear(
            hidden_size,
            hidden_size,
            bias=True,
            kernel_init=NORMAL_INIT_002,
            bias_init=DEFAULT_BIAS_INIT,
        )

    @staticmethod
    def timestep_embedding(t: torch.Tensor, dim: int, max_period: int = 10000) -> torch.Tensor:
        half = dim // 2
        freqs = torch.exp(
            -math.log(max_period)
            * torch.arange(0, half, dtype=torch.float32, device=t.device)
            / half
        )
        args = t[:, None].to(torch.float32) * freqs[None]
        emb = torch.cat([torch.cos(args), torch.sin(args)], dim=-1)
        if dim % 2:
            emb = torch.cat([emb, torch.zeros_like(emb[:, :1])], dim=-1)
        return emb

    def forward(self, t: torch.Tensor) -> torch.Tensor:
        t_emb = self.mlp_0(self.timestep_embedding(t, self.frequency_embedding_size))
        return self.mlp_2(F.silu(t_emb))


class Attention(nn.Module):
    def __init__(
        self,
        dim: int,
        num_heads: int = 8,
        qkv_bias: bool = True,
        qk_norm: bool = True,
        attn_drop: float = 0.0,
        proj_drop: float = 0.0,
    ):
        super().__init__()
        self.dim = dim
        self.num_heads = num_heads
        self.qk_norm = qk_norm
        self.attn_drop = attn_drop
        self.proj_drop = proj_drop
        head_dim = dim // num_heads
        self.qkv = _make_linear(dim, dim * 3, bias=qkv_bias)
        self.q_norm = RMSNorm(head_dim) if qk_norm else nn.Identity()
        self.k_norm = RMSNorm(head_dim) if qk_norm else nn.Identity()
        self.proj = _make_linear(dim, dim, bias=True)

    def forward(
        self,
        x: torch.Tensor,
        rope_fn: Optional[nn.Module],
        attention_mask: Optional[torch.Tensor] = None,
        deterministic: bool = True,
    ) -> torch.Tensor:
        b, n, c = x.shape
        head_dim = self.dim // self.num_heads
        qkv = self.qkv(x).reshape(b, n, 3, self.num_heads, head_dim).permute(2, 0, 3, 1, 4)
        q, k, v = qkv[0], qkv[1], qkv[2]
        if self.qk_norm:
            q = self.q_norm(q)
            k = self.k_norm(k)
        if rope_fn is not None:
            q = rope_fn(q)
            k = rope_fn(k)
        bool_mask: Optional[torch.Tensor] = None
        if attention_mask is not None:
            if attention_mask.dim() == 2:
                bool_mask = attention_mask[:, None, None, :].bool()
            elif attention_mask.dim() == 3:
                bool_mask = attention_mask[:, None, :, :].bool()
            else:
                bool_mask = attention_mask.bool()
        out = F.scaled_dot_product_attention(q, k, v, attn_mask=bool_mask)
        out = out.permute(0, 2, 1, 3).reshape(b, n, c)
        out = self.proj(out)
        if self.proj_drop > 0.0:
            out = F.dropout(out, p=self.proj_drop, training=not deterministic)
        return out


class SwiGLUFFN(nn.Module):
    def __init__(self, dim: int, hidden_dim: int, drop: float = 0.0, bias: bool = True):
        super().__init__()
        hidden_dim_eff = int(hidden_dim * 2 / 3)
        self.drop = drop
        self.w12 = _make_linear(dim, 2 * hidden_dim_eff, bias=bias)
        self.w3 = _make_linear(hidden_dim_eff, dim, bias=bias)

    def forward(self, x: torch.Tensor, deterministic: bool = True) -> torch.Tensor:
        x1, x2 = self.w12(x).chunk(2, dim=-1)
        hidden = F.silu(x1) * x2
        if self.drop > 0.0:
            hidden = F.dropout(hidden, p=self.drop, training=not deterministic)
        return self.w3(hidden)


class FinalLayer(nn.Module):
    def __init__(self, hidden_size: int, patch_size: int, out_channels: int):
        super().__init__()
        self.norm_final = RMSNorm(hidden_size)
        self.linear = _make_linear(
            hidden_size,
            patch_size * patch_size * out_channels,
            bias=True,
            kernel_init=ZERO_INIT,
            bias_init=ZERO_INIT,
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.linear(self.norm_final(x))


class ELFBlock(nn.Module):
    def __init__(
        self,
        hidden_size: int,
        num_heads: int,
        mlp_ratio: float = 4.0,
        attn_drop: float = 0.0,
        proj_drop: float = 0.0,
    ):
        super().__init__()
        mlp_hidden_dim = int(hidden_size * mlp_ratio)
        self.norm1 = RMSNorm(hidden_size, eps=1e-6)
        self.attn = Attention(
            hidden_size,
            num_heads,
            qkv_bias=True,
            qk_norm=True,
            attn_drop=attn_drop,
            proj_drop=proj_drop,
        )
        self.norm2 = RMSNorm(hidden_size, eps=1e-6)
        self.mlp = SwiGLUFFN(hidden_size, mlp_hidden_dim, drop=proj_drop)

    def forward(
        self,
        x: torch.Tensor,
        rope_fn: Optional[nn.Module] = None,
        attention_mask: Optional[torch.Tensor] = None,
        deterministic: bool = True,
    ) -> torch.Tensor:
        x = x + self.attn(
            self.norm1(x), rope_fn, attention_mask=attention_mask, deterministic=deterministic
        )
        x = x + self.mlp(self.norm2(x), deterministic=deterministic)
        return x


class ELF(nn.Module):
    """Official ELF Transformer (shared continuous flow velocity + discrete token decoder)."""

    def __init__(
        self,
        text_encoder_dim: int = 512,
        max_length: int = 512,
        hidden_size: int = 768,
        depth: int = 12,
        num_heads: int = 12,
        mlp_ratio: float = 4.0,
        attn_drop: float = 0.0,
        proj_drop: float = 0.0,
        bottleneck_dim: int = 128,
        num_time_tokens: int = 4,
        num_self_cond_cfg_tokens: int = 4,
        num_model_mode_tokens: int = 4,
        vocab_size: int = 32100,
        gradient_checkpointing: bool = False,
    ):
        super().__init__()
        self.text_encoder_dim = text_encoder_dim
        self.max_length = max_length
        self.hidden_size = hidden_size
        self.depth = depth
        self.num_heads = num_heads
        self.mlp_ratio = mlp_ratio
        self.bottleneck_dim = bottleneck_dim
        self.num_time_tokens = num_time_tokens
        self.num_self_cond_cfg_tokens = num_self_cond_cfg_tokens
        self.num_model_mode_tokens = num_model_mode_tokens
        self.vocab_size = vocab_size
        self.gradient_checkpointing = gradient_checkpointing

        self.self_cond_proj = _make_linear(2 * text_encoder_dim, text_encoder_dim, bias=True)
        self.text_proj = BottleneckTextProj(text_encoder_dim, hidden_size, bottleneck_dim)

        self.t_embedder = TimestepEmbedder(hidden_size)
        self.t_emb_tokens = nn.Parameter(torch.empty(1, num_time_tokens, hidden_size))
        NORMAL_INIT_002(self.t_emb_tokens)

        if num_self_cond_cfg_tokens > 0:
            self.self_cond_cfg_embedder = TimestepEmbedder(hidden_size)
            self.self_cond_cfg_tokens = nn.Parameter(
                torch.empty(1, num_self_cond_cfg_tokens, hidden_size)
            )
            NORMAL_INIT_002(self.self_cond_cfg_tokens)

        if num_model_mode_tokens > 0:
            self.mode_tokens = nn.Parameter(torch.empty(1, num_model_mode_tokens, hidden_size))
            NORMAL_INIT_002(self.mode_tokens)

        head_dim = hidden_size // num_heads
        prefix_total = num_model_mode_tokens + num_time_tokens + max(0, num_self_cond_cfg_tokens)
        self.feat_rope = TextRotaryEmbeddingFast(
            dim=head_dim,
            pt_seq_len=max_length,
            num_empty_token=prefix_total,
        )

        self.blocks = nn.ModuleList()
        q1, q3 = depth // 4, depth // 4 * 3
        for i in range(depth):
            in_drop = q3 > i >= q1
            self.blocks.append(
                ELFBlock(
                    hidden_size,
                    num_heads,
                    mlp_ratio=mlp_ratio,
                    attn_drop=attn_drop if in_drop else 0.0,
                    proj_drop=proj_drop if in_drop else 0.0,
                )
            )

        self.final_layer = FinalLayer(hidden_size, patch_size=1, out_channels=text_encoder_dim)

        bn = text_encoder_dim
        self.proj_kernel = nn.Parameter(torch.empty(hidden_size, bn))
        self.proj_bias = nn.Parameter(torch.empty(bn))
        self.unembed_kernel = nn.Parameter(torch.empty(bn, vocab_size))
        self.unembed_bias = nn.Parameter(torch.empty(vocab_size))
        DEFAULT_KERNEL_INIT(self.proj_kernel)
        DEFAULT_BIAS_INIT(self.proj_bias)
        DEFAULT_KERNEL_INIT(self.unembed_kernel)
        DEFAULT_BIAS_INIT(self.unembed_bias)

    def build_context(
        self,
        t: torch.Tensor,
        self_cond_cfg_scale: Optional[torch.Tensor] = None,
    ) -> list[torch.Tensor]:
        b = t.shape[0]
        prefix_tokens = [self.t_emb_tokens.expand(b, -1, -1) + self.t_embedder(t).unsqueeze(1)]
        if self_cond_cfg_scale is not None and self.num_self_cond_cfg_tokens > 0:
            sc_emb = self.self_cond_cfg_embedder(self_cond_cfg_scale)
            prefix_tokens.append(
                self.self_cond_cfg_tokens.expand(b, -1, -1) + sc_emb.unsqueeze(1)
            )
        return prefix_tokens

    def forward(
        self,
        x: torch.Tensor,
        t: torch.Tensor,
        attention_mask: Optional[torch.Tensor] = None,
        deterministic: bool = True,
        self_cond_cfg_scale: Optional[torch.Tensor] = None,
        decoder_step_active: Optional[bool | torch.Tensor] = None,
    ) -> Tuple[torch.Tensor, Optional[torch.Tensor]]:
        b = x.shape[0]
        is_cuda = x.is_cuda

        with torch.amp.autocast("cuda", enabled=False) if is_cuda else torch.no_grad() if False else _null_ctx():
            if x.shape[-1] == 2 * self.text_encoder_dim:
                x = self.self_cond_proj(x.float())
            x = self.text_proj(x.float())
            context_prefix_tokens = self.build_context(t.float(), self_cond_cfg_scale.float() if self_cond_cfg_scale is not None else None)

        model_mode_offset = 0
        if self.num_model_mode_tokens > 0:
            mode_tokens = self.mode_tokens.expand(b, -1, -1)
            if decoder_step_active is None:
                active_gate: Any = 0.0
            elif isinstance(decoder_step_active, torch.Tensor) and decoder_step_active.dim() > 0:
                active_gate = decoder_step_active.to(mode_tokens.dtype).view(-1, 1, 1)
            else:
                active_gate = float(bool(decoder_step_active))
            x = torch.cat([mode_tokens * active_gate, x], dim=1)
            model_mode_offset = self.num_model_mode_tokens
            if attention_mask is not None:
                mode_mask = torch.ones(
                    (b, self.num_model_mode_tokens),
                    dtype=attention_mask.dtype,
                    device=attention_mask.device,
                )
                attention_mask = torch.cat([mode_mask, attention_mask], dim=1)

        prefix_len = 0
        if context_prefix_tokens:
            prefix_tokens = torch.cat(context_prefix_tokens, dim=1)
            prefix_len = prefix_tokens.shape[1]
            x = torch.cat([prefix_tokens, x], dim=1)
            if attention_mask is not None:
                prefix_mask = torch.ones(
                    (b, prefix_len),
                    dtype=attention_mask.dtype,
                    device=attention_mask.device,
                )
                attention_mask = torch.cat([prefix_mask, attention_mask], dim=1)

        use_ckpt = self.gradient_checkpointing and self.training and torch.is_grad_enabled()
        for block in self.blocks:
            if use_ckpt:
                def _blk_fwd(h: torch.Tensor, blk: ELFBlock = block) -> torch.Tensor:
                    return blk(h, rope_fn=self.feat_rope, attention_mask=attention_mask, deterministic=deterministic)
                x = checkpoint(_blk_fwd, x, use_reentrant=False)
            else:
                x = block(x, rope_fn=self.feat_rope, attention_mask=attention_mask, deterministic=deterministic)

        x = x[:, prefix_len + model_mode_offset :]

        with torch.amp.autocast("cuda", enabled=False) if is_cuda else _null_ctx():
            decoder_logits = None
            if decoder_step_active is not None:
                x_f32 = x.float()
                hidden = F.gelu(x_f32 @ self.proj_kernel + self.proj_bias, approximate="tanh")
                decoder_logits = hidden @ self.unembed_kernel + self.unembed_bias
            output = self.final_layer(x.float())
        return output, decoder_logits


class _null_ctx:
    def __enter__(self):
        return None

    def __exit__(self, *args):
        return False


def ELF_B(**kwargs) -> ELF:
    return ELF(depth=12, hidden_size=768, num_heads=12, **kwargs)


def build_elf_model(cfg: ELFConfig, device: torch.device | str = "cpu") -> ELF:
    if cfg.model_variant != "ELF-B":
        raise ValueError(f"Unsupported model_variant={cfg.model_variant}; expected 'ELF-B'")
    model = ELF_B(
        text_encoder_dim=512,
        max_length=cfg.max_length,
        attn_drop=cfg.attn_dropout,
        proj_drop=cfg.proj_dropout,
        bottleneck_dim=cfg.bottleneck_dim,
        num_time_tokens=cfg.num_time_tokens,
        num_self_cond_cfg_tokens=cfg.num_self_cond_cfg_tokens,
        num_model_mode_tokens=cfg.num_model_mode_tokens,
        vocab_size=cfg.vocab_size,
        gradient_checkpointing=cfg.gradient_checkpointing,
    )
    return model.to(device)


class FrozenT5Encoder(nn.Module):
    """Frozen `google-t5/t5-small` bidirectional/prefix-masked encoder."""

    def __init__(self, model_name: str = "google-t5/t5-small"):
        super().__init__()
        from transformers import T5EncoderModel

        self.model = T5EncoderModel.from_pretrained(model_name)
        self.model.eval()
        for p in self.model.parameters():
            p.requires_grad_(False)
        self.d_model: int = int(self.model.config.d_model)

    @torch.no_grad()
    def forward(
        self,
        input_ids: torch.Tensor,
        attention_mask: Optional[torch.Tensor] = None,
    ) -> torch.Tensor:
        self.model.eval()
        mask_arg = (attention_mask > 0.5) if attention_mask is not None else None
        if mask_arg is not None and mask_arg.dim() == 3:
            # transformers >= 5.0 expects 4D (B, 1, Q, KV) boolean mask for custom 2D prefix masks
            mask_arg = mask_arg.unsqueeze(1)
        return self.model(input_ids=input_ids, attention_mask=mask_arg).last_hidden_state


# ============================================================================
# Pure-PyTorch Official Nesterov-Muon + Aux-AdamW Optimizer (Zero Extra Pip Deps)
# ============================================================================

def _zeropower_via_newtonschulz5_fp32(g: torch.Tensor, steps: int = 5) -> torch.Tensor:
    a, b, c = (3.4445, -4.7750, 2.0315)
    x = g.to(torch.float32)
    transposed = g.size(-2) > g.size(-1)
    if transposed:
        x = x.mT
    x = x / (x.norm(dim=(-2, -1), keepdim=True) + 1e-8)
    for _ in range(steps):
        aa = x @ x.mT
        x = a * x + (b * aa + c * (aa @ aa)) @ x
    if transposed:
        x = x.mT
    return x.to(g.dtype)


class PureMuonAuxAdam(Optimizer):
    """Pure-PyTorch implementation of ELF's Nesterov-Muon (2D matrices) + Nesterov-AdamW (1D/3D)."""

    def __init__(self, model: nn.Module, lr: float = 3e-4, weight_decay: float = 0.0):
        linear_weight_ids = {
            id(m.weight) for m in model.modules() if isinstance(m, nn.Linear) and m.weight is not None
        }
        muon_params, adam_params = [], []
        self._flax_layout: Dict[int, bool] = {}
        for _, p in model.named_parameters():
            if not p.requires_grad:
                continue
            if p.ndim == 2:
                muon_params.append(p)
                self._flax_layout[id(p)] = id(p) not in linear_weight_ids
            else:
                adam_params.append(p)

        param_groups = [
            dict(params=muon_params, lr=lr, momentum=0.95, weight_decay=weight_decay, use_muon=True),
            dict(params=adam_params, lr=lr, betas=(0.9, 0.999), eps=1e-8, weight_decay=weight_decay, use_muon=False),
        ]
        super().__init__(param_groups, dict(lr=lr))

    @torch.no_grad()
    def step(self, closure=None):
        loss = None
        if closure is not None:
            with torch.enable_grad():
                loss = closure()

        for group in self.param_groups:
            lr = group["lr"]
            wd = group["weight_decay"]
            if group["use_muon"]:
                beta = group["momentum"]
                for p in group["params"]:
                    grad = p.grad if p.grad is not None else torch.zeros_like(p)
                    st = self.state[p]
                    if len(st) == 0:
                        st["momentum_buffer"] = torch.zeros_like(p)
                        st["step"] = 0
                    st["step"] += 1
                    s = st["step"]
                    buf = st["momentum_buffer"]
                    buf.lerp_(grad, 1.0 - beta)
                    mu_corr = buf / (1.0 - beta ** (s + 1))
                    g_corr = grad / (1.0 - beta ** s)
                    upd = beta * mu_corr + (1.0 - beta) * g_corr
                    upd = _zeropower_via_newtonschulz5_fp32(upd, steps=5)
                    m, n = grad.size(-2), grad.size(-1)
                    scale = (max(1.0, n / m) if self._flax_layout.get(id(p), False) else max(1.0, m / n)) ** 0.5
                    if wd > 0:
                        p.mul_(1.0 - lr * wd)
                    p.add_(upd, alpha=-lr * scale)
            else:
                b1, b2 = group["betas"]
                eps = group["eps"]
                for p in group["params"]:
                    grad = p.grad if p.grad is not None else torch.zeros_like(p)
                    st = self.state[p]
                    if len(st) == 0:
                        st["exp_avg"] = torch.zeros_like(p)
                        st["exp_avg_sq"] = torch.zeros_like(p)
                        st["step"] = 0
                    st["step"] += 1
                    s = st["step"]
                    mu, nu = st["exp_avg"], st["exp_avg_sq"]
                    mu.lerp_(grad, 1.0 - b1)
                    nu.lerp_(grad.square(), 1.0 - b2)
                    mu_hat = b1 * (mu / (1.0 - b1 ** (s + 1))) + (1.0 - b1) * (grad / (1.0 - b1 ** s))
                    nu_hat = nu / (1.0 - b2 ** s)
                    upd = mu_hat / (nu_hat.sqrt() + eps)
                    if wd > 0:
                        p.mul_(1.0 - lr * wd)
                    p.add_(upd, alpha=-lr)
        return loss


# ============================================================================
# Checkpoint Loading (HF Pretrained + Full Resume + ~198MB FP16 Inference Export)
# ============================================================================

def _resolve_checkpoint_file(path_or_repo: str) -> Path:
    local = Path(os.path.expanduser(path_or_repo))
    if local.is_file():
        return local
    if local.is_dir():
        cands = sorted(
            [p for p in local.iterdir() if p.is_file() and (p.name.startswith("checkpoint_") or p.suffix in (".pt", ".pth", ".bin"))],
            key=lambda p: p.stat().st_mtime,
        )
        if cands:
            return cands[-1]

    # Download from Hugging Face Hub (`embedded-language-flows/ELF-B-xsum-torch`)
    from huggingface_hub import snapshot_download

    dl_dir = Path(snapshot_download(repo_id=path_or_repo, repo_type="model"))
    ckpt_files = sorted(
        [p for p in dl_dir.rglob("*") if p.is_file() and (p.name.startswith("checkpoint_") or p.suffix in (".pt", ".pth", ".bin"))],
        key=lambda p: int(p.name.split("_")[-1]) if p.name.startswith("checkpoint_") and p.name.split("_")[-1].isdigit() else 0,
    )
    if not ckpt_files:
        raise FileNotFoundError(f"No PyTorch checkpoint file found in {path_or_repo} ({dl_dir})")
    return ckpt_files[-1]


def load_elf_weights(
    path_or_repo: str,
    cfg: ELFConfig,
    device: torch.device | str = "cpu",
    prefer_ema: bool = True,
) -> Tuple[ELF, Dict[str, Any]]:
    """Loads either an official HF ELF checkpoint (`ELF-B-xsum-torch`) or a MotionFlow `.pt` file."""
    ckpt_file = _resolve_checkpoint_file(path_or_repo)
    raw = torch.load(ckpt_file, map_location="cpu", weights_only=False)

    if isinstance(raw, dict) and "config" in raw and isinstance(raw["config"], dict):
        saved_cfg = ELFConfig.from_dict(raw["config"])
        cfg.vocab_size = saved_cfg.vocab_size

    state_dict: Dict[str, torch.Tensor]
    if isinstance(raw, dict) and "ema_params" in raw:
        state_dict = raw["ema_params"] if prefer_ema else raw.get("params", raw["ema_params"])
    elif isinstance(raw, dict) and ("ema_params1" in raw or "params" in raw):
        state_dict = (raw.get("ema_params1") or raw["params"]) if prefer_ema else raw["params"]
    elif isinstance(raw, dict):
        state_dict = raw
    else:
        raise ValueError(f"Unrecognized checkpoint structure at {ckpt_file}")

    if "unembed_bias" in state_dict:
        cfg.vocab_size = int(state_dict["unembed_bias"].shape[0])

    model = build_elf_model(cfg, device="cpu")
    casted_sd = {k: v.to(dtype=torch.float32) for k, v in state_dict.items()}
    missing, unexpected = model.load_state_dict(casted_sd, strict=False)
    real_missing = [k for k in missing if not k.startswith("feat_rope.")]
    if real_missing or unexpected:
        raise RuntimeError(
            f"ELF state_dict mismatch from {ckpt_file}: missing={real_missing}, unexpected={unexpected}"
        )
    model = model.to(device)
    meta = {
        "source": str(ckpt_file),
        "step": int(raw.get("step", 0)) if isinstance(raw, dict) else 0,
        "epoch": int(raw.get("epoch", 0)) if isinstance(raw, dict) else 0,
        "vocab_size": cfg.vocab_size,
    }
    return model, meta


def export_inference_checkpoint(
    out_path: str | Path,
    cfg: ELFConfig,
    ema_params: Dict[str, torch.Tensor],
    step: int,
    epoch: int,
    metrics: Optional[Dict[str, Any]] = None,
) -> Path:
    """Exports a compact `~198 MB` FP16 inference-only checkpoint (strips optimizer & T5 encoder)."""
    target = Path(out_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    fp16_ema = {k: v.detach().cpu().to(torch.float16) for k, v in ema_params.items()}
    payload = {
        "format": "motionflow-elf-inference-fp16-v1",
        "config": cfg.to_dict(),
        "ema_params": fp16_ema,
        "step": int(step),
        "epoch": int(epoch),
        "metrics": metrics or {},
    }
    torch.save(payload, target)
    return target
