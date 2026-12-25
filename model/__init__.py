"""MotionFlow Continuous Flow Matching (`ELF-B`) & Spatiotemporal Guidance Package."""

from .projection import (
    canonicalize_non_ar_mfdsl,
    project_mfdsl_constraints,
    rank_validation_candidate,
)

__all__ = [
    "ELF",
    "ELF_B",
    "ELFConfig",
    "FrozenT5Encoder",
    "MFDSLFlowDataset",
    "PureMuonAuxAdam",
    "SamplingSpec",
    "build_elf_model",
    "canonicalize_non_ar_mfdsl",
    "collate_mfdsl_batch",
    "elf_train_step",
    "export_inference_checkpoint",
    "guided_sample_batch",
    "guided_sample_storyboard",
    "load_elf_weights",
    "project_mfdsl_constraints",
    "rank_validation_candidate",
    "sample_mfdsl_batch",
]


def __getattr__(name: str):
    if name in {
        "ELF",
        "ELF_B",
        "ELFConfig",
        "FrozenT5Encoder",
        "PureMuonAuxAdam",
        "build_elf_model",
        "export_inference_checkpoint",
        "load_elf_weights",
    }:
        from . import elf_arch

        return getattr(elf_arch, name)
    if name in {
        "MFDSLFlowDataset",
        "SamplingSpec",
        "collate_mfdsl_batch",
        "elf_train_step",
        "guided_sample_batch",
        "guided_sample_storyboard",
        "sample_mfdsl_batch",
    }:
        from . import flow_engine

        return getattr(flow_engine, name)
    raise AttributeError(f"module 'model' has no attribute {name!r}")
