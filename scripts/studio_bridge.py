"""Optional local HTTP bridge for MotionFlow Studio (`http://127.0.0.1:8787`).

MotionFlow Studio works 100% standalone without this server. Running this bridge unlocks:
1. Live status & latest Colab GPU benchmark metrics (`results/experiments/v2_benchmark/eval_summary.json`).
2. Python `dsl.validate_mfdsl` + `model.project_mfdsl_constraints` verification.
3. Live local `ELF-B` (`checkpoints/best_elf_mfdsl_ema_fp16.pt`) inference when PyTorch is installed.
4. One-click `1920x1080@30fps` MP4 + 120 BPM procedural stereo score rendering via `scripts/render_mfdsl.py`.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import SceneSpec, format_mfdsl, parse_mfdsl, scale_scene_duration, validate_mfdsl, validate_scene  # noqa: E402
from model.projection import project_mfdsl_constraints  # noqa: E402

CKPT_CANDIDATES = (
    REPO_ROOT / "checkpoints" / "best_elf_mfdsl_v5_ema_fp16.pt",
    REPO_ROOT / "checkpoints" / "best_elf_mfdsl_v4_ema_fp16.pt",
    REPO_ROOT / "checkpoints" / "best_elf_mfdsl_ema_fp16.pt",
)
EVAL_CANDIDATES = (
    REPO_ROOT / "results" / "experiments" / "v5_benchmark" / "eval_summary.json",
    REPO_ROOT / "results" / "experiments" / "v4_benchmark" / "eval_summary.json",
)
MANIFEST_PATH = REPO_ROOT / "data" / "datasets" / "manifest.json"


def _resolve_ckpt_path() -> Path:
    for p in CKPT_CANDIDATES:
        if p.exists():
            return p
    return CKPT_CANDIDATES[0]


def _resolve_eval_summary_path() -> Path:
    for p in EVAL_CANDIDATES:
        if p.exists():
            return p
    return EVAL_CANDIDATES[0]


def _has_torch() -> bool:
    try:
        import torch  # noqa: F401
        return True
    except ImportError:
        return False


class StudioBridgeHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: Dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send_json(200, {"ok": True})

    def do_GET(self) -> None:  # noqa: N802
        if self.path.startswith("/api/status"):
            ckpt_path = _resolve_ckpt_path()
            eval_path = _resolve_eval_summary_path()
            eval_summary = (
                json.loads(eval_path.read_text(encoding="utf-8"))
                if eval_path.exists()
                else None
            )
            manifest = (
                json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
                if MANIFEST_PATH.exists()
                else None
            )
            self._send_json(
                200,
                {
                    "bridgeOnline": True,
                    "elfCheckpointReady": ckpt_path.exists(),
                    "elfCheckpointName": ckpt_path.name if ckpt_path.exists() else None,
                    "elfCheckpointMb": round(ckpt_path.stat().st_size / (1024 ** 2), 1) if ckpt_path.exists() else 0.0,
                    "torchAvailable": _has_torch(),
                    "evalSummary": eval_summary,
                    "datasetManifest": manifest,
                },
            )
            return
        self._send_json(404, {"error": f"Unknown endpoint {self.path}"})

    def do_POST(self) -> None:  # noqa: N802
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}

        if self.path.startswith("/api/validate"):
            dsl_text = str(body.get("mfdsl", ""))
            slots = dict(body.get("slots") or {})
            repair = bool(body.get("repair", False))
            target_frames = body.get("targetFrames")
            if repair:
                dsl_text = project_mfdsl_constraints(
                    dsl_text,
                    slots=slots,
                    required_slots=set(slots.keys()),
                    target_frames=int(target_frames) if target_frames else None,
                )
            sc, rep = validate_mfdsl(dsl_text, slots=slots, required_slots=set(slots.keys()))
            self._send_json(
                200,
                {
                    "mfdsl": dsl_text,
                    "scene": sc.to_dict() if sc is not None else None,
                    "report": rep.to_dict(),
                },
            )
            return

        if self.path.startswith("/api/compress"):
            scene = SceneSpec.from_dict(body["scene"])
            target_frames = int(body.get("targetFrames", 120))
            naive = scale_scene_duration(scene, target_frames)
            naive_rep = validate_scene(naive, required_slots=set(scene.slots.keys()))
            repaired_dsl = project_mfdsl_constraints(
                format_mfdsl(naive),
                slots=scene.slots,
                required_slots=set(scene.slots.keys()),
                target_frames=target_frames,
            )
            repaired_sc = parse_mfdsl(repaired_dsl, slots=scene.slots)
            repaired_rep = validate_scene(repaired_sc, required_slots=set(scene.slots.keys()))
            self._send_json(
                200,
                {
                    "naiveScene": naive.to_dict(),
                    "naiveMfdsl": format_mfdsl(naive),
                    "naiveReport": naive_rep.to_dict(),
                    "guidedScene": repaired_sc.to_dict(),
                    "guidedMfdsl": repaired_dsl,
                    "guidedReport": repaired_rep.to_dict(),
                },
            )
            return

        if self.path.startswith("/api/export-mp4"):
            payload = body.get("scene") or body.get("storyboard")
            out_name = str(body.get("filename", "studio_export.mp4"))
            safe_name = Path(out_name).name
            if not safe_name.endswith(".mp4"):
                safe_name += ".mp4"
            out_path = REPO_ROOT / "results" / "renders" / safe_name
            with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tf:
                json.dump(payload, tf, ensure_ascii=False)
                tmp_json = tf.name
            res = subprocess.run(
                [sys.executable, str(REPO_ROOT / "scripts" / "render_mfdsl.py"), tmp_json, "--out", str(out_path)],
                capture_output=True,
                text=True,
            )
            Path(tmp_json).unlink(missing_ok=True)
            if res.returncode != 0:
                self._send_json(500, {"ok": False, "error": res.stderr[-800:] or res.stdout[-800:]})
            else:
                self._send_json(200, {"ok": True, "outputPath": str(out_path)})
            return

        self._send_json(404, {"error": f"Unknown POST endpoint {self.path}"})


def main() -> int:
    parser = argparse.ArgumentParser(description="MotionFlow Studio local Python bridge")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()

    srv = ThreadingHTTPServer((args.host, args.port), StudioBridgeHandler)
    print(f"[studio-bridge] Listening on http://{args.host}:{args.port}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
