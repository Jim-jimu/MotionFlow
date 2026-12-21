"""MotionFlow DSL v0.1: schema, bidirectional MF-DSL <-> JSON parser, kinematics, and validator."""

from .kinematics import AABB, FrameLayerState, evaluate_scene_frames, scale_scene_duration
from .parser import DSLSyntaxError, assert_t5_safe, format_mfdsl, parse_mfdsl
from .schema import (
    ALLOWED_ICONS,
    ALLOWED_LAYER_KINDS,
    ALLOWED_MOTION_PROPS,
    ALLOWED_SHAPES,
    ChecksSpec,
    KeyframeSpec,
    LayerSpec,
    SceneSpec,
    SpringSpec,
)
from .validator import ValidationIssue, ValidationReport, validate_mfdsl, validate_scene

__all__ = [
    "AABB",
    "ALLOWED_LAYER_KINDS",
    "ALLOWED_MOTION_PROPS",
    "ChecksSpec",
    "DSLSyntaxError",
    "FrameLayerState",
    "KeyframeSpec",
    "LayerSpec",
    "SceneSpec",
    "SpringSpec",
    "ValidationIssue",
    "ValidationReport",
    "assert_t5_safe",
    "evaluate_scene_frames",
    "format_mfdsl",
    "parse_mfdsl",
    "scale_scene_duration",
    "validate_mfdsl",
    "validate_scene",
]
