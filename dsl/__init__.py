"""MotionFlow DSL v0.1: schema, bidirectional MF-DSL <-> JSON parser, kinematics, and validator."""

from .kinematics import (
    AABB,
    FrameLayerState,
    evaluate_scene_frames,
    scale_scene_duration,
    scale_storyboard_duration,
)
from .parser import DSLSyntaxError, assert_t5_safe, format_mfdsl, parse_mfdsl
from .schema import (
    ALLOWED_ICONS,
    ALLOWED_LAYER_KINDS,
    ALLOWED_MOTION_PROPS,
    ALLOWED_SHAPES,
    ALLOWED_TRANSITIONS,
    CameraSpec,
    ChecksSpec,
    KeyframeSpec,
    LayerSpec,
    SceneSpec,
    ShotSpec,
    SpringSpec,
    StoryboardSpec,
)
from .validator import (
    ValidationIssue,
    ValidationReport,
    validate_mfdsl,
    validate_scene,
    validate_storyboard,
)

__all__ = [
    "AABB",
    "ALLOWED_LAYER_KINDS",
    "ALLOWED_MOTION_PROPS",
    "ALLOWED_TRANSITIONS",
    "CameraSpec",
    "ChecksSpec",
    "DSLSyntaxError",
    "FrameLayerState",
    "KeyframeSpec",
    "LayerSpec",
    "SceneSpec",
    "ShotSpec",
    "SpringSpec",
    "StoryboardSpec",
    "ValidationIssue",
    "ValidationReport",
    "assert_t5_safe",
    "evaluate_scene_frames",
    "format_mfdsl",
    "parse_mfdsl",
    "scale_scene_duration",
    "scale_storyboard_duration",
    "validate_mfdsl",
    "validate_scene",
    "validate_storyboard",
]
