"""Idempotent Colab VM bootstrap & hardware sanity check for MotionFlow.

Usage:
  - Inside an active session: `colab exec -s mf -f remote/colab_bootstrap.py`
  - One-shot check:          `colab run --gpu T4 remote/colab_bootstrap.py`
"""

from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path


def collect_vm_info() -> dict:
    info: dict = {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "cwd": os.getcwd(),
        "cpu_count": os.cpu_count(),
    }

    total, used, free = shutil.disk_usage("/content" if Path("/content").exists() else "/")
    info["disk_gb"] = {
        "total": round(total / (1024**3), 2),
        "used": round(used / (1024**3), 2),
        "free": round(free / (1024**3), 2),
    }

    try:
        import torch

        info["torch"] = torch.__version__
        info["cuda_available"] = torch.cuda.is_available()
        if torch.cuda.is_available():
            props = torch.cuda.get_device_properties(0)
            info["gpu"] = {
                "name": props.name,
                "vram_gb": round(props.total_memory / (1024**3), 2),
                "capability": f"{props.major}.{props.minor}",
            }
    except Exception as exc:  # pragma: no cover
        info["torch_error"] = str(exc)

    return info


def ensure_workspace_dirs() -> list[str]:
    base = Path("/content/motionflow") if Path("/content").exists() else Path("./.colab_scratch")
    subdirs = ["repos", "data", "outputs", "checkpoints"]
    created = []
    for sub in subdirs:
        p = base / sub
        p.mkdir(parents=True, exist_ok=True)
        created.append(str(p))
    return created


def main() -> None:
    dirs = ensure_workspace_dirs()
    report = {
        "status": "ready",
        "workspace_dirs": dirs,
        "vm": collect_vm_info(),
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
