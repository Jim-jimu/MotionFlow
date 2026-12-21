"""CLI utilities for MotionFlow DSL conversion, validation, and proportional duration scaling.

Examples:
  python3 -m dsl.cli to-dsl data/samples/city_commute_draft.json
  python3 -m dsl.cli validate data/samples/city_commute_draft.json
  python3 -m dsl.cli scale data/samples/city_commute_draft.json --frames 120 -o /tmp/city_4s.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .kinematics import scale_scene_duration
from .parser import format_mfdsl, parse_mfdsl
from .schema import SceneSpec
from .validator import validate_mfdsl, validate_scene


def _load_scene_or_dsl(path_str: str, slots_json: str | None = None) -> tuple[SceneSpec | None, str | None]:
    p = Path(path_str)
    raw = p.read_text(encoding="utf-8").strip()
    slots = json.loads(slots_json) if slots_json else {}
    if p.suffix.lower() == ".json" or raw.startswith("{"):
        data = json.loads(raw)
        return SceneSpec.from_dict(data), None
    return None, raw


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="MotionFlow DSL v0.1 CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_to_dsl = sub.add_parser("to-dsl", help="Convert Scene JSON file to canonical MF-DSL v0.1")
    p_to_dsl.add_argument("input", help="Path to Scene JSON file")

    p_to_json = sub.add_parser("to-json", help="Convert MF-DSL file or string to Scene JSON")
    p_to_json.add_argument("input", help="Path to .mfdsl file or inline MF-DSL string")
    p_to_json.add_argument("--slots", default="{}", help='JSON dict of decoupled slots, e.g. \'{"t1":"HELLO"}\'')
    p_to_json.add_argument("-o", "--output", help="Optional output JSON path")

    p_val = sub.add_parser("validate", help="Validate a Scene JSON or MF-DSL file")
    p_val.add_argument("input", help="Path to Scene JSON or .mfdsl file")
    p_val.add_argument("--slots", default=None, help="Optional JSON dict of slots when validating .mfdsl")

    p_scale = sub.add_parser("scale", help="Apply proportional time-scaling baseline to a scene")
    p_scale.add_argument("input", help="Path to Scene JSON file")
    p_scale.add_argument("--frames", type=int, required=True, help="New total frame count (e.g. 120 for 4s@30fps)")
    p_scale.add_argument("-o", "--output", help="Optional output JSON path")

    args = parser.parse_args(argv)

    if args.cmd == "to-dsl":
        data = json.loads(Path(args.input).read_text(encoding="utf-8"))
        scene = SceneSpec.from_dict(data)
        print(format_mfdsl(scene))
        return 0

    if args.cmd == "to-json":
        p = Path(args.input)
        dsl_text = p.read_text(encoding="utf-8") if p.exists() else args.input
        slots = json.loads(args.slots)
        scene = parse_mfdsl(dsl_text, slots=slots)
        rendered = json.dumps(scene.to_dict(), indent=2, ensure_ascii=False)
        if args.output:
            Path(args.output).write_text(rendered + "\n", encoding="utf-8")
        else:
            print(rendered)
        return 0

    if args.cmd == "validate":
        scene, raw_dsl = _load_scene_or_dsl(args.input, args.slots)
        if scene is not None:
            report = validate_scene(scene)
        else:
            slots = json.loads(args.slots) if args.slots else {}
            _, report = validate_mfdsl(raw_dsl or "", slots=slots)
        print(json.dumps(report.to_dict(), indent=2, ensure_ascii=False))
        return 0 if report.valid else 1

    if args.cmd == "scale":
        data = json.loads(Path(args.input).read_text(encoding="utf-8"))
        scene = SceneSpec.from_dict(data)
        scaled = scale_scene_duration(scene, args.frames)
        out_json = json.dumps(scaled.to_dict(), indent=2, ensure_ascii=False)
        if args.output:
            Path(args.output).write_text(out_json + "\n", encoding="utf-8")
        report = validate_scene(scaled)
        print(
            json.dumps(
                {
                    "mfdsl": format_mfdsl(scaled),
                    "scene": scaled.to_dict(),
                    "validation": report.to_dict(),
                },
                indent=2,
                ensure_ascii=False,
            )
        )
        return 0 if report.valid else 1

    return 1


if __name__ == "__main__":
    sys.exit(main())
