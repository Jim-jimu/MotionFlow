"""MF-DSL event-driven 120 BPM multi-genre procedural synthesizer & foley engine.

Supports 6 orthogonal visual/musical genres out of the box (zero samples, zero network):
- `bauhaus`   (V11): Rhodes FM electric piano, marimba, syncopated bass, 120 BPM drum groove
- `swiss`     (L33): Motorik / minimal techno pulse, dry glockenspiel, letterpress/knife clacks
- `blueprint` (L36): Contrapuntal harpsichord & celesta canon, drafting pen scratch, escapement & stamp
- `keynote`   (L42): Phasing vibraphone, sub-sine pulse, liquid-glass taps, digit-scramble grains
- `riso`      (L28): Warm nylon guitar plucks, brushed shaker, L40 data-value sonification, stencil roller
- `ink`       (L19): Chinese pentatonic Guqin (古琴) plucks & slides, breathy Xiao (箫), brush air & seal thump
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
PENTATONIC_D = [50, 52, 54, 57, 59, 62, 64, 66, 69, 71, 74, 76, 78, 81]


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
        env = s(np.clip(np.pi * t / dur, 0.0, np.pi)) ** 1.4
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
    elif typ == "glock":
        # L33 Swiss crystalline dry glockenspiel bell
        m = (s(p) + 0.34 * s(2.756 * p) * e(-14.0 * t) + 0.14 * s(5.404 * p) * e(-32.0 * t)) * (
            1.0 - e(-2400.0 * t)
        ) * e(-7.5 * t / dur)
    elif typ == "clack":
        # L33 Letterpress / guillotine dry mechanical snap
        v = rng.normal(size=len(t))
        m = (0.7 * s(TAU * 1450.0 * t) * e(-140.0 * t) + 0.8 * v * e(-180.0 * t))
    elif typ == "harpsichord":
        # L36 Blueprint plucked metallic quill string
        m = (
            s(p)
            + 0.62 * s(2.0 * p) * e(-3.5 * t)
            + 0.44 * s(3.0 * p) * e(-5.5 * t)
            + 0.28 * s(4.0 * p) * e(-8.5 * t)
            + 0.18 * s(5.0 * p) * e(-12.0 * t)
        )
        quill = rng.normal(size=len(t)) * e(-220.0 * t) * 0.22
        m = (m * (1.0 - e(-1400.0 * t)) + quill) * e(-4.2 * t / dur)
    elif typ == "pen_scratch":
        # L36 2-6 kHz drafting technical pen scratching paper grain
        v = rng.normal(size=len(t))
        hp = np.diff(v, prepend=0.0)
        bp = np.convolve(hp, np.array([0.25, 0.5, 0.25]), "same")
        flutter = 0.65 + 0.35 * s(TAU * 19.0 * t)
        m = bp * flutter * (s(np.clip(np.pi * t / dur, 0.0, np.pi)) ** 0.8)
    elif typ == "stamp_thump":
        # L36 & L19 Rubber/Wooden seal stamp thump on desk
        body = s(TAU * (62.0 * t + 2.4 * (1.0 - e(-45.0 * t)))) * e(-16.0 * t)
        paper_slap = rng.normal(size=len(t)) * e(-75.0 * t) * 0.38
        m = body + paper_slap
    elif typ == "vibraphone":
        # L42 Keynote vibraphone with 5.5 Hz motor vane tremolo
        trem = 0.78 + 0.22 * s(TAU * 5.5 * t)
        m = (s(p + 0.32 * e(-12.0 * t) * s(4.0 * p)) + 0.22 * s(2.0 * p) * e(-9.0 * t)) * trem
        m *= (1.0 - e(-850.0 * t)) * e(-2.6 * t / dur)
    elif typ == "glass_tap":
        # L42 Liquid-glass felt tap + high harmonic shimmer
        m = (0.65 * s(p) * e(-22.0 * t) + 0.45 * s(p * 2.98) * e(-38.0 * t)) * (1.0 - e(-1800.0 * t))
    elif typ == "nylon_pluck":
        # L28 Risograph warm handmade nylon guitar pluck
        m = (
            s(p + 0.42 * e(-14.0 * t) * s(p))
            + 0.38 * s(2.0 * p) * e(-7.0 * t)
            + 0.16 * s(3.0 * p) * e(-13.0 * t)
        )
        m *= (1.0 - e(-620.0 * t)) * e(-4.4 * t / dur)
    elif typ == "plonk":
        # L40 Data sonification low-pass-gate plonk (FM index scales with pitch)
        fm_idx = np.clip((midi_note - 55.0) / 22.0, 0.15, 1.45)
        m = s(p + fm_idx * e(-18.0 * t) * s(2.0 * p)) + 0.25 * s(3.0 * p) * e(-24.0 * t)
        m *= (1.0 - e(-1500.0 * t)) * e(-6.5 * t / dur)
    elif typ == "riso_drum":
        # L28 Stencil duplicator "shhk" feed + "ka-chunk" latch
        v = rng.normal(size=len(t))
        shhk = np.convolve(v, np.ones(18) / 4.2, "same") * e(-12.0 * np.abs(t - 0.08))
        latch = ((t > 0.11) * s(TAU * 290.0 * np.maximum(0.0, t - 0.11)) * e(-65.0 * np.maximum(0.0, t - 0.11)))
        m = 0.48 * shhk + 0.72 * latch
    elif typ == "guqin":
        # L19 Chinese Guqin (古琴): silk-wood resonance + subtle 吟猱 pitch inflection
        glide = 0.14 * s(TAU * 4.6 * t) * e(-1.8 * t) * (1.0 - e(-6.0 * t))
        pg = p + glide
        m = (
            s(pg)
            + 0.56 * s(2.0 * pg) * e(-2.2 * t)
            + 0.34 * s(3.0 * pg) * e(-3.6 * t)
            + 0.20 * s(4.0 * pg) * e(-5.5 * t)
            + 0.11 * s(6.0 * pg) * e(-9.0 * t)
        )
        pluck_noise = np.convolve(rng.normal(size=len(t)), np.ones(9) / 3.0, "same") * e(-110.0 * t) * 0.18
        m = (m * (1.0 - e(-480.0 * t)) + pluck_noise) * e(-1.9 * t / dur)
    elif typ == "xiao":
        # L19 Breathy bamboo flute (箫)
        env = s(np.clip(np.pi * t / dur, 0.0, np.pi)) ** 1.6
        vib = 0.08 * s(TAU * 4.8 * t) * np.clip(t - 0.25, 0.0, 1.0)
        breath = np.convolve(rng.normal(size=len(t)), np.ones(24) / 6.0, "same") * 0.09
        m = (0.78 * s(p + vib) + 0.24 * s(3.0 * (p + vib)) + breath) * env
    elif typ == "brush_air":
        # L19 Bristle sweep on Xuan rice paper (soft band-passed grain, non-metallic)
        v = rng.normal(size=len(t))
        env = s(np.clip(np.pi * t / dur, 0.0, np.pi)) ** 1.5
        m = np.convolve(v, np.ones(40) / 7.5, "same") * env
        if isinstance(pan, (int, float)) and pan == 0.0:
            pan = np.linspace(-0.55, 0.55, len(t))
    elif typ == "ink_drip":
        # L19 Single water/ink drop "tink"
        m = s(TAU * (980.0 * t - 28.0 * t * t)) * e(-36.0 * t)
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
            env = s(np.clip(np.pi * t / dur, 0.0, np.pi)) ** 2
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


def _normalize_style(style_raw: str | None) -> str:
    if style_raw in ("swiss", "blueprint", "keynote", "riso", "ink", "bauhaus"):
        return style_raw
    if style_raw == "onda":
        return "keynote"
    return "bauhaus"


def _add_scene_sfx(
    y: np.ndarray,
    rng: np.random.Generator,
    scene: SceneSpec,
    offset_sec: float,
    drum_mute_windows: list[tuple[float, float]],
) -> None:
    fps = max(1, scene.fps)
    st = _normalize_style(scene.style or scene.atmo)

    for idx, layer in enumerate(scene.layers):
        t0 = offset_sec + layer.show[0] / fps
        t1 = offset_sec + layer.show[1] / fps
        span = max(0.1, t1 - t0)

        # Style-authentic entrance foley
        if st == "swiss":
            if layer.show[0] > 0:
                add_voice(y, rng, t0, 0.07, 84, 0.09, "clack", 0.3 * ((-1) ** idx))
                add_voice(y, rng, t0, 0.32, MOTIF_NOTES[idx % 6], 0.085, "glock", -0.3 * ((-1) ** idx))
        elif st == "blueprint":
            # Technical pen scratch during draw-on + APPROVED rubber stamp thump
            add_voice(y, rng, t0 + 0.08, min(0.58, span * 0.4), 72, 0.085, "pen_scratch", 0.22 * ((-1) ** idx))
            if layer.kind in ("viewfinder", "stopwatch_dial", "ring", "chart", "onda_chart"):
                stamp_t = t0 + span * 0.56
                add_voice(y, rng, stamp_t, 0.34, 48, 0.26, "stamp_thump", 0.15)
        elif st == "keynote":
            if layer.show[0] > 0:
                add_voice(y, rng, t0, 0.28, 76 + (idx * 2) % 12, 0.09, "glass_tap", 0.3 * ((-1) ** idx))
            if layer.kind in ("stat_card", "metric", "stopwatch_dial"):
                for g in range(6):
                    add_voice(y, rng, t0 + 0.08 + g * 0.085, 0.05, 81 + g, 0.055, "glass_tap", -0.25 + g * 0.1)
        elif st == "riso":
            if idx == 0:
                add_voice(y, rng, t0 + 0.02, 0.35, 60, 0.13, "riso_drum", -0.18)
            # L40 Data Sonification: map each data bar/mark value directly to a pentatonic plonk pitch!
            if layer.data and len(layer.data) >= 2:
                vmin, vmax = min(layer.data), max(layer.data)
                vspan = max(1e-3, vmax - vmin)
                for di, dv in enumerate(layer.data):
                    norm_v = (dv - vmin) / vspan
                    p_idx = min(len(PENTATONIC_D) - 1, 5 + round(norm_v * 7))
                    add_voice(
                        y,
                        rng,
                        t0 + 0.12 + di * 0.18,
                        0.46,
                        PENTATONIC_D[p_idx],
                        0.125,
                        "plonk",
                        -0.4 + di * (0.8 / max(1, len(layer.data) - 1)),
                    )
        elif st == "ink":
            drum_mute_windows.append((offset_sec, offset_sec + scene.frames / fps))
            add_voice(y, rng, t0 + 0.04, min(0.62, span * 0.42), 62, 0.092, "brush_air")
            if layer.kind in ("poster_title", "title_card", "viewfinder", "ring"):
                add_voice(y, rng, t0 + min(0.55, span * 0.48), 0.32, 48, 0.18, "stamp_thump", 0.22)
            elif layer.kind == "kinetic_flip":
                # Beat 2 red-brush strikethrough + Beat 3 vermilion thesis seal
                add_voice(y, rng, t0 + span * 0.34, min(0.48, span * 0.26), 66, 0.115, "brush_air", -0.25)
                add_voice(y, rng, t0 + span * 0.76, 0.34, 48, 0.22, "stamp_thump", 0.28)
            elif layer.kind == "process_flow":
                # Three sequential causal ink-bridge plucks + seal completion
                for bi, b_frac in enumerate((0.14, 0.44, 0.74)):
                    add_voice(
                        y,
                        rng,
                        t0 + span * b_frac,
                        0.75,
                        PENTATONIC_D[6 + bi * 2],
                        0.11,
                        "guqin",
                        -0.35 + bi * 0.35,
                    )
                add_voice(y, rng, t0 + span * 0.85, 0.30, 50, 0.17, "stamp_thump", 0.32)
            elif layer.kind == "layer_explode":
                # Scroll unrolling sweep + 3 staggered leader-line chimes
                add_voice(y, rng, t0 + span * 0.26, min(0.7, span * 0.34), 60, 0.105, "brush_air")
                for li, l_frac in enumerate((0.48, 0.63, 0.78)):
                    add_voice(y, rng, t0 + span * l_frac, 0.55, PENTATONIC_D[8 + li], 0.068, "glock", 0.3 * ((-1) ** li))
            elif layer.kind == "split_vs":
                # Divider brush sweep + final verdict seal stamp
                add_voice(y, rng, t0 + span * 0.32, min(0.75, span * 0.38), 58, 0.115, "brush_air")
                add_voice(y, rng, t0 + span * 0.78, 0.36, 46, 0.23, "stamp_thump", 0.25)
            elif layer.kind in ("handscroll_stage", "skyline"):
                add_voice(y, rng, t0 + 0.16, 0.24, 86, 0.08, "ink_drip", -0.3)
                for wi, w_frac in enumerate((0.24, 0.54, 0.84)):
                    add_voice(y, rng, t0 + span * w_frac, 0.22, 82 + wi * 3, 0.065, "ink_drip", -0.35 + wi * 0.35)
            continue

        # Shared Bauhaus / mechanical interaction cues
        if st == "bauhaus" and layer.show[0] > 0 and layer.kind in {
            "poster_title",
            "text",
            "title_card",
            "stat_card",
            "metric",
            "track_lanes",
            "viewfinder",
        }:
            add_voice(y, rng, t0, 0.11, MOTIF_NOTES[idx % 6], 0.075, "tick", 0.35 * ((-1) ** idx))

        if layer.kind == "poster_title" and layer.shape == "rounded" and st == "bauhaus":
            for k in range(5):
                tk = t0 + 0.18 + k * 0.11
                if tk < t1 - 0.1:
                    add_voice(y, rng, tk, 0.06, 78 + (k * 3) % 9, 0.088, "tick", -0.25)

        if layer.kind == "stopwatch_dial" and st in ("bauhaus", "blueprint"):
            drum_mute_windows.append((t0, t1))
            tick_t = t0
            while tick_t < t1 - 0.15:
                add_voice(y, rng, tick_t, 0.08, 79 + int(tick_t * 4) % 7, 0.11, "tick", 0.22)
                tick_t += 0.5
            flip_t = min(t1 - 0.2, t0 + 0.88)
            for j, n in enumerate((81, 88)):
                add_voice(y, rng, flip_t + j * 0.095, 0.72, n, 0.105, "marimba", 0.35 - j * 0.7)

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

        if layer.kind == "filmstrip_stats":
            for k_off in (0.45, 0.95, 1.75):
                if t0 + k_off < t1 - 0.2:
                    for j, n in enumerate((81, 88)):
                        add_voice(y, rng, t0 + k_off + j * 0.095, 0.82, n, 0.11, "marimba", 0.37 - j * 0.74)

        if layer.kind == "train":
            add_voice(y, rng, t0, min(span, 3.4), 0, 0.088, "air")
            rail_t = t0 + 0.12
            while rail_t < t1 - 0.15:
                prog = (rail_t - t0) / span
                pan_pos = float(-0.62 + 1.24 * max(0.0, min(1.0, prog)))
                for d in (0.0, 0.081):
                    add_voice(y, rng, rail_t + d, 0.11, 59, 0.072, "tick", pan_pos)
                rail_t += 0.25


def _compose_bar_for_style(
    y: np.ndarray,
    rng: np.random.Generator,
    style: str,
    bar: int,
    t: float,
    dur_sec: float,
    is_final_bar: bool,
    is_drum_muted_fn,
) -> None:
    bass_note, notes = CHORD_PROGRESSION[bar % len(CHORD_PROGRESSION)]

    # --- STYLE 6: CHINESE INK WASH (L19 Guqin & Breathy Xiao in D-Pentatonic) ---
    if style == "ink":
        qin_phrase = [62, 66, 69, 74, 71, 69, 64, 62]
        for j, d in enumerate((0.0, 0.625, 1.25)):
            if t + d >= dur_sec - 0.15:
                continue
            qn = qin_phrase[(bar * 3 + j) % len(qin_phrase)]
            add_voice(y, rng, t + d, 1.85, qn - 12, 0.22, "guqin", -0.28 + j * 0.28)
            if j == 0:
                # High glassy guqin octave harmonic (泛音)
                add_voice(y, rng, t + 0.04, 1.3, qn + 12, 0.075, "glock", 0.35)
        if not is_final_bar or dur_sec <= 8.0:
            xiao_note = (69, 71, 74, 66)[bar % 4]
            add_voice(y, rng, t + 0.25, min(1.75, dur_sec - t - 0.2), xiao_note, 0.135, "xiao", 0.18)
        return

    # --- STYLE 2: SWISS DYNAMIC TYPOGRAPHY (L33 Motorik Pulse & Dry Glockenspiel) ---
    if style == "swiss":
        # Motorik steady 8th-note bass pulse
        for eig in range(8):
            te = t + eig * 0.25
            if te >= dur_sec - 0.08:
                continue
            oct_shift = 12 if eig % 2 == 1 else 0
            add_voice(y, rng, te, 0.21, bass_note + oct_shift, 0.21, "bass", 0.0)
        # Precise 4/4 dry punch kick & letterpress clack backbeat
        for beat in range(4):
            tb = t + beat * 0.5
            if tb >= dur_sec - 0.1 or is_drum_muted_fn(tb):
                continue
            add_voice(y, rng, tb, 0.38, 49, 0.38, "kick", 0.0)
            if beat % 2 == 1:
                add_voice(y, rng, tb, 0.08, 80, 0.12, "clack", -0.1)
            add_voice(y, rng, tb + 0.25, 0.06, 88, 0.038, "hiss", 0.25)
        # Crisp Glockenspiel grid coordinates
        for j, d in enumerate((0.0, 0.5, 0.75, 1.25, 1.5)):
            if t + d >= dur_sec - 0.08:
                continue
            gn = notes[j % len(notes)] + 12
            add_voice(y, rng, t + d, 0.42, gn, 0.115, "glock", 0.42 * ((-1) ** j))
        return

    # --- STYLE 3: CYANOTYPE ENGINEERING BLUEPRINT (L36 Harpsichord Canon & Escapement) ---
    if style == "blueprint":
        # Contrapuntal two-voice harpsichord invention + celesta bell response
        canon_offsets = (0.0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75)
        for j, d in enumerate(canon_offsets):
            if t + d >= dur_sec - 0.08:
                continue
            lead_n = notes[j % len(notes)] + (12 if j % 3 == 2 else 0)
            add_voice(y, rng, t + d, 0.42, lead_n, 0.115, "harpsichord", -0.42 + (j % 4) * 0.26)
            if j % 2 == 1:
                counter_n = bass_note + 12 + (7 if j % 4 == 3 else 0)
                add_voice(y, rng, t + d, 0.36, counter_n, 0.10, "harpsichord", 0.38)
            if j in (0, 3, 6):
                add_voice(y, rng, t + d, 0.52, lead_n + 12, 0.065, "glock", 0.32 * ((-1) ** j))
            # Escapement gear tick on every quarter/eighth subdivision
            add_voice(y, rng, t + d, 0.05, 84 + (j % 3) * 2, 0.052, "tick", 0.15 * ((-1) ** j))
        add_voice(y, rng, t, 0.95, bass_note, 0.17, "bass", 0.0)
        add_voice(y, rng, t + 1.0, 0.9, bass_note + 7, 0.15, "bass", 0.0)
        return

    # --- STYLE 4: DARK TECH KEYNOTE & LIQUID GLASS (L42 Phasing Vibraphone & Sub Pulse) ---
    if style == "keynote":
        for j, n in enumerate(notes):
            add_voice(y, rng, t + 0.012 * j, 2.5, n, 0.042, "pad", -0.55 + j * 0.28)
        # Phasing vibraphone pattern
        for j, d in enumerate((0.0, 0.375, 0.75, 1.125, 1.5, 1.75)):
            if t + d >= dur_sec - 0.08:
                continue
            vn = notes[(j + bar) % len(notes)] + 12
            add_voice(y, rng, t + d, 0.75, vn, 0.125, "vibraphone", 0.44 * ((-1) ** j))
        # Deep clean sub-sine pulse + restrained felt pulse
        for beat in range(4):
            tb = t + beat * 0.5
            if tb >= dur_sec - 0.1 or is_drum_muted_fn(tb):
                continue
            if beat in (0, 2):
                add_voice(y, rng, tb, 0.65, bass_note, 0.24, "bass", 0.0)
                add_voice(y, rng, tb, 0.42, 46, 0.30, "kick", 0.0)
            else:
                add_voice(y, rng, tb, 0.18, 76, 0.065, "glass_tap", 0.22)
            add_voice(y, rng, tb + 0.25, 0.09, 0, 0.025, "hiss", -0.28)
        return

    # --- STYLE 5: RISOGRAPH & DATA STORYTELLING (L28/L40 Nylon Pluck & Brushed Groove) ---
    if style == "riso":
        for j, n in enumerate(notes[:4]):
            add_voice(y, rng, t + 0.018 * j, 1.65, n, 0.092, "nylon_pluck", -0.5 + j * 0.32)
            if not is_final_bar:
                add_voice(y, rng, t + 1.0 + 0.015 * j, 1.1, n, 0.068, "nylon_pluck", 0.48 - j * 0.3)
        for d, dur, octv in ((0.0, 0.62, 0), (0.75, 0.24, 7), (1.25, 0.55, 0)):
            if t + d < dur_sec - 0.1:
                add_voice(y, rng, t + d, dur, bass_note + octv, 0.21, "bass", 0.0)
        for beat in range(4):
            tb = t + beat * 0.5
            if tb >= dur_sec - 0.1 or is_drum_muted_fn(tb):
                continue
            add_voice(y, rng, tb, 0.42, 48, 0.31, "kick", 0.0)
            add_voice(y, rng, tb + 0.25, 0.16, 0, 0.048, "hiss", 0.34 * ((-1) ** beat))
            if beat % 2 == 1:
                add_voice(y, rng, tb, 0.32, notes[beat % len(notes)] + 12, 0.085, "vibraphone", -0.25)
        return

    # --- STYLE 1 (DEFAULT): BAUHAUS V11 (Rhodes Electric Keys + Syncopated Marimba) ---
    for j, n in enumerate(notes):
        add_voice(y, rng, t + 0.009 * j, 2.7, n, 0.068, "keys", -0.66 + j * 0.30)
        add_voice(y, rng, t, 2.35, n, 0.024, "pad", 0.66 - j * 0.30)
        if not is_final_bar and (bar % 5) not in (4,):
            add_voice(y, rng, t + 1.25 + 0.004 * j, 0.8, n, 0.041, "keys", 0.70 - j * 0.34)

    for d, dur, octave in ((0.0, 0.69, 0), (0.75, 0.18, 12), (1.0, 0.40, 0), (1.625, 0.27, 7)):
        if d > 0 and is_final_bar and dur_sec >= 10.0:
            continue
        add_voice(y, rng, t + d, dur, bass_note + octave, 0.235, "bass", 0.0)

    for j in range(4):
        a = t + j * 0.5
        if a >= dur_sec - 0.12 or is_drum_muted_fn(a):
            continue
        add_voice(y, rng, a, 0.52, 50, 0.42, "kick", 0.0)
        if j % 2 == 1:
            add_voice(y, rng, a, 0.20, 0, 0.082, "clap", -0.13)
        add_voice(y, rng, a + 0.25, 0.15, 0, 0.041, "hiss", 0.31)
        if a > 2.0 or dur_sec <= 8.0:
            add_voice(y, rng, a + 0.14, 0.034, 0, 0.021, "hiss", -0.54)
            add_voice(y, rng, a + 0.39, 0.09, 0, 0.018, "hiss", -0.49)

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


def synthesize_score_wav(
    out_wav: Path | str,
    scene: SceneSpec | None = None,
    storyboard: StoryboardSpec | None = None,
    seed: int = 173,
) -> Path:
    """Synthesizes a 48kHz 16-bit stereo WAV score matched to `scene` or `storyboard` style(s)."""
    if scene is None and storyboard is None:
        raise ValueError("Provide either scene or storyboard")

    style_spans: list[tuple[float, float, str]] = []
    if storyboard is not None:
        fps = max(1, storyboard.fps)
        dur_sec = storyboard.total_frames / fps
    else:
        assert scene is not None
        fps = max(1, scene.fps)
        dur_sec = scene.frames / fps
        style_spans.append((0.0, dur_sec + 1.0, _normalize_style(scene.style or scene.atmo)))

    total_samples = max(SR // 2, round(SR * dur_sec))
    y = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(seed)

    drum_mute_windows: list[tuple[float, float]] = []

    if storyboard is not None:
        cursor_frames = 0
        for idx, shot in enumerate(storyboard.shots):
            is_last = idx == len(storyboard.shots) - 1
            shot_offset_sec = cursor_frames / fps
            t_frames = shot.effective_transition_frames(is_last=is_last)
            shot_end_sec = (cursor_frames + shot.scene.frames - t_frames) / fps
            shot_style = _normalize_style(shot.scene.style or shot.scene.atmo or storyboard.style)
            style_spans.append((shot_offset_sec, shot_end_sec, shot_style))

            _add_scene_sfx(y, rng, shot.scene, shot_offset_sec, drum_mute_windows)

            if not is_last and shot.transition != "none":
                cut_sec = (cursor_frames + shot.scene.frames - t_frames * 0.5) / fps
                if shot.transition == "swiss-knife":
                    add_voice(y, rng, max(0.0, cut_sec - 0.12), 0.14, 86, 0.16, "clack")
                elif shot.transition == "blueprint-fig":
                    add_voice(y, rng, max(0.0, cut_sec - 0.22), 0.45, 70, 0.11, "pen_scratch")
                elif shot.transition == "riso-roller":
                    add_voice(y, rng, max(0.0, cut_sec - 0.20), 0.42, 60, 0.15, "riso_drum")
                elif shot.transition == "ink-bloom":
                    add_voice(y, rng, max(0.0, cut_sec - 0.15), 0.25, 84, 0.11, "ink_drip")
                    add_voice(y, rng, max(0.0, cut_sec - 0.22), 0.55, 60, 0.10, "brush_air")
                else:
                    add_voice(y, rng, max(0.0, cut_sec - 0.28), 0.58, 0, 0.072, "air")
            cursor_frames += shot.scene.frames - t_frames
    else:
        assert scene is not None
        _add_scene_sfx(y, rng, scene, 0.0, drum_mute_windows)

    def style_at_time(t_sec: float) -> str:
        for s0, s1, s_name in style_spans:
            if s0 <= t_sec < s1:
                return s_name
        return style_spans[-1][2] if style_spans else "bauhaus"

    def is_drum_muted(t_sec: float) -> bool:
        if dur_sec >= 12.0 and t_sec >= dur_sec - 1.5:
            return True
        for w0, w1 in drum_mute_windows:
            if w0 <= t_sec < w1:
                return True
        return False

    num_bars = math.ceil(dur_sec / 2.0)
    for bar in range(num_bars):
        t = 2.0 * bar
        bar_style = style_at_time(min(dur_sec - 0.05, t + 0.5))
        _compose_bar_for_style(
            y=y,
            rng=rng,
            style=bar_style,
            bar=bar,
            t=t,
            dur_sec=dur_sec,
            is_final_bar=(bar == num_bars - 1),
            is_drum_muted_fn=is_drum_muted,
        )

    # Dry print-shop acoustics for pure Swiss (`L33` §7 "no reverb"); subtle ping-pong echo for others
    dominant_style = style_spans[0][2] if len(style_spans) == 1 else "mixed"
    delay_gain = 0.025 if dominant_style == "swiss" else 0.088
    for i, delay_sec in enumerate((0.1875, 0.375, 0.5625, 0.75)):
        n_delay = int(SR * delay_sec)
        if n_delay < len(y):
            y[n_delay:] += y[:-n_delay, ::-1] * (delay_gain / (i + 1))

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
