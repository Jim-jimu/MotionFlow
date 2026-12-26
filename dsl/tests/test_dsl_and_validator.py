"""Comprehensive unit tests for MotionFlow DSL v0.1 and spatiotemporal validator."""

from __future__ import annotations

import copy
import json
import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

from dsl import (
    SceneSpec,
    SpringSpec,
    StoryboardSpec,
    assert_t5_safe,
    format_mfdsl,
    parse_mfdsl,
    scale_scene_duration,
    scale_storyboard_duration,
    validate_mfdsl,
    validate_scene,
    validate_storyboard,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
SAMPLES_DIR = REPO_ROOT / "data" / "samples"
CITY_SAMPLE_PATH = SAMPLES_DIR / "city_commute_draft.json"
BATTERY_SAMPLE_PATH = SAMPLES_DIR / "battery_launch_6s.json"
DATA_STORY_SAMPLE_PATH = SAMPLES_DIR / "ai_data_story_6s.json"
ONDA_TRAILER_PATH = SAMPLES_DIR / "onda_motionflow_6s.json"
ONDA_ENDURANCE_PATH = SAMPLES_DIR / "onda_endurance_6s.json"
ONDA_KEYNOTE_30S_PATH = SAMPLES_DIR / "onda_keynote_30s.json"
ONDA_KEYNOTE_25D_30S_PATH = SAMPLES_DIR / "onda_keynote_25d_30s.json"
BAUHAUS_CITY_6S_PATH = SAMPLES_DIR / "bauhaus_city_6s.json"
BAUHAUS_CITY_4S_PATH = SAMPLES_DIR / "bauhaus_city_4s.json"
BAUHAUS_FLAGSHIP_30S_PATH = SAMPLES_DIR / "bauhaus_motionflow_30s.json"
SWISS_SAMPLE_PATH = SAMPLES_DIR / "swiss_poster_6s.json"
BLUEPRINT_SAMPLE_PATH = SAMPLES_DIR / "blueprint_engine_6s.json"
KEYNOTE_SAMPLE_PATH = SAMPLES_DIR / "keynote_launch_6s.json"
RISO_SAMPLE_PATH = SAMPLES_DIR / "riso_data_6s.json"
INK_SAMPLE_PATH = SAMPLES_DIR / "ink_landscape_6s.json"
SIX_STYLES_30S_PATH = SAMPLES_DIR / "motionflow_6styles_30s.json"


class TestMotionFlowDSLAndValidator(unittest.TestCase):
    def _load_scene(self, path: Path = CITY_SAMPLE_PATH) -> SceneSpec:
        data = json.loads(path.read_text(encoding="utf-8"))
        return SceneSpec.from_dict(data)

    def test_bidirectional_roundtrip_and_t5_safety_all_archetypes(self) -> None:
        for sample_path in (
            CITY_SAMPLE_PATH,
            BATTERY_SAMPLE_PATH,
            DATA_STORY_SAMPLE_PATH,
            ONDA_TRAILER_PATH,
            ONDA_ENDURANCE_PATH,
            BAUHAUS_CITY_6S_PATH,
            BAUHAUS_CITY_4S_PATH,
            SWISS_SAMPLE_PATH,
            BLUEPRINT_SAMPLE_PATH,
            KEYNOTE_SAMPLE_PATH,
            RISO_SAMPLE_PATH,
            INK_SAMPLE_PATH,
        ):
            with self.subTest(sample=sample_path.name):
                scene = self._load_scene(sample_path)
                dsl_text = format_mfdsl(scene)
                assert_t5_safe(dsl_text)
                self.assertNotIn("{", dsl_text)
                self.assertNotIn("}", dsl_text)
                self.assertNotIn("<", dsl_text)
                self.assertNotIn("\n", dsl_text)

                parsed = parse_mfdsl(dsl_text, slots=scene.slots)
                self.assertEqual(parsed.to_dict(), scene.to_dict())
                self.assertEqual(format_mfdsl(parsed), dsl_text)

                report = validate_scene(parsed)
                self.assertTrue(
                    report.valid,
                    msg=f"{sample_path.name} failed validation: {report.to_dict()}",
                )

    def test_positive_city_commute_6s(self) -> None:
        scene = self._load_scene(CITY_SAMPLE_PATH)
        report = validate_scene(scene)
        self.assertTrue(report.valid, msg=f"Expected valid scene, got: {report.to_dict()}")
        self.assertEqual(report.issues, [])
        self.assertEqual(report.metrics["readableFramesByLayer"]["title"], 138)
        self.assertEqual(report.metrics["collidingFrameCount"], 0)

    def test_battery_48h_slot_drop_caught_by_semantic_validator(self) -> None:
        # Directly tests 算法与实验设计.md §4: dropping "48h" during duration compression
        # must fail content validation even if remaining layout is clean.
        scene = self._load_scene(BATTERY_SAMPLE_PATH)
        required = set(scene.slots.keys())
        scene.layers = [layer for layer in scene.layers if layer.id != "hero_metric"]
        scene.springs = [sp for sp in scene.springs if sp.target != "hero_metric"]
        scene.checks.no_overlap = []
        report = validate_scene(scene, required_slots=required)
        self.assertFalse(report.valid)
        self.assertIn("semantic", report.failed_categories)
        self.assertTrue(any(i.code == "REQUIRED_SLOT_MISSING" for i in report.issues))

    def test_negative_new_component_syntax_and_overlap_checks(self) -> None:
        bad_comp_dsl = (
            "scene fps=30 frames=180 size=1920x1080 safe=0.05; "
            "palette #041A15 #10B981 #FFFFFF; "
            "layer ic kind=icon icon=invalid_ufo shape=triangle show=0..180 color=1; "
            "layer ch kind=chart data=42 show=0..180 color=1; "
            "layer rg kind=ring val=150 show=0..180 color=1;"
        )
        _, report = validate_mfdsl(bad_comp_dsl)
        self.assertFalse(report.valid)
        codes = {i.code for i in report.issues}
        self.assertIn("UNKNOWN_ICON_NAME", codes)
        self.assertIn("UNKNOWN_SHAPE_NAME", codes)
        self.assertIn("INVALID_CHART_DATA", codes)
        self.assertIn("INVALID_RING_VALUE", codes)

        # Automatic card collision detection between metric and chart without explicit no_overlap
        scene = self._load_scene(DATA_STORY_SAMPLE_PATH)
        scene.checks.no_overlap = []
        for layer in scene.layers:
            if layer.id == "speed_metric":
                layer.center = (0.45, 0.65)  # overlaps pass_chart at center=(0.34, 0.65)
        overlap_report = validate_scene(scene)
        self.assertFalse(overlap_report.valid)
        self.assertTrue(any(i.code == "FORBIDDEN_OVERLAP" for i in overlap_report.issues))

    def test_negative_syntax_and_unknown_references(self) -> None:
        bad_dsl = "layer ghost kind=spaceship show=0..100;"
        parsed, report = validate_mfdsl(bad_dsl)
        self.assertIsNone(parsed)
        self.assertFalse(report.valid)
        self.assertIn("syntax", report.failed_categories)

        bad_ref_dsl = (
            "scene fps=30 frames=180 size=1920x1080 safe=0.05; "
            "palette #081F47 #FFFFFF; "
            "layer title kind=text slot=missing_slot show=0..180 color=5; "
            "spring target=nonexistent prop=scale from=0.5 to=1.0 at=0;"
        )
        _, ref_report = validate_mfdsl(bad_ref_dsl, slots={"t1": "HELLO"})
        self.assertFalse(ref_report.valid)
        codes = {i.code for i in ref_report.issues}
        self.assertIn("INVALID_SLOT_REF", codes)
        self.assertIn("INVALID_PALETTE_INDEX", codes)
        self.assertIn("UNKNOWN_TARGET", codes)

    def test_negative_missing_required_slot_content(self) -> None:
        scene = self._load_scene(CITY_SAMPLE_PATH)
        scene.slots["t2"] = "48h BATTERY LIFE"
        report = validate_scene(scene, required_slots={"t1", "t2"})
        self.assertFalse(report.valid)
        self.assertIn("semantic", report.failed_categories)
        self.assertTrue(any(i.code == "REQUIRED_SLOT_MISSING" for i in report.issues))

    def test_duration_compression_unscaled_vs_rule_baseline(self) -> None:
        scene_6s = self._load_scene(CITY_SAMPLE_PATH)

        naive_4s = copy.deepcopy(scene_6s)
        naive_4s.frames = 120
        naive_report = validate_scene(naive_4s)
        self.assertFalse(naive_report.valid)
        self.assertTrue(any(i.code == "TIME_OUT_OF_BOUNDS" for i in naive_report.issues))

        scaled_4s = scale_scene_duration(scene_6s, 120)
        scaled_4s_report = validate_scene(scaled_4s)
        self.assertTrue(scaled_4s_report.valid, msg=f"Scaled 4s failed: {scaled_4s_report.to_dict()}")
        self.assertEqual(scaled_4s_report.metrics["readableFramesByLayer"]["title"], 92)

        scaled_75f = scale_scene_duration(scene_6s, 75)
        scaled_75f_report = validate_scene(scaled_75f)
        self.assertFalse(scaled_75f_report.valid)
        self.assertTrue(any(i.code == "READABLE_DURATION_TOO_SHORT" for i in scaled_75f_report.issues))

    def test_negative_safe_area_violation(self) -> None:
        scene = self._load_scene(CITY_SAMPLE_PATH)
        for layer in scene.layers:
            if layer.id == "title":
                layer.center = (0.20, 0.06)
        report = validate_scene(scene)
        self.assertFalse(report.valid)
        self.assertTrue(any(i.code == "SAFE_AREA_VIOLATION" and "title" in i.layers for i in report.issues))

    def test_negative_readable_duration_too_short(self) -> None:
        scene = self._load_scene(CITY_SAMPLE_PATH)
        for layer in scene.layers:
            if layer.id == "title":
                layer.show = (18, 90)
        report = validate_scene(scene)
        self.assertFalse(report.valid)
        self.assertTrue(any(i.code == "READABLE_DURATION_TOO_SHORT" for i in report.issues))

    def test_negative_forbidden_train_title_overlap(self) -> None:
        scene = self._load_scene(CITY_SAMPLE_PATH)
        for layer in scene.layers:
            if layer.id == "train":
                layer.path = ((-0.18, 0.25), (1.18, 0.25))
        report = validate_scene(scene)
        self.assertFalse(report.valid)
        overlap_issues = [i for i in report.issues if i.code == "FORBIDDEN_OVERLAP"]
        self.assertEqual(len(overlap_issues), 1)
        self.assertIsNotNone(overlap_issues[0].first_frame)
        self.assertGreater(overlap_issues[0].frame_count or 0, 10)

    def test_negative_spring_overshoot_caught_on_intermediate_frames(self) -> None:
        scene = self._load_scene(CITY_SAMPLE_PATH)
        for layer in scene.layers:
            if layer.id == "title":
                layer.center = (0.5, 0.11)
                layer.fade = (18, 20)
        scene.springs.append(
            SpringSpec(
                target="title",
                prop="y",
                from_val=0.35,
                to_val=0.11,
                at=18,
                stiffness=280.0,
                damping=5.0,
                mass=1.0,
            )
        )
        report = validate_scene(scene)
        self.assertFalse(report.valid)
        safe_issues = [i for i in report.issues if i.code == "SAFE_AREA_VIOLATION"]
        self.assertEqual(len(safe_issues), 1)
        self.assertGreater(safe_issues[0].first_frame or 0, 18)

    def test_multibeat_cross_dissolve_passes_but_missing_exit_collides(self) -> None:
        scene = self._load_scene(ONDA_TRAILER_PATH)
        ok_report = validate_scene(scene)
        self.assertTrue(ok_report.valid, msg=f"Onda 3-beat trailer failed: {ok_report.to_dict()}")

        # If Beat 1 hero_title forgets fade_out and lingers until frame 100 while Beat 2 occupies screen -> collision!
        broken = copy.deepcopy(scene)
        for layer in broken.layers:
            if layer.id == "hero_title":
                layer.show = (2, 105)
                layer.fade_out = None
        bad_report = validate_scene(broken)
        self.assertFalse(bad_report.valid)
        self.assertTrue(any(i.code == "FORBIDDEN_OVERLAP" for i in bad_report.issues))

    def test_30s_multishot_storyboard_validation_and_duration_scaling(self) -> None:
        raw = json.loads(ONDA_KEYNOTE_30S_PATH.read_text(encoding="utf-8"))
        sb = StoryboardSpec.from_dict(raw)
        self.assertEqual(len(sb.shots), 5)
        self.assertEqual(sb.total_frames, 900)
        self.assertEqual(sb.duration_sec, 30.0)

        report = validate_storyboard(sb)
        self.assertTrue(report.valid, msg=f"30s keynote storyboard failed: {report.to_dict()}")

        # Verify every shot compiles losslessly to T5-safe single-line MF-DSL
        for shot in sb.shots:
            dsl_text = format_mfdsl(shot.scene)
            assert_t5_safe(dsl_text)
            roundtrip = parse_mfdsl(dsl_text, slots=shot.scene.slots)
            self.assertEqual(roundtrip.to_dict(), shot.scene.to_dict())

        # Compress 30s (900f) -> 20s (600f) with exact frame conservation
        sb_20s = scale_storyboard_duration(sb, 600)
        self.assertEqual(sb_20s.total_frames, 600)
        report_20s = validate_storyboard(sb_20s)
        self.assertTrue(report_20s.valid, msg=f"Scaled 20s storyboard failed: {report_20s.to_dict()}")

    def test_25d_8act_spatial_storyboard_projection_and_roundtrip(self) -> None:
        raw = json.loads(ONDA_KEYNOTE_25D_30S_PATH.read_text(encoding="utf-8"))
        sb = StoryboardSpec.from_dict(raw)
        self.assertEqual(len(sb.shots), 8)
        self.assertEqual(sb.total_frames, 900)
        self.assertEqual(sb.duration_sec, 30.0)

        report = validate_storyboard(sb)
        self.assertTrue(report.valid, msg=f"2.5D 8-act keynote failed: {report.to_dict()}")

        for shot in sb.shots:
            self.assertIsNotNone(shot.scene.cam)
            dsl_text = format_mfdsl(shot.scene)
            assert_t5_safe(dsl_text)
            self.assertIn("cam zoom=", dsl_text)
            roundtrip = parse_mfdsl(dsl_text, slots=shot.scene.slots)
            self.assertEqual(roundtrip.to_dict(), shot.scene.to_dict())

    def test_bauhaus_30s_flagship_storyboard_and_chinese_slots_t5_safe(self) -> None:
        raw = json.loads(BAUHAUS_FLAGSHIP_30S_PATH.read_text(encoding="utf-8"))
        sb = StoryboardSpec.from_dict(raw)
        self.assertEqual(len(sb.shots), 8)
        self.assertEqual(sb.total_frames, 900)
        self.assertEqual(sb.duration_sec, 30.0)

        report = validate_storyboard(sb)
        self.assertTrue(report.valid, msg=f"Bauhaus 30s flagship failed: {report.to_dict()}")

        transitions_used = {shot.transition for shot in sb.shots}
        self.assertIn("bauhaus-curtain", transitions_used)
        self.assertIn("bauhaus-lanes", transitions_used)
        self.assertIn("iris-circle", transitions_used)

        for shot in sb.shots:
            dsl_text = format_mfdsl(shot.scene)
            assert_t5_safe(dsl_text)
            roundtrip = parse_mfdsl(dsl_text, slots=shot.scene.slots)
            self.assertEqual(roundtrip.to_dict(), shot.scene.to_dict())

    def test_120bpm_procedural_score_wav_synthesis(self) -> None:
        from scripts.score_mfdsl import SR, synthesize_score_wav

        scene_4s = self._load_scene(BAUHAUS_CITY_4S_PATH)
        with tempfile.TemporaryDirectory() as tmpdir:
            wav_path = Path(tmpdir) / "test_4s.wav"
            synthesize_score_wav(wav_path, scene=scene_4s)
            self.assertTrue(wav_path.exists())
            with wave.open(str(wav_path), "rb") as wf:
                self.assertEqual(wf.getnchannels(), 2)
                self.assertEqual(wf.getsampwidth(), 2)
                self.assertEqual(wf.getframerate(), SR)
                self.assertEqual(wf.getnframes(), SR * 4)
                pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype="<i2").reshape(-1, 2)
                # Ensure non-silent stereo signal with true L/R stereo separation
                self.assertGreater(float(np.abs(pcm).max()), 4000.0)
                self.assertGreater(float(np.abs(pcm[:, 0] - pcm[:, 1]).mean()), 50.0)

    def test_six_styles_30s_anthology_storyboard_and_multi_genre_audio(self) -> None:
        from scripts.score_mfdsl import SR, synthesize_score_wav

        raw = json.loads(SIX_STYLES_30S_PATH.read_text(encoding="utf-8"))
        sb = StoryboardSpec.from_dict(raw)
        self.assertEqual(len(sb.shots), 6)
        self.assertEqual(sb.total_frames, 900)
        self.assertEqual(sb.duration_sec, 30.0)

        report = validate_storyboard(sb)
        self.assertTrue(report.valid, msg=f"Six-styles 30s anthology failed: {report.to_dict()}")

        styles_seen = {shot.scene.style for shot in sb.shots}
        self.assertEqual(
            styles_seen,
            {"bauhaus", "swiss", "blueprint", "keynote", "riso", "ink"},
        )
        transitions_seen = {shot.transition for shot in sb.shots[:-1]}
        self.assertEqual(
            transitions_seen,
            {"swiss-knife", "blueprint-fig", "keynote-expand", "riso-roller", "ink-bloom"},
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            for sample_path in (
                SWISS_SAMPLE_PATH,
                BLUEPRINT_SAMPLE_PATH,
                KEYNOTE_SAMPLE_PATH,
                RISO_SAMPLE_PATH,
                INK_SAMPLE_PATH,
            ):
                sc = self._load_scene(sample_path)
                wav_out = Path(tmpdir) / f"{sample_path.stem}.wav"
                synthesize_score_wav(wav_out, scene=sc)
                with wave.open(str(wav_out), "rb") as wf:
                    self.assertEqual(wf.getnframes(), SR * 6)
                    pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype="<i2")
                    self.assertGreater(float(np.abs(pcm).max()), 3500.0)

    def test_dataset_v2_manifest_diversity_and_zero_leakage(self) -> None:
        manifest_path = REPO_ROOT / "data" / "datasets" / "manifest.json"
        self.assertTrue(manifest_path.exists(), "Missing data/datasets/manifest.json")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        self.assertEqual(manifest["version"], "5.0-semantic-director-slot-decoupled-multibeat-narrative")
        self.assertEqual(manifest["quarantine_check"]["train_eval_sample_id_overlap"], 0)
        self.assertFalse(manifest["quarantine_check"]["family_id_leakage_in_condition"])
        self.assertEqual(manifest["quarantine_check"]["raw_hex_palette_in_train_count"], 0)
        self.assertGreaterEqual(manifest["diversity_metrics_train"]["explicit_motion_statement_ratio"], 0.95)
        self.assertGreaterEqual(manifest["diversity_metrics_train"]["multi_beat_keyframe_docking_ratio"], 0.65)
        self.assertGreaterEqual(manifest["diversity_metrics_train"]["distinct_layer_kinds_covered"], 34)
        self.assertLessEqual(manifest["token_budget_stats_train"]["max"], 672)

        for st in ("bauhaus", "swiss", "blueprint", "keynote", "riso", "ink", "onda"):
            self.assertGreater(
                manifest["diversity_metrics_train"]["style_distribution"].get(st, 0),
                150,
                msg=f"Style {st} under-represented in train split",
            )

        train_jsonl = REPO_ROOT / "data" / "datasets" / "train.jsonl"
        ood_jsonl = REPO_ROOT / "data" / "datasets" / "test_ood.jsonl"
        if train_jsonl.exists() and ood_jsonl.exists():
            train_domains_seen = set()
            with train_jsonl.open(encoding="utf-8") as fh:
                for idx, line in enumerate(fh):
                    row = json.loads(line)
                    train_domains_seen.add(row["domain"])
                    if idx < 40:
                        self.assertNotIn("fam=", row["condition"])
                        self.assertNotIn("archetype=", row["condition"])
                        self.assertNotIn("cond task=", row["condition"])
                        self.assertTrue(bool(row["slots"]))
                        assert_t5_safe(row["condition"])
                        assert_t5_safe(row["target_mfdsl"])
                        sc, rep = validate_mfdsl(
                            row["target_mfdsl"],
                            slots=row["slots"],
                            required_slots=set(row["slots"].keys()),
                        )
                        self.assertIsNotNone(sc)
                        self.assertTrue(rep.valid, msg=f"Train sample {row['id']} invalid: {rep.to_dict()}")

            with ood_jsonl.open(encoding="utf-8") as fh:
                for idx, line in enumerate(fh):
                    row = json.loads(line)
                    self.assertNotIn(row["domain"], train_domains_seen)
                    if idx < 25:
                        self.assertNotIn("cond task=", row["condition"])
                        self.assertTrue(bool(row["slots"]))
                        sc, rep = validate_mfdsl(
                            row["target_mfdsl"],
                            slots=row["slots"],
                            required_slots=set(row["slots"].keys()),
                        )
                        self.assertIsNotNone(sc)
                        self.assertTrue(rep.valid, msg=f"OOD sample {row['id']} invalid: {rep.to_dict()}")

    def test_v5_narrative_primitives_and_keyframe_projection(self) -> None:
        from model import project_mfdsl_constraints

        slots = {
            "s_tag": "卷二 · 破局",
            "s_head": "解耦语义与时空",
            "s_stage": "旧法：逐词串行|新法：并行流生",
            "s_take": "全帧零重叠成片",
        }
        # Deliberately place keyframe y out of safe bounds (0.01) so keyframe-aware projection must repair kf.values
        bad_v5_dsl = (
            "scene fps=30 frames=108 size=1920x1080 safe=0.045 style=ink atmo=ink; "
            "palette ink_xuan_seal; "
            "layer b_tag kind=badge slot=s_tag show=0..108 pos=0.18,0.09 px=20 color=2; "
            "layer h_main kind=poster_title slot=s_head show=0..108 pos=0.5,0.44 px=60 color=1; "
            "layer v_stage kind=kinetic_flip slot=s_stage show=22..108 fade=22..34 pos=0.5,0.54 size=0.76,0.42 color=2; "
            "layer c_foot kind=callout slot=s_take show=60..108 fade=60..70 pos=0.5,0.87 px=21 color=2; "
            "keyframe target=h_main prop=y frames=0,15,27,108 values=0.44,0.44,0.01,0.01; "
            "check readable=22;"
        )
        _, bad_rep = validate_mfdsl(bad_v5_dsl, slots=slots, required_slots=set(slots.keys()))
        self.assertFalse(bad_rep.valid)

        fixed_dsl = project_mfdsl_constraints(bad_v5_dsl, slots=slots, required_slots=set(slots.keys()), target_frames=108)
        _, fixed_rep = validate_mfdsl(fixed_dsl, slots=slots, required_slots=set(slots.keys()))
        self.assertTrue(fixed_rep.valid, msg=f"Keyframe projection failed: {fixed_rep.to_dict()}")

    def test_post_decode_constraint_projection_and_notebook_json(self) -> None:
        from model import project_mfdsl_constraints

        scene = self._load_scene(SWISS_SAMPLE_PATH)
        # Deliberately corrupt safe-area center and time bounds
        scene.layers[0].center = (0.01, 0.02)
        scene.layers[0].show = (0, 240)
        corrupted = format_mfdsl(scene)
        _, bad_rep = validate_mfdsl(corrupted, slots=scene.slots, required_slots=set(scene.slots.keys()))
        self.assertFalse(bad_rep.valid)

        repaired = project_mfdsl_constraints(
            corrupted,
            slots=scene.slots,
            required_slots=set(scene.slots.keys()),
            target_frames=180,
        )
        _, fixed_rep = validate_mfdsl(repaired, slots=scene.slots, required_slots=set(scene.slots.keys()))
        self.assertTrue(fixed_rep.valid, msg=f"Constraint projection failed: {fixed_rep.to_dict()}")

        nb_path = REPO_ROOT / "notebooks" / "MotionFlow_Colab_Reproduce.ipynb"
        self.assertTrue(nb_path.exists())
        nb_json = json.loads(nb_path.read_text(encoding="utf-8"))
        self.assertEqual(nb_json["nbformat"], 4)
        self.assertGreaterEqual(len(nb_json["cells"]), 6)

    def test_non_ar_lexical_canonicalization_and_truncated_check(self) -> None:
        from model import canonicalize_non_ar_mfdsl, project_mfdsl_constraints

        slots = {
            "t_hero": "流匹配并行生成",
            "t_sub": "PARALLEL ODE",
            "t_quote": "零重叠可证",
        }
        noisy_non_ar = (
            "scene fps=30 frames=120 size=1920x1080 safe=0.08 theme=urban_transit "
            "style=bauhaus atmo==bauhaus; palette #FFCC18 #11141A #163FD2 #F3462B #F7F1; "
            "layer layer hero kind=posttitle_card slot=t__hero sub_slot=t_sub show=0...58 "
            "fade=0..10 fade_out==58..46 pos=0.5,0.34 size=0.68,0.22 px=64 color=1 "
            "layer outro=poster_title slot=t_quote icon=shielt show=52..120 fade=52..64 "
            "pos=0.5,0.78 size=0.68,0.14 px=44 color=1; check readable"
        )
        canon = canonicalize_non_ar_mfdsl(noisy_non_ar, slots=slots)
        proj = project_mfdsl_constraints(
            canon,
            slots=slots,
            required_slots=set(slots.keys()),
            target_frames=120,
        )
        sc, rep = validate_mfdsl(proj, slots=slots, required_slots=set(slots.keys()))
        self.assertIsNotNone(sc)
        self.assertTrue(rep.valid, msg=f"Lexical+Spatiotemporal projection failed: {rep.to_dict()}")

    def test_v3_slotfree_inline_quotes_and_prompt_spelling_snap(self) -> None:
        from model import canonicalize_non_ar_mfdsl, project_mfdsl_constraints

        prompt = (
            "Create a 4-second blueprint animation for Closed-Loop Servo Control. "
            "Feature the headline 'SIX AXIS SERVO' and highlight a 49T precision gear metric."
        )
        # Simulate non-AR unclosed quote, stuttered word ("AXIS AXIS"), 1-char typo ("SEROV"), and missing check
        raw_non_ar = (
            "scene fps=30 frames=120 size=1920x1080 safe=0.06 style=blueprint atmo==blueprint; "
            "palette #102752 #E5EFFA #244E92 #D63B2C; "
            'layer head kind=posttitle_card text="SIX AXIS AXIS SEROV sub="CLOSED-LOOP BLUEPRINT '
            "show=0...120 pos=0.5,0.28 size=0.72,0.16 px=64 color=1; "
            'layer gauge kind=ring text="49T" sub="PRECISION GEAR" val=49 show=10..120 '
            "pos=0.5,0.66 size=0.32,0.40 color=2; check readable"
        )
        canon = canonicalize_non_ar_mfdsl(raw_non_ar, prompt_text=prompt)
        proj = project_mfdsl_constraints(
            canon,
            target_frames=120,
            required_entities={"SIX AXIS SERVO", "49"},
            prompt_text=prompt,
        )
        sc, rep = validate_mfdsl(proj, required_entities={"SIX AXIS SERVO", "49"})
        self.assertIsNotNone(sc)
        self.assertTrue(rep.valid, msg=f"Slot-free v0.2 projection failed: {rep.to_dict()}")

    def test_v4_named_palettes_lexicon_sanitization_and_candidate_ranking(self) -> None:
        from model import canonicalize_non_ar_mfdsl, project_mfdsl_constraints, rank_validation_candidate

        prompt = (
            "Design a 4-second Bauhaus geometric poster about Six-Axis Torque Loop. "
            "Feature the headline 'SIX-AXIS TORQUE LOOP' and highlight a 52T metric."
        )
        raw_dsl = (
            "scene fps=30 frames=120 size=1920x1080 safe=0.06 style=bauhaus atmo=bauhaus; "
            "palette bauhaus_primry; "
            'layer hero kind=poster_title text="I. my THE SIX-AXIS TORQUE LOOP" show=0..120 pos=0.5,0.22 size=0.78,0.16 px=72 color=1; '
            'layer kpi kind=metric text="52xx" sub="Sassiquet RECENCE" val=52 show=6..120 pos=0.28,0.62 size=0.35,0.38 px=116 color=2; '
            'layer bars kind=chart text="Worm|Belt|Belt|Planetary" data=58,0.677,96 show=10..120 pos=0.71,0.62 size=0.38,0.38 color=3; '
            "check readable=30 overlap=0;"
        )
        proj = project_mfdsl_constraints(
            raw_dsl,
            target_frames=120,
            required_entities={"SIX-AXIS TORQUE LOOP", "52"},
            prompt_text=prompt,
        )
        self.assertIn("palette bauhaus_primary;", proj)
        self.assertNotIn("Sassiquet", proj)
        self.assertNotIn("RECENCE", proj)
        self.assertNotIn("52xx", proj)
        self.assertIn("data=58,68,96", proj)

        sc_ok, rep_ok = validate_mfdsl(proj, required_entities={"SIX-AXIS TORQUE LOOP", "52"})
        self.assertIsNotNone(sc_ok)
        self.assertTrue(rep_ok.valid, msg=f"v4 projection failed: {rep_ok.to_dict()}")

        # Verify candidate ranker strictly prefers syntactically valid 2-issue scene over 1-issue syntax crash
        sc_crash, rep_crash = validate_mfdsl("scene fps=30 frames=120; palette #12345;")
        self.assertIsNone(sc_crash)
        self.assertEqual(len(rep_crash.issues), 1)
        sc_minor, rep_minor = validate_mfdsl(
            proj,
            required_entities={"MISSING_ENTITY_A", "MISSING_ENTITY_B"},
        )
        self.assertIsNotNone(sc_minor)
        self.assertEqual(len(rep_minor.issues), 2)
        self.assertGreater(
            rank_validation_candidate(sc_minor, rep_minor),
            rank_validation_candidate(sc_crash, rep_crash),
        )


if __name__ == "__main__":
    unittest.main()
