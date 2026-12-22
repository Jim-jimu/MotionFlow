"""MF-DSL event-driven 120 BPM procedural FM synthesizer music & sound-effects engine.

Zero external audio samples, zero network calls. Generates sample-accurate 48kHz 16-bit
stereo WAV locked to the 120 BPM beat grid (15 frames = 0.5s per beat @ 30fps) and
synchronized to MF-DSL layer entrances, mechanical dials, timeline scrubbing, train
traversal, and storyboard transitions.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import wave
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from dsl import SceneSpec, StoryboardSpec, parse_mfdsl  # noqa: E402

SR = 48000
TAU = np.pi * 2.0

# 120 BPM 9th/13th jazz-minimalist chord progression (2.0s = 4 beats = 60 frames @ 30fps per bar)
CHORD_PROGRESSION: list[tuple[int, list[int]]] = [
    (38, [57, 61, 64, 66, 69]),
    (42, [57, 61, 64, 68]),
    (47, [57, 62, 66, 73]),
    (40, [56, 59, 62, 66, 71]),
    (38, [57, 61, 64, 66, 69]),
    (37, [56, 59, 64, 68]),
    (35, [54, 57, 61, 62, 66]),
    (38, [57, 61, 64, 66, 69]),
    (40, [56, 59, 62, 66, 71]),
    (33, [56, 59, 61, 64, 69]),
    (38, [57, 61, 64, 66, 69]),
    (42, [57, 61, 64, 68]),
    (40, [56, 59, 62, 66, 71]),
    (38, [57, 61, 64, 66, 69]),
    (33, [52, 56, 59, 61, 69]),
]

MOTIF_NOTES = [76, 81, 83, 88, 86, 81]


def midi_to_hz(note: float) -> float:
    return 440.0 * (2.0 ** ((note - 69.0) / 12.0))


def add_voice(
    y: np.ndarray,
    rng: np.random.Generator,
    start: float,
    dur: float,
    midi_note: float,
    amp: float,
    typ: str = "keys",
    pan: float | np.ndarray = 0.0,
) -> None:
    if dur <= 0.005 or start >= len(y) / SR:
        return
    a = max(0, round(SR * start))
    b = min(a + round(SR * dur), len(y))
    if a >= b:
        return

    t = np.arange(b - a, dtype=np.float64) / SR
    f = midi_to_hz(midi_note)
    p = TAU * f * t
    s = np.sin
    e = np.exp

    if typ == "keys":
        m = (
            s(p + 0.85 * e(-t * 7.0) * s(2.0 * p))
            + 0.37 * s(p * 1.0015 + 0.2)
            + 0.15 * s(3.0 * p) * e(-6.0 * t)
        )
        m *= (1.0 - e(-350.0 * t)) * e(-3.8 * t / dur)
    elif typ == "marimba":
        m = (
            s(p + 0.24 * s(3.0 * p))
            + 0.38 * s(3.993 * p) * e(-30.0 * t)
            + 0.14 * s(7.05 * p) * e(-55.0 * t)
        )
        m *= (1.0 - e(-1900.0 * t)) * e(-6.0 * t / dur)
    elif typ == "pad":
        env = np.sin(np.clip(np.pi * t / dur, 0.0, np.pi)) ** 1.4
        m = (s(p) + 0.7 * s(0.996 * p) + 0.35 * s(2.003 * p) + 0.24 * s(3.0 * p)) * env
    elif typ == "bass":
        m = (
            s(p + 0.28 * e(-15.0 * t) * s(p))
            + 0.22 * s(2.0 * p)
            + 0.15 * s(3.0 * p)
        )
        m *= (1.0 - e(-340.0 * t)) * e(-1.5 * t / dur)
    elif typ == "kick":
        m = s(TAU * (46.0 * t + 4.1 * (1.0 - e(-38.0 * t)))) * e(-10.0 * t)
    elif typ == "tick":
        m = (s(p) + 0.55 * s(p * 1.56) + rng.normal(size=len(t)) * 0.5) * e(-95.0 * t)
    elif typ in ("hiss", "clap", "air"):
        v = rng.normal(size=len(t))
        diff_v = np.diff(v, prepend=0.0)
        if typ == "hiss":
            m = diff_v * e(-8.0 * t / dur)
        elif typ == "clap":
            burst = sum(
                (t > k) * e(-31.0 * np.maximum(0.0, t - k))
                for k in (0.0, 0.009, 0.018)
            )
            m = (
                0.6 * np.convolve(v, np.ones(7) / 3.0, "same")
                + 0.18 * diff_v
                + 0.34 * s(TAU * 177.0 * t)
            ) * burst
        else:  # air
            env = np.sin(np.clip(np.pi * t / dur, 0.0, np.pi)) ** 2
            m = (np.convolve(v, np.ones(32) / 5.7, "same") + 0.15 * v) * env
            if isinstance(pan, (int, float)) and pan == 0.0:
                pan = np.linspace(-0.8, 0.8, len(t))
    elif typ == "reed":
        m = (s(p + 0.025 * s(27.0 * t)) + 0.25 * s(p * 3.0)) * (1.0 - e(-80.0 * t)) * e(-3.0 * t / dur)
    else:
        return

    m *= np.clip((dur - t) * 115.0, 0.0, 1.0) * amp
    pan_arr = np.clip(pan, -0.98, 0.98)
    y[a:b, 0] += m * np.sqrt((1.0 - pan_arr) * 0.5)
    y[a:b, 1] += m * np.sqrt((1.0 + pan_arr) * 0.5)


def _add_scene_sfx(
    y: np.ndarray,
    rng: np.random.Generator,
    scene: SceneSpec,
    offset_sec: float,
    drum_mute_windows: list[tuple[float, float]],
) -> None:
    fps = max(1, scene.fps)
    for idx, layer in enumerate(scene.layers):
        t0 = offset_sec + layer.show[0] / fps
        t1 = offset_sec + layer.show[1] / fps
        span = max(0.1, t1 - t0)

        # Layer entrance crystalline accent for editorial / UI blocks
        if layer.show[0] > 0 and layer.kind in {
            "poster_title",
            "text",
            "title_card",
            "stat_card",
            "metric",
            "track_lanes",
            "viewfinder",
            "bento_grid",
            "onda_chart",
        }:
            note = MOTIF_NOTES[idx % len(MOTIF_NOTES)]
            add_voice(y, rng, t0, 0.11, note, 0.075, "tick", 0.35 * ((-1) ** idx))

        # Typing / multi-line poster title subtle mechanical keystrokes
        if layer.kind == "poster_title" and layer.shape == "rounded":
            for k in range(5):
                tk = t0 + 0.18 + k * 0.11
                if tk < t1 - 0.1:
                    add_voice(y, rng, tk, 0.06, 78 + (k * 3) % 9, 0.088, "tick", -0.25)

        # Mechanical 60-tick stopwatch dial: mute kick drum for dramatic tension + 0.5s clock ticks + flip chime
        if layer.kind == "stopwatch_dial":
            drum_mute_windows.append((t0, t1))
            tick_t = t0
            while tick_t < t1 - 0.15:
                add_voice(y, rng, tick_t, 0.08, 79 + int(tick_t * 4) % 7, 0.112, "tick", 0.22)
                tick_t += 0.5
            flip_t = min(t1 - 0.2, t0 + 0.88)
            for j, n in enumerate((81, 88)):
                add_voice(y, rng, flip_t + j * 0.095, 0.72, n, 0.105, "marimba", 0.35 - j * 0.7)

        # Interactive timeline editor: scrubber ticks + confirmation chimes
        if layer.kind == "timeline_editor":
            drag_s = t0 + min(1.1, span * 0.24)
            drag_e = t0 + min(span - 0.5, max(1.9, span * 0.72))
            tk = drag_s
            while tk <= drag_e:
                add_voice(y, rng, tk, 0.075, 77 + int(6 * tk) % 11, 0.098, "tick", 0.0)
                tk += 0.5
            for anchor in (drag_s, drag_e):
                for j, n in enumerate((81, 88)):
                    add_voice(y, rng, anchor + j * 0.095, 0.78, n, 0.108, "marimba", 0.36 - j * 0.72)

        # Filmstrip constraint verification chimes
        if layer.kind == "filmstrip_stats":
            for k_off in (0.45, 0.95, 1.75):
                if t0 + k_off < t1 - 0.2:
                    for j, n in enumerate((81, 88)):
                        add_voice(
                            y,
                            rng,
                            t0 + k_off + j * 0.095,
                            0.82,
                            n,
                            0.11,
                            "marimba",
                            0.37 - j * 0.74,
                        )

        # Bullet train traversal: stereo aerodynamic air pass + rhythmic rail-joint double clicks
        if layer.kind == "train":
            add_voice(y, rng, t0, min(span, 3.4), 0, 0.096, "air")
            rail_t = t0 + 0.12
            while rail_t < t1 - 0.15:
                prog = (rail_t - t0) / span
                pan_pos = float(-0.62 + 1.24 * max(0.0, min(1.0, prog)))
                for d in (0.0, 0.081):
                    add_voice(y, rng, rail_t + d, 0.11, 59, 0.076, "tick", pan_pos)
                rail_t += 0.25


def synthesize_score_wav(
    out_wav: Path | str,
    scene: SceneSpec | None = None,
    storyboard: StoryboardSpec | None = None,
    seed: int = 173,
) -> Path:
    """Synthesizes a 48kHz 16-bit stereo WAV score matched to `scene` or `storyboard`."""
    if scene is None and storyboard is None:
        raise ValueError("Provide either scene or storyboard")

    if storyboard is not None:
        dur_sec = storyboard.total_frames / max(1, storyboard.fps)
    else:
        assert scene is not None
        dur_sec = scene.frames / max(1, scene.fps)

    total_samples = max(SR // 2, round(SR * dur_sec))
    y = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(seed)

    drum_mute_windows: list[tuple[float, float]] = []

    # 1. Layer & transition SFX cues from MF-DSL AST
    if storyboard is not None:
        fps = max(1, storyboard.fps)
        cursor_frames = 0
        for idx, shot in enumerate(storyboard.shots):
            is_last = idx == len(storyboard.shots) - 1
            shot_offset_sec = cursor_frames / fps
            _add_scene_sfx(y, rng, shot.scene, shot_offset_sec, drum_mute_windows)

            t_frames = shot.effective_transition_frames(is_last=is_last)
            if not is_last and shot.transition != "none":
                cut_sec = (cursor_frames + shot.scene.frames - t_frames * 0.5) / fps
                add_voice(y, rng, max(0.0, cut_sec - 0.28), 0.58, 0, 0.072, "air")
            cursor_frames += shot.scene.frames - t_frames
    else:
        assert scene is not None
        _add_scene_sfx(y, rng, scene, 0.0, drum_mute_windows)

    def is_drum_muted(t_sec: float) -> bool:
        if dur_sec >= 12.0 and t_sec >= dur_sec - 1.5:
            return True
        for w0, w1 in drum_mute_windows:
            if w0 <= t_sec < w1:
                return True
        return False

    # 2. 120 BPM Harmonic & Rhythmic Score (2.0s = 4 beats per bar)
    num_bars = math.ceil(dur_sec / 2.0)
    for bar in range(num_bars):
        bass_note, notes = CHORD_PROGRESSION[bar % len(CHORD_PROGRESSION)]
        t = 2.0 * bar
        is_final_bar = bar == num_bars - 1

        # Electric FM Rhodes keys & warm stereo synth pad
        for j, n in enumerate(notes):
            add_voice(y, rng, t + 0.009 * j, 2.7, n, 0.068, "keys", -0.66 + j * 0.30)
            add_voice(y, rng, t, 2.35, n, 0.024, "pad", 0.66 - j * 0.30)
            if not is_final_bar and (bar % 5) not in (4,):
                add_voice(y, rng, t + 1.25 + 0.004 * j, 0.8, n, 0.041, "keys", 0.70 - j * 0.34)

        # Syncopated FM bassline
        for d, dur, octave in ((0.0, 0.69, 0), (0.75, 0.18, 12), (1.0, 0.40, 0), (1.625, 0.27, 7)):
            if d > 0 and is_final_bar and dur_sec >= 10.0:
                continue
            add_voice(y, rng, t + d, dur, bass_note + octave, 0.235, "bass", 0.0)

        # 120 BPM four-on-the-floor kick, backbeat clap & off-beat hi-hat
        for j in range(4):
            a = t + j * 0.5
            if a >= dur_sec - 0.12 or is_drum_muted(a):
                continue
            add_voice(y, rng, a, 0.52, 50, 0.42, "kick", 0.0)
            if j % 2 == 1:
                add_voice(y, rng, a, 0.20, 0, 0.082, "clap", -0.13)
            add_voice(y, rng, a + 0.25, 0.15, 0, 0.041, "hiss", 0.31)
            if a > 2.0 or dur_sec <= 8.0:
                add_voice(y, rng, a + 0.14, 0.034, 0, 0.021, "hiss", -0.54)
                add_voice(y, rng, a + 0.39, 0.09, 0, 0.018, "hiss", -0.49)

        # Syncopated marimba motif
        for j, d in enumerate((0.0, 0.375, 0.75, 1.25, 1.5, 1.875)):
            if t + d >= dur_sec - 0.08:
                continue
            if is_final_bar and dur_sec >= 12.0 and j > 1:
                continue
            if bar % 3 == 0:
                n = MOTIF_NOTES[j]
            else:
                pick = (1, 3, 4, 2, 3, 0)[j]
                n = notes[min(pick, len(notes) - 1)] + 12
            add_voice(
                y,
                rng,
                t + d,
                0.56,
                n,
                0.108 if j < 4 else 0.076,
                "marimba",
                0.39 * ((-1) ** j),
            )
            if bar % 3 == 1:
                add_voice(y, rng, t + d, 0.44, n - 12, 0.078, "keys", -0.32 * ((-1) ** j))

    # 3. Studio ping-pong eighth-note stereo delay + smooth tail fade + warm tanh soft-clip
    for i, delay_sec in enumerate((0.1875, 0.375, 0.5625, 0.75)):
        n_delay = int(SR * delay_sec)
        if n_delay < len(y):
            y[n_delay:] += y[:-n_delay, ::-1] * (0.088 / (i + 1))

    fade_samples = min(12000, len(y) // 5)
    if fade_samples > 0:
        y[-fade_samples:] *= np.linspace(1.0, 0.0, fade_samples)[:, None]

    mastered = np.tanh(y * 1.4)
    out_path = Path(out_wav).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_path), "wb") as wf:
        wf.setparams((2, 2, SR, 0, "NONE", "none"))
        wf.writeframes((mastered * 30000.0).astype("<i2").tobytes())

    return out_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate 48kHz stereo 120 BPM WAV score from MF-DSL/JSON")
    parser.add_argument("input", help="Path to .mfdsl or .json scene/storyboard")
    parser.add_argument("--out", required=True, help="Output .wav path")
    parser.add_argument("--seed", type=int, default=173, help="Deterministic RNG seed")
    args = parser.parse_args()

    in_path = Path(args.input).resolve()
    raw = in_path.read_text(encoding="utf-8").strip()
    if in_path.suffix.lower() == ".json" or raw.startswith("{"):
        data = json.loads(raw)
        if "shots" in data:
            sb = StoryboardSpec.from_dict(data)
            out = synthesize_score_wav(args.out, storyboard=sb, seed=args.seed)
        else:
            sc = SceneSpec.from_dict(data)
            out = synthesize_score_wav(args.out, scene=sc, seed=args.seed)
    else:
        sc = parse_mfdsl(raw)
        out = synthesize_score_wav(args.out, scene=sc, seed=args.seed)

    print(f"Synthesized 48kHz stereo score to: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
