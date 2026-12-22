"""End-to-end local pipeline: MF-DSL / JSON -> Spatiotemporal Validation -> Remotion Render.

Usage examples:
  # Validate & render still frame 90 (clean + debug bounding-box overlay)
  python3 scripts/render_mfdsl.py data/samples/city_commute_6s.mfdsl \
      --slots '{"t1":"MOVE WITH THE CITY"}' \
      --still 90 --out results/renders/city_f090.png

  # Validate & render full 6-second MP4 video
  python3 scripts/render_mfdsl.py data/samples/city_commute_draft.json \
      --out results/renders/city_commute_6s.mp4
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import (  # noqa: E402
    SceneSpec,
    StoryboardSpec,
    format_mfdsl,
    parse_mfdsl,
    validate_scene,
    validate_storyboard,
)
from scripts.score_mfdsl import synthesize_score_wav  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate MF-DSL/JSON and render via Remotion")
    parser.add_argument("input", help="Path to .mfdsl or .json scene file")
    parser.add_argument("--slots", default=None, help="JSON dict of slots when input is .mfdsl")
    parser.add_argument("--out", required=True, help="Output .mp4 or .png path")
    parser.add_argument("--still", type=int, default=None, help="Render single frame index as PNG")
    parser.add_argument("--debug", action="store_true", help="Enable safe-zone & AABB debug overlay")
    parser.add_argument("--mute", action="store_true", help="Render silent MP4 without synthesized 120 BPM score")
    parser.add_argument(
        "--allow-invalid",
        action="store_true",
        help="Render even if constraint validation fails (useful for inspecting negative examples)",
    )
    args = parser.parse_args()

    in_path = Path(args.input).resolve()
    raw = in_path.read_text(encoding="utf-8").strip()
    is_storyboard = False
    storyboard: StoryboardSpec | None = None
    scene: SceneSpec | None = None

    if in_path.suffix.lower() == ".json" or raw.startswith("{"):
        parsed_json = json.loads(raw)
        if "shots" in parsed_json:
            is_storyboard = True
            storyboard = StoryboardSpec.from_dict(parsed_json)
        else:
            scene = SceneSpec.from_dict(parsed_json)
    else:
        slots = json.loads(args.slots) if args.slots else {}
        scene = parse_mfdsl(raw, slots=slots)

    if is_storyboard and storyboard is not None:
        report = validate_storyboard(storyboard)
        print("=== Storyboard Validation Report ===")
        print(json.dumps(report.to_dict(), indent=2, ensure_ascii=False))
        print("=== Per-Shot Canonical MF-DSL (Batch-Parallel Atomic Units) ===")
        for shot in storyboard.shots:
            print(f"[{shot.id} | {shot.scene.frames}f | trans={shot.transition}({shot.transition_frames}f)] {format_mfdsl(shot.scene)}")
        comp_id = "MotionFlowStoryboardDebug" if args.debug else "MotionFlowStoryboard"
        props_payload: dict[str, object] = {
            "storyboard": storyboard.to_dict(),
            "showDebugOverlay": bool(args.debug),
        }
    else:
        assert scene is not None
        report = validate_scene(scene)
        print("=== Validation Report ===")
        print(json.dumps(report.to_dict(), indent=2, ensure_ascii=False))
        print("=== Canonical MF-DSL ===")
        print(format_mfdsl(scene))
        comp_id = "MotionFlowDebug" if args.debug else "MotionFlowScene"
        props_payload = {
            "scene": scene.to_dict(),
            "showDebugOverlay": bool(args.debug),
        }

    if not report.valid and not args.allow_invalid:
        print("Validation failed; aborting render (pass --allow-invalid to render failure frame).", file=sys.stderr)
        return 1

    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    renderer_dir = REPO_ROOT / "renderer"

    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tmp:
        json.dump(props_payload, tmp, ensure_ascii=False)
        props_path = tmp.name

    try:
        if args.still is not None:
            cmd = [
                "npx",
                "remotion",
                "still",
                "src/index.ts",
                comp_id,
                str(out_path),
                f"--frame={args.still}",
                f"--props={props_path}",
            ]
            print(f"=== Running Remotion ({comp_id}) ===")
            subprocess.run(cmd, cwd=str(renderer_dir), check=True)
        else:
            with_audio = not args.mute and out_path.suffix.lower() == ".mp4"
            video_target = (
                out_path.with_suffix(".silent_tmp.mp4") if with_audio else out_path
            )
            wav_target = out_path.with_suffix(".score_tmp.wav")
            try:
                cmd = [
                    "npx",
                    "remotion",
                    "render",
                    "src/index.ts",
                    comp_id,
                    str(video_target),
                    f"--props={props_path}",
                ]
                print(f"=== Running Remotion ({comp_id}) ===")
                subprocess.run(cmd, cwd=str(renderer_dir), check=True)

                if with_audio:
                    print("=== Synthesizing 120 BPM 48kHz Stereo FM Score & SFX ===")
                    synthesize_score_wav(
                        wav_target,
                        scene=scene,
                        storyboard=storyboard,
                    )
                    mux_cmd = [
                        "ffmpeg",
                        "-y",
                        "-loglevel",
                        "error",
                        "-i",
                        str(video_target),
                        "-i",
                        str(wav_target),
                        "-c:v",
                        "copy",
                        "-c:a",
                        "aac",
                        "-b:a",
                        "192k",
                        "-ar",
                        "48000",
                        "-shortest",
                        str(out_path),
                    ]
                    subprocess.run(mux_cmd, check=True)
            finally:
                if with_audio:
                    video_target.unlink(missing_ok=True)
                    wav_target.unlink(missing_ok=True)
    finally:
        Path(props_path).unlink(missing_ok=True)

    print(f"Rendered output saved to: {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
