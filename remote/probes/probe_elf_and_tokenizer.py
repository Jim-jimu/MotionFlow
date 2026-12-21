"""Ephemeral Colab probe for MotionFlow:
1. Inspects allocated Colab VM hardware (GPU model, VRAM, disk, PyTorch/CUDA).
2. Clones `lillian039/ELF` (all branches: main, pytorch_elf, distillation, etc.)
   and extracts file trees, tokenizer references, checkpoint links, and README notes.
3. Runs round-trip encode->decode & token-length benchmarks on ELF's actual tokenizer(s)
   across candidate MotionFlow DSL formats (JSON, Restricted JSX, Semicolon KV-DSL, S-Expr)
   and critical characters/slots (braces, brackets, newlines, hex colors, numbers, Chinese).

Progress logs go to stderr; final structured report is printed as pure JSON on stdout.
"""

from __future__ import annotations

import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")


def log(msg: str) -> None:
    print(f"[probe] {msg}", file=sys.stderr, flush=True)


def run_cmd(cmd: list[str], cwd: str | Path | None = None) -> str:
    res = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        text=True,
        capture_output=True,
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(f"Command {' '.join(cmd)} failed ({res.returncode}): {res.stderr.strip()}")
    return res.stdout


def collect_hardware() -> dict:
    log("Collecting Colab VM hardware info...")
    info: dict = {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "cpu_count": os.cpu_count(),
    }
    target_dir = "/content" if Path("/content").exists() else "/"
    total, used, free = shutil.disk_usage(target_dir)
    info["disk_gb"] = {
        "mount": target_dir,
        "total": round(total / (1024**3), 2),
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
                "compute_capability": f"{props.major}.{props.minor}",
            }
    except Exception as exc:
        info["torch_error"] = str(exc)

    return info


def inspect_elf_repo(work_dir: Path) -> dict:
    repo_dir = work_dir / "ELF"
    log("Cloning https://github.com/lillian039/ELF.git (all branches, shallow)...")
    run_cmd(
        [
            "git",
            "clone",
            "--depth",
            "1",
            "--no-single-branch",
            "https://github.com/lillian039/ELF.git",
            str(repo_dir),
        ]
    )

    refs_raw = run_cmd(
        [
            "git",
            "for-each-ref",
            "--format=%(refname:short)|%(objectname:short)|%(committerdate:short)|%(subject)",
            "refs/remotes/origin",
        ],
        cwd=repo_dir,
    )
    branches = []
    for line in refs_raw.splitlines():
        if not line.strip() or line.startswith("origin/HEAD|"):
            continue
        parts = line.split("|", 3)
        if len(parts) == 4:
            ref, sha, date, subj = parts
            branches.append(
                {
                    "branch": ref.replace("origin/", "", 1),
                    "ref": ref,
                    "commit": sha,
                    "date": date,
                    "subject": subj,
                }
            )

    branch_details: dict[str, dict] = {}
    discovered_tokenizers: set[str] = set()

    tok_pattern = re.compile(
        r"""(?:from_pretrained|tokenizer_name|tokenizer|vocab)[^\n]{0,100}?['"]([A-Za-z0-9_.\-/]+)['"]""",
        re.IGNORECASE,
    )
    url_pattern = re.compile(r"""https?://[^\s)'">]+""")

    for b in branches:
        bname = b["branch"]
        ref = b["ref"]
        log(f"Inspecting branch {bname} ({b['commit']})...")
        files = [
            f.strip()
            for f in run_cmd(["git", "ls-tree", "-r", "--name-only", ref], cwd=repo_dir).splitlines()
            if f.strip()
        ]

        readme_excerpt = ""
        for cand in ("README.md", "readme.md"):
            if cand in files:
                readme_text = run_cmd(["git", "show", f"{ref}:{cand}"], cwd=repo_dir)
                readme_excerpt = readme_text[:3500]
                break

        tokenizer_hits: list[dict] = []
        url_hits: set[str] = set()
        cond_hits: list[str] = []

        for fpath in files:
            if not fpath.endswith((".py", ".yaml", ".yml", ".json", ".sh", ".md", ".toml", ".txt")):
                continue
            try:
                content = run_cmd(["git", "show", f"{ref}:{fpath}"], cwd=repo_dir)
            except Exception:
                continue

            for u in url_pattern.findall(content):
                if any(
                    k in u.lower()
                    for k in ("huggingface.co", "hf.co", "drive.google", "storage.googleapis", "zenodo", " release", "ckpt", "checkpoint")
                ):
                    url_hits.add(u.rstrip(".,;"))

            for idx, line in enumerate(content.splitlines(), start=1):
                low = line.lower()
                if any(k in low for k in ("autotokenizer", "t5tokenizer", "sentencepiece", "tokenizer", "from_pretrained")):
                    if len(tokenizer_hits) < 35:
                        tokenizer_hits.append({"file": fpath, "line": idx, "code": line.strip()[:180]})
                    for m in tok_pattern.findall(line):
                        if any(
                             valid in m.lower()
                            for valid in ("t5", "gpt", "llama", "bert", "roberta", "qwen", "gemma", "flan", "bart", "mistral")
                        ):
                            discovered_tokenizers.add(m)
                if any(k in low for k in ("prefix", "conditional", "seq2seq", "cond_mask", "prompt")):
                    if fpath.endswith(".py") and len(cond_hits) < 25:
                        cond_hits.append(f"{fpath}:{idx}: {line.strip()[:160]}")

        branch_details[bname] = {
            "commit": b["commit"],
            "date": b["date"],
            "subject": b["subject"],
            "file_count": len(files),
            "files": files[:120],
            "readme_excerpt": readme_excerpt,
            "checkpoint_or_hub_urls": sorted(url_hits),
            "tokenizer_code_hits": tokenizer_hits,
            "conditional_code_hits": cond_hits,
        }

    return {
        "branches": branches,
        "discovered_tokenizer_ids": sorted(discovered_tokenizers),
        "branch_details": branch_details,
    }


def ensure_tokenizer_deps() -> None:
    try:
        import sentencepiece  # noqa: F401
        import transformers  # noqa: F401
    except ImportError:
        log("Installing transformers & sentencepiece...")
        subprocess.run(
            [sys.executable, "-m", "pip", "install", "-q", "transformers", "sentencepiece"],
            check=True,
        )


def build_dsl_candidates() -> dict[str, dict[str, str]]:
    city_obj = {
        "fps": 30,
        "frames": 180,
        "size": [1920, 1080],
        "safe": 0.05,
        "palette": ["#081F47", "#408AEF", "#B6F7FF", "#FFFFFF"],
        "slots": {"t1": "MOVE WITH THE CITY"},
        "layers": [
            {"id": "city", "kind": "skyline", "show": [0, 180], "fade": [0, 18], "color": 1},
            {
                "id": "title",
                "kind": "text",
                "slot": "t1",
                "show": [18, 180],
                "fade": [18, 42],
                "center": [0.5, 0.25],
                "fontPx": 86,
                "color": 3,
            },
            {
                "id": "train",
                "kind": "train",
                "show": [42, 180],
                "path": [[-0.18, 0.75], [1.18, 0.75]],
                "allowEdge": True,
                "color": 2,
            },
        ],
        "checks": {"minReadableFrames": 60, "noOverlap": [["title", "train"]]},
    }

    # 3-layer City Commute scene across 5 candidate syntaxes (slots decoupled in condition!)
    city_candidates = {
        "json_minified": json.dumps(city_obj, separators=(",", ":")),
        "json_pretty": json.dumps(city_obj, indent=2),
        "jsx_restricted": (
            '<Scene id="s1" theme="commute" style="clean" duration={6} fps={30}>\n'
            '  <Layout width={1920} height={1080} safe={0.05} />\n'
            '  <Palette c0="#081F47" c1="#408AEF" c2="#B6F7FF" c3="#FFFFFF" />\n'
            '  <Skyline id="city" show={[0, 180]} fade={[0, 18]} color="c1" />\n'
            '  <Text id="title" slot="t1" size={86} color="c3" pos={[0.5, 0.25]} show={[18, 180]} fade={[18, 42]} />\n'
            '  <Train id="train" show={[42, 180]} from={[-0.18, 0.75]} to={[1.18, 0.75]} allowEdge={true} color="c2" />\n'
            '  <Checks minReadable={60} noOverlap={[["title", "train"]]} />\n'
            "</Scene>"
        ),
        "mfdsl_newline_kv": (
            "scene fps=30 frames=180 size=1920x1080 safe=0.05\n"
            "palette #081F47 #408AEF #B6F7FF #FFFFFF\n"
            "layer city kind=skyline show=0..180 fade=0..18 color=1\n"
            "layer title kind=text slot=t1 show=18..180 fade=18..42 pos=0.50,0.25 px=86 color=3\n"
            "layer train kind=train show=42..180 move=-0.18,0.75:1.18,0.75 edge=1 color=2\n"
            "check readable=60 no_overlap=title/train"
        ),
        "mfdsl_semicolon_kv": (
            "scene fps=30 frames=180 size=1920x1080 safe=0.05; "
            "palette #081F47 #408AEF #B6F7FF #FFFFFF; "
            "layer city kind=skyline show=0..180 fade=0..18 color=1; "
            "layer title kind=text slot=t1 show=18..180 fade=18..42 pos=0.50,0.25 px=86 color=3; "
            "layer train kind=train show=42..180 move=-0.18,0.75:1.18,0.75 edge=1 color=2; "
            "check readable=60 no_overlap=title/train;"
        ),
        "sexpr_paren": (
            "(scene (fps 30) (frames 180) (size 1920 1080) (safe 0.05) "
            "(palette #081F47 #408AEF #B6F7FF #FFFFFF) "
            "(layer city skyline (show 0 180) (fade 0 18) (color 1)) "
            "(layer title text (slot t1) (show 18 180) (fade 18 42) (pos 0.50 0.25) (px 86) (color 3)) "
            "(layer train train (show 42 180) (move -0.18 0.75 1.18 0.75) (edge 1) (color 2)) "
            "(check (readable 60) (no_overlap title train)))"
        ),
    }

    # Rich 6-layer MG scene (with background, card, title, subtitle, badge, train + spring + keyframes)
    # to measure realistic upper-bound token count against the 150-350 token target!
    rich_semicolon = (
        "scene fps=30 frames=180 size=1920x1080 safe=0.05 theme=commute style=clean; "
        "palette #081F47 #408AEF #B6F7FF #FFFFFF #102A5C; "
        "layer bg kind=gradient show=0..180 color=0 accent=4; "
        "layer city kind=skyline show=0..180 fade=0..18 pos=0.50,0.62 scale=1.00 color=1; "
        "layer card kind=rect show=12..180 pos=0.50,0.28 size=0.62,0.26 radius=16 color=4 alpha=0.85; "
        "layer title kind=text slot=t1 show=18..180 fade=18..36 pos=0.50,0.24 px=84 color=3; "
        "layer sub kind=text slot=t2 show=26..180 fade=26..44 pos=0.50,0.34 px=36 color=2; "
        "layer badge kind=pill slot=t3 show=34..180 pos=0.82,0.14 size=0.18,0.07 color=1 text_color=3; "
        "layer train kind=train show=42..180 move=-0.18,0.78:1.18,0.78 edge=1 color=2; "
        "spring target=card prop=scale from=0.85 to=1.00 at=12 stiff=140 damp=18 mass=1.0; "
        "spring target=badge prop=y from=0.08 to=0.14 at=34 stiff=180 damp=16 mass=1.0; "
        "keyframe target=title prop=opacity frames=18,36,162,180 values=0.0,1.0,1.0,0.95; "
        "check readable=60 no_overlap=title/train,sub/train,title/sub,title/badge;"
    )

    rich_sexpr = (
        "(scene (fps 30) (frames 180) (size 1920 1080) (safe 0.05) (theme commute) (style clean) "
        "(palette #081F47 #408AEF #B6F7FF #FFFFFF #102A5C) "
        "(layer bg gradient (show 0 180) (color 0) (accent 4)) "
        "(layer city skyline (show 0 180) (fade 0 18) (pos 0.50 0.62) (scale 1.00) (color 1)) "
        "(layer card rect (show 12 180) (pos 0.50 0.28) (size 0.62 0.26) (radius 16) (color 4) (alpha 0.85)) "
        "(layer title text (slot t1) (show 18 180) (fade 18 36) (pos 0.50 0.24) (px 84) (color 3)) "
        "(layer sub text (slot t2) (show 26 180) (fade 26 44) (pos 0.50 0.34) (px 36) (color 2)) "
        "(layer badge pill (slot t3) (show 34 180) (pos 0.82 0.14) (size 0.18 0.07) (color 1) (text_color 3)) "
        "(layer train train (show 42 180) (move -0.18 0.78 1.18 0.78) (edge 1) (color 2)) "
        "(spring card scale 0.85 1.00 (at 12) (stiff 140) (damp 18) (mass 1.0)) "
        "(spring badge y 0.08 0.14 (at 34) (stiff 180) (damp 16) (mass 1.0)) "
        "(keyframe title opacity (frames 18 36 162 180) (values 0.0 1.0 1.0 0.95)) "
        "(check (readable 60) (no_overlap (title train) (sub train) (title sub) (title badge))))"
    )

    return {
        "city_3layer": city_candidates,
        "rich_6layer": {
            "mfdsl_semicolon_kv": rich_semicolon,
            "sexpr_paren": rich_sexpr,
        },
    }


def benchmark_tokenizer(tok_name: str) -> dict:
    from transformers import AutoTokenizer

    log(f"Loading tokenizer: {tok_name} ...")
    tok = AutoTokenizer.from_pretrained(tok_name)
    unk_id = tok.unk_token_id

    micro_samples = {
        "curly_braces": '{"a": 1}',
        "square_brackets": "show=[18, 180]",
        "parens": "(layer title text (show 18 180))",
        "angle_jsx": '<Text id="t1" size={72} />',
        "newline": "line1\nline2",
        "semicolon": "stmt1 a=1; stmt2 b=2;",
        "backslash_tilde_caret": r"\ ~ ^ ` |",
        "hex_and_neg_float": "color=#081F47 move=-0.18,0.75:1.18,0.75",
        "english_caps": "MOVE WITH THE CITY",
        "number_unit": "48h BATTERY LIFE",
        "chinese_title": "数智未来 城市通行",
    }

    def eval_str(s: str) -> dict:
        ids = tok.encode(s, add_special_tokens=True)
        tokens = tok.convert_ids_to_tokens(ids)
        unk_count = sum(1 for i in ids if unk_id is not None and i == unk_id)
        decoded = tok.decode(ids, skip_special_tokens=True)
        return {
            "token_count": len(ids),
            "unk_count": unk_count,
            "exact_match": decoded == s,
            "ws_normalized_match": " ".join(decoded.split()) == " ".join(s.split()),
            "decoded": decoded,
            "tokens_preview": tokens[:40],
        }

    micro_results = {k: eval_str(v) for k, v in micro_samples.items()}

    dsl_groups = build_dsl_candidates()
    dsl_results: dict[str, dict] = {}
    for group_name, group in dsl_groups.items():
        dsl_results[group_name] = {}
        for fmt_name, text in group.items():
            r = eval_str(text)
            # Keep report compact by storing preview of decoded output if long
            r["char_len"] = len(text)
            r["decoded_preview"] = r.pop("decoded")[:240]
            dsl_results[group_name][fmt_name] = r

    return {
        "tokenizer_name": tok_name,
        "vocab_size": tok.vocab_size,
        "unk_token": tok.unk_token,
        "unk_token_id": unk_id,
        "model_max_length": tok.model_max_length,
        "micro_probes": micro_results,
        "dsl_benchmarks": dsl_results,
    }


def main() -> None:
    ensure_tokenizer_deps()
    import transformers

    with tempfile.TemporaryDirectory(prefix="mf_elf_probe_") as tmp:
        work_dir = Path(tmp)
        hw = collect_hardware()
        hw["transformers"] = transformers.__version__
        elf_info = inspect_elf_repo(work_dir)

        # Always test t5-small + any additional HuggingFace tokenizers referenced in ELF code
        tokenizers_to_test = ["google-t5/t5-small"]
        for cand in elf_info["discovered_tokenizer_ids"]:
            if cand.lower() in ("t5-small", "google-t5/t5-small"):
                continue
            if "/" in cand or cand in ("gpt2", "t5-base", "bert-base-uncased", "roberta-base"):
                tokenizers_to_test.append(cand)

        tok_reports = []
        for tname in tokenizers_to_test[:4]:
            try:
                tok_reports.append(benchmark_tokenizer(tname))
            except Exception as exc:
                tok_reports.append({"tokenizer_name": tname, "error": str(exc)})

        final_report = {
            "hardware": hw,
            "elf_repository": elf_info,
            "tokenizer_benchmarks": tok_reports,
        }
        print(json.dumps(final_report, indent=2, ensure_ascii=False))
        log("Probe completed successfully.")


if __name__ == "__main__":
    main()
