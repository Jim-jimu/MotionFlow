import React, { useEffect, useMemo, useRef, useState } from "react";
import { Player, PlayerRef } from "@remotion/player";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Layers,
  Lock,
  Music2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wand2,
} from "lucide-react";
import { MotionFlowCanvas } from "@renderer/components/MotionFlowCanvas";
import { MotionFlowStoryboard } from "@renderer/components/MotionFlowStoryboard";
import {
  computeStoryboardTotalFrames,
  SceneSpec,
  StoryboardSpec,
} from "@renderer/shared/types";
import {
  AUDITED_BENCHMARK_ROWS,
  BLIND_STUDY_TRIALS,
  DATASET_V2_SUMMARY,
  isMotionFlowOnLeftForParticipant,
  SINGLE_SCENE_PRESETS,
  STORYBOARD_PRESETS,
  StudioPreset,
} from "./data/catalog";
import { COPY, Lang } from "./lib/i18n";
import {
  cloneScene,
  formatMfdsl,
  parseMfdsl,
  projectSceneConstraintsTs,
  scaleSceneLinearBaseline,
  validateSceneTs,
} from "./lib/mfdslEngine";

type ActiveView = "studio" | "lab";
type ProvenanceKind = "ref" | "projected" | "linear" | "elf" | "edited";
type VoteChoice = "left" | "tie" | "right";

interface TrialRatings {
  intent?: VoteChoice;
  hierarchy?: VoteChoice;
  rhythm?: VoteChoice;
  overall?: VoteChoice;
}

interface BridgeStatus {
  bridgeOnline: boolean;
  elfCheckpointReady: boolean;
  elfCheckpointMb: number;
  evalSummary: Record<string, any> | null;
}

function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>("zh");
  const t = COPY[lang];

  const [activeView, setActiveView] = useState<ActiveView>("studio");
  const [stageMode, setStageMode] = useState<"scene" | "storyboard">("scene");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("swiss");

  // Base 6s reference scene (for reproducible 6.0s -> 4.0s / 3.0s compression comparison)
  const [baseScene, setBaseScene] = useState<SceneSpec>(() =>
    cloneScene(SINGLE_SCENE_PRESETS[0].scene!)
  );
  const [activeScene, setActiveScene] = useState<SceneSpec>(() =>
    projectSceneConstraintsTs(cloneScene(SINGLE_SCENE_PRESETS[0].scene!), 90)
  );
  const [activeStoryboard, setActiveStoryboard] = useState<StoryboardSpec>(() =>
    JSON.parse(JSON.stringify(STORYBOARD_PRESETS[0].storyboard!))
  );

  const [briefText, setBriefText] = useState<string>(SINGLE_SCENE_PRESETS[0].briefZh);
  const [targetFrames, setTargetFrames] = useState<number>(90);
  const [previewNaiveConflict, setPreviewNaiveConflict] = useState<boolean>(false);
  const [provenance, setProvenance] = useState<ProvenanceKind>("projected");
  const [selectedLayerId, setSelectedLayerId] = useState<string>(
    SINGLE_SCENE_PRESETS[0].scene!.layers[0]?.id ?? ""
  );
  const [showOverlay, setShowOverlay] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentFrame, setCurrentFrame] = useState<number>(38);

  // MF-DSL drawer text & error feedback
  const [dslDraft, setDslDraft] = useState<string>(() =>
    formatMfdsl(SINGLE_SCENE_PRESETS[0].scene!, true)
  );
  const [dslError, setDslError] = useState<string | null>(null);
  const [copiedDsl, setCopiedDsl] = useState<boolean>(false);

  // Export menu & bridge status
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [exportingMp4, setExportingMp4] = useState<boolean>(false);
  const [bridge, setBridge] = useState<BridgeStatus>({
    bridgeOnline: false,
    elfCheckpointReady: false,
    elfCheckpointMb: 0,
    evalSummary: null,
  });

  // Double-blind A/B evaluation state
  const [participantId, setParticipantId] = useState<string>("P-01");
  const [participantGroup, setParticipantGroup] = useState<"expert" | "general">("expert");
  const [trialIndex, setTrialIndex] = useState<number>(0);
  const [unblinded, setUnblinded] = useState<boolean>(false);
  const [ratingsByTrial, setRatingsByTrial] = useState<Record<string, TrialRatings>>({});

  const playerRef = useRef<PlayerRef>(null);
  const leftAbPlayerRef = useRef<PlayerRef>(null);
  const rightAbPlayerRef = useRef<PlayerRef>(null);

  // Probe optional local Python bridge once on startup
  useEffect(() => {
    let cancelled = false;
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.bridgeOnline) {
          setBridge({
            bridgeOnline: true,
            elfCheckpointReady: Boolean(data.elfCheckpointReady),
            elfCheckpointMb: Number(data.elfCheckpointMb ?? 0),
            evalSummary: data.evalSummary ?? null,
          });
        }
      })
      .catch(() => {
        /* Standalone offline mode */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Track Remotion Player current frame cleanly
  useEffect(() => {
    const id = window.setInterval(() => {
      const f = playerRef.current?.getCurrentFrame();
      if (typeof f === "number") {
        setCurrentFrame(f);
      }
    }, 90);
    return () => window.clearInterval(id);
  }, [stageMode, selectedPresetId, targetFrames, previewNaiveConflict]);

  const activePreset: StudioPreset = useMemo(() => {
    const pool = stageMode === "scene" ? SINGLE_SCENE_PRESETS : STORYBOARD_PRESETS;
    return pool.find((p) => p.id === selectedPresetId) ?? pool[0];
  }, [stageMode, selectedPresetId]);

  // Naive linear-scale baseline computed continuously for the Tolerance Diff Timeline
  const naiveBaselineScene = useMemo(
    () => scaleSceneLinearBaseline(baseScene, targetFrames),
    [baseScene, targetFrames]
  );

  const displayedScene = previewNaiveConflict ? naiveBaselineScene : activeScene;
  const sharedMinReadable = activeScene.checks?.minReadableFrames ?? 60;

  const activeReport = useMemo(
    () =>
      validateSceneTs(
        displayedScene,
        Object.keys(displayedScene.slots),
        sharedMinReadable
      ),
    [displayedScene, sharedMinReadable]
  );
  const naiveReport = useMemo(
    () =>
      validateSceneTs(
        naiveBaselineScene,
        Object.keys(naiveBaselineScene.slots),
        sharedMinReadable
      ),
    [naiveBaselineScene, sharedMinReadable]
  );

  const totalStageFrames =
    stageMode === "scene"
      ? displayedScene.frames
      : computeStoryboardTotalFrames(activeStoryboard);

  const selectedLayer = useMemo(
    () =>
      displayedScene.layers.find((l) => l.id === selectedLayerId) ??
      displayedScene.layers[0],
    [displayedScene, selectedLayerId]
  );

  // Sync DSL editor whenever displayedScene updates smoothly
  useEffect(() => {
    setDslDraft(formatMfdsl(displayedScene, true));
    setDslError(null);
  }, [displayedScene]);

  const selectPreset = (preset: StudioPreset) => {
    setSelectedPresetId(preset.id);
    setBriefText(lang === "zh" ? preset.briefZh : preset.briefEn);
    setPreviewNaiveConflict(false);

    if (preset.kind === "scene" && preset.scene) {
      setStageMode("scene");
      const fresh = cloneScene(preset.scene);
      setBaseScene(fresh);
      setActiveScene(cloneScene(fresh));
      setTargetFrames(fresh.frames);
      setProvenance("ref");
      setSelectedLayerId(fresh.layers[0]?.id ?? "");
      playerRef.current?.seekTo(24);
    } else if (preset.kind === "storyboard" && preset.storyboard) {
      setStageMode("storyboard");
      setActiveStoryboard(JSON.parse(JSON.stringify(preset.storyboard)));
      setProvenance("ref");
      playerRef.current?.seekTo(18);
    }
  };

  // Switch brief language smoothly only if untouched from preset default
  useEffect(() => {
    setBriefText((prev) => {
      if (prev === activePreset.briefZh || prev === activePreset.briefEn) {
        return lang === "zh" ? activePreset.briefZh : activePreset.briefEn;
      }
      return prev;
    });
  }, [lang, activePreset]);

  const handleDurationChange = (newFrames: number) => {
    setTargetFrames(newFrames);
    setPreviewNaiveConflict(false);
    if (newFrames === baseScene.frames) {
      const restored = cloneScene(baseScene);
      restored.slots = { ...activeScene.slots };
      const projected = projectSceneConstraintsTs(restored, newFrames);
      setActiveScene(projected);
      setProvenance("ref");
    } else {
      const withCurrentSlots = cloneScene(baseScene);
      withCurrentSlots.slots = { ...activeScene.slots };
      const projected = projectSceneConstraintsTs(withCurrentSlots, newFrames);
      setActiveScene(projected);
      setProvenance("projected");
    }
    playerRef.current?.seekTo(Math.min(24, newFrames - 1));
  };

  const handlePrimarySynthesize = () => {
    // Match brief keywords to style if user typed a new style cue, then run <1ms constraint projection
    const lower = briefText.toLowerCase();
    let baseForSynth = cloneScene(baseScene);
    const matchedPreset = SINGLE_SCENE_PRESETS.find((p) => {
      if (p.id === "swiss" && (lower.includes("瑞士") || lower.includes("swiss"))) return true;
      if (p.id === "bauhaus" && (lower.includes("包豪斯") || lower.includes("bauhaus"))) return true;
      if (p.id === "blueprint" && (lower.includes("蓝图") || lower.includes("blueprint"))) return true;
      if (p.id === "keynote" && (lower.includes("发布") || lower.includes("keynote"))) return true;
      if (p.id === "riso" && (lower.includes("丝网") || lower.includes("套印") || lower.includes("riso"))) return true;
      if (p.id === "ink" && (lower.includes("水墨") || lower.includes("宣纸") || lower.includes("ink"))) return true;
      if (p.id === "onda" && (lower.includes("2.5d") || lower.includes("三幕") || lower.includes("bento"))) return true;
      return false;
    });

    if (stageMode === "storyboard") {
      setStageMode("scene");
    }

    if (matchedPreset && matchedPreset.id !== selectedPresetId && matchedPreset.scene) {
      setSelectedPresetId(matchedPreset.id);
      baseForSynth = cloneScene(matchedPreset.scene);
      setBaseScene(cloneScene(matchedPreset.scene));
      setSelectedLayerId(baseForSynth.layers[0]?.id ?? "");
    } else {
      baseForSynth.slots = { ...activeScene.slots };
    }

    const projected = projectSceneConstraintsTs(baseForSynth, targetFrames);
    setPreviewNaiveConflict(false);
    setActiveScene(projected);
    setProvenance(targetFrames === baseForSynth.frames ? "projected" : "projected");
    playerRef.current?.seekTo(18);
    playerRef.current?.play();
    setIsPlaying(true);
  };

  const handleSlotEdit = (slotKey: string, value: string) => {
    setPreviewNaiveConflict(false);
    const next = cloneScene(activeScene);
    next.slots[slotKey] = value;
    const nextBase = cloneScene(baseScene);
    nextBase.slots[slotKey] = value;
    setBaseScene(nextBase);
    setActiveScene(next);
    setProvenance("edited");
  };

  const handleInlineCopyEdit = (
    layerId: string,
    field: "text" | "sub",
    value: string
  ) => {
    setPreviewNaiveConflict(false);
    const next = cloneScene(activeScene);
    const lyr = next.layers.find((l) => l.id === layerId);
    if (lyr) lyr[field] = value;
    const nextBase = cloneScene(baseScene);
    const bLyr = nextBase.layers.find((l) => l.id === layerId);
    if (bLyr) bLyr[field] = value;
    setBaseScene(nextBase);
    setActiveScene(next);
    setProvenance("edited");
  };

  const handleLayerTune = (
    patch: Partial<{ cx: number; cy: number; show0: number; show1: number; fontPx: number }>
  ) => {
    if (!selectedLayer) return;
    setPreviewNaiveConflict(false);
    const next = cloneScene(activeScene);
    const target = next.layers.find((l) => l.id === selectedLayer.id);
    if (!target) return;
    const curCenter = target.center ?? [0.5, 0.5];
    if (patch.cx !== undefined || patch.cy !== undefined) {
      target.center = [
        patch.cx !== undefined ? patch.cx : curCenter[0],
        patch.cy !== undefined ? patch.cy : curCenter[1],
      ];
    }
    if (patch.show0 !== undefined || patch.show1 !== undefined) {
      const s0 = patch.show0 !== undefined ? patch.show0 : target.show[0];
      const s1 = patch.show1 !== undefined ? patch.show1 : target.show[1];
      target.show = [Math.min(s0, s1 - 1), Math.max(s0 + 1, s1)];
    }
    if (patch.fontPx !== undefined) {
      target.fontPx = patch.fontPx;
    }
    setActiveScene(next);
    setProvenance("edited");
  };

  const handleAutoProjectRepair = () => {
    const source = previewNaiveConflict ? naiveBaselineScene : activeScene;
    const repaired = projectSceneConstraintsTs(source, source.frames);
    setPreviewNaiveConflict(false);
    setActiveScene(repaired);
    setProvenance("projected");
  };

  const handleApplyDsl = () => {
    try {
      const parsed = parseMfdsl(dslDraft, activeScene.slots);
      setPreviewNaiveConflict(false);
      setActiveScene(parsed);
      setTargetFrames(parsed.frames);
      setProvenance("edited");
      setDslError(null);
    } catch (err) {
      setDslError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExportMp4 = async () => {
    setExportOpen(false);
    if (!bridge.bridgeOnline) {
      setExportToast(t.mp4NeedBridge);
      window.setTimeout(() => setExportToast(null), 5200);
      return;
    }
    setExportingMp4(true);
    try {
      const payload =
        stageMode === "scene"
          ? { scene: displayedScene, filename: `studio_${selectedPresetId}_${displayedScene.frames}f.mp4` }
          : {
              storyboard: activeStoryboard,
              filename: `studio_${selectedPresetId}_${Math.round(totalStageFrames / activeStoryboard.fps)}s.mp4`,
            };
      const res = await fetch("/api/export-mp4", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setExportToast(data.ok ? `${t.mp4Success} (${data.outputPath})` : String(data.error));
    } catch (err) {
      setExportToast(err instanceof Error ? err.message : String(err));
    } finally {
      setExportingMp4(false);
      window.setTimeout(() => setExportToast(null), 5500);
    }
  };

  const scrubToFrame = (f: number) => {
    const clamped = Math.max(0, Math.min(totalStageFrames - 1, Math.round(f)));
    playerRef.current?.pause();
    playerRef.current?.seekTo(clamped);
    setCurrentFrame(clamped);
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (!playerRef.current) return;
    if (isPlaying) {
      playerRef.current.pause();
      setIsPlaying(false);
    } else {
      playerRef.current.play();
      setIsPlaying(true);
    }
  };

  // Provenance pill text
  const provenanceLabel =
    provenance === "linear" || previewNaiveConflict
      ? t.stageProvenanceLinearWarn
      : provenance === "projected"
        ? t.stageProvenanceProjected
        : provenance === "elf"
          ? t.stageProvenanceElfLive
          : provenance === "edited"
            ? t.stageProvenanceEdited
            : t.stageProvenanceRef;

  // A/B Blind Lab helpers (deterministic per-participant seeded Left/Right randomization)
  const activeStimulus = BLIND_STUDY_TRIALS[trialIndex];
  const mfOnLeftForCurrent = useMemo(
    () => isMotionFlowOnLeftForParticipant(participantId, activeStimulus.id),
    [participantId, activeStimulus.id]
  );
  const activeLeftScene = mfOnLeftForCurrent
    ? activeStimulus.guidedScene
    : activeStimulus.baselineScene;
  const activeRightScene = mfOnLeftForCurrent
    ? activeStimulus.baselineScene
    : activeStimulus.guidedScene;
  const activeLeftProv = mfOnLeftForCurrent
    ? lang === "zh"
      ? activeStimulus.guidedProvenanceZh
      : activeStimulus.guidedProvenanceEn
    : lang === "zh"
      ? activeStimulus.baselineProvenanceZh
      : activeStimulus.baselineProvenanceEn;
  const activeRightProv = mfOnLeftForCurrent
    ? lang === "zh"
      ? activeStimulus.baselineProvenanceZh
      : activeStimulus.baselineProvenanceEn
    : lang === "zh"
      ? activeStimulus.guidedProvenanceZh
      : activeStimulus.guidedProvenanceEn;

  const currentRatings = ratingsByTrial[activeStimulus.id] ?? {};
  const completedTrialsCount = BLIND_STUDY_TRIALS.filter((tr) => {
    const r = ratingsByTrial[tr.id];
    return Boolean(r?.intent && r?.hierarchy && r?.rhythm && r?.overall);
  }).length;

  const setVote = (axis: keyof TrialRatings, choice: VoteChoice) => {
    setRatingsByTrial((prev) => ({
      ...prev,
      [activeStimulus.id]: {
        ...prev[activeStimulus.id],
        [axis]: choice,
      },
    }));
  };

  const exportBlindStudyCsv = () => {
    const header = [
      "participant_id",
      "cohort",
      "trial_id",
      "style_tag",
      "motionflow_position",
      "vote_intent",
      "vote_hierarchy",
      "vote_rhythm",
      "vote_overall",
      "overall_prefers_motionflow",
    ].join(",");
    const rows = BLIND_STUDY_TRIALS.map((tr) => {
      const r = ratingsByTrial[tr.id] ?? {};
      const mfLeft = isMotionFlowOnLeftForParticipant(participantId, tr.id);
      const mfSide: VoteChoice = mfLeft ? "left" : "right";
      const prefersMf =
        !r.overall ? "" : r.overall === "tie" ? "tie" : r.overall === mfSide ? "1" : "0";
      return [
        participantId,
        participantGroup,
        tr.id,
        `"${tr.styleTag}"`,
        mfLeft ? "Alpha_Left" : "Beta_Right",
        r.intent ?? "",
        r.hierarchy ?? "",
        r.rhythm ?? "",
        r.overall ?? "",
        prefersMf,
      ].join(",");
    });
    downloadTextFile(
      `motionflow_ab_study_${participantId}.csv`,
      [header, ...rows].join("\n"),
      "text/csv;charset=utf-8"
    );
  };

  const exportBlindStudyJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      participantId,
      cohort: participantGroup,
      completedTrials: completedTrialsCount,
      totalTrials: BLIND_STUDY_TRIALS.length,
      trials: BLIND_STUDY_TRIALS.map((tr) => {
        const mfLeft = isMotionFlowOnLeftForParticipant(participantId, tr.id);
        return {
          trialId: tr.id,
          styleTag: tr.styleTag,
          durationFrames: tr.durationFrames,
          motionFlowPosition: mfLeft ? "left" : "right",
          ratings: ratingsByTrial[tr.id] ?? {},
        };
      }),
    };
    downloadTextFile(
      `motionflow_ab_study_${participantId}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8"
    );
  };

  // Beat grid ticks every 15 frames (120 BPM @ 30fps) + calibrated scale labels
  const beatTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let f = 15; f < displayedScene.frames; f += 15) {
      ticks.push((f / displayedScene.frames) * 100);
    }
    return ticks;
  }, [displayedScene.frames]);

  const rulerMarks = useMemo(() => {
    const total = displayedScene.frames;
    const step = total <= 90 ? 15 : 30;
    const marks: Array<{ frame: number; pct: number }> = [];
    for (let f = 0; f <= total; f += step) {
      marks.push({ frame: f, pct: (f / Math.max(1, total)) * 100 });
    }
    if (marks[marks.length - 1]?.frame !== total) {
      marks.push({ frame: total, pct: 100 });
    }
    return marks;
  }, [displayedScene.frames]);

  return (
    <div className="atelier-app">
      {/* Sculpted Rounded Floating Atelier Top Bar */}
      <header className="atelier-topbar">
        <div className="brand-cluster">
          <span className="brand-emblem" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <rect x="2.5" y="4" width="8.5" height="8.5" rx="4.25" fill="#C83C1E" />
              <rect x="13" y="4" width="8.5" height="16" rx="4.25" fill="#12469C" />
              <rect x="2.5" y="14.5" width="8.5" height="5.5" rx="2.75" fill="#18191C" />
            </svg>
          </span>
          <div className="brand-titles">
            <h1 className="brand-name">{t.appName}</h1>
            <span className="brand-meta">{t.appMeta}</span>
          </div>
        </div>

        <nav className="nav-segmented" aria-label="Primary Workspace Switch">
          <button
            type="button"
            className={`nav-pill ${activeView === "studio" ? "active" : ""}`}
            onClick={() => setActiveView("studio")}
          >
            <Layers size={15} strokeWidth={1.8} />
            {t.navStudio}
          </button>
          <button
            type="button"
            className={`nav-pill ${activeView === "lab" ? "active" : ""}`}
            onClick={() => setActiveView("lab")}
          >
            <Compass size={15} strokeWidth={1.8} />
            {t.navLab}
          </button>
        </nav>

        <div className="topbar-actions">
          <span className={`status-pill ${bridge.bridgeOnline ? "live" : ""}`}>
            <span className="status-dot" />
            {bridge.bridgeOnline
              ? bridge.elfCheckpointReady
                ? `${t.bridgeOnlineElf} (${bridge.elfCheckpointMb}MB)`
                : t.bridgeOnlinePy
              : t.bridgeOffline}
          </span>

          <button
            type="button"
            className="pill-btn"
            onClick={() => setLang((prev) => (prev === "zh" ? "en" : "zh"))}
          >
            {lang === "zh" ? "EN / 中文" : "中文 / EN"}
          </button>

          <div className="export-dropdown-wrap">
            <button
              type="button"
              className="pill-btn cobalt"
              disabled={exportingMp4}
              onClick={() => setExportOpen((o) => !o)}
            >
              <Download size={15} strokeWidth={1.8} />
              {exportingMp4 ? t.exportingMp4 : t.exportMenu}
            </button>
            {exportOpen && (
              <div className="export-popover" role="menu">
                {stageMode === "scene" && (
                  <button
                    type="button"
                    className="export-item"
                    onClick={() => {
                      setExportOpen(false);
                      downloadTextFile(
                        `${selectedPresetId}_${displayedScene.frames}f.mfdsl`,
                        formatMfdsl(displayedScene, false)
                      );
                    }}
                  >
                    <Code2 size={15} strokeWidth={1.8} />
                    {t.exportMfdsl}
                  </button>
                )}
                <button
                  type="button"
                  className="export-item"
                  onClick={() => {
                    setExportOpen(false);
                    const data =
                      stageMode === "scene" ? displayedScene : activeStoryboard;
                    downloadTextFile(
                      `${selectedPresetId}.json`,
                      JSON.stringify(data, null, 2),
                      "application/json;charset=utf-8"
                    );
                  }}
                >
                  <Layers size={15} strokeWidth={1.8} />
                  {t.exportJson}
                </button>
                <button
                  type="button"
                  className="export-item"
                  onClick={handleExportMp4}
                >
                  <Film size={15} strokeWidth={1.8} />
                  {t.exportMp4}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {exportToast && (
        <div>
          <span className="toast-banner">
            <Check size={15} strokeWidth={1.9} />
            {exportToast}
          </span>
        </div>
      )}

      {activeView === "studio" ? (
        <main className="studio-grid">
          {/* LEFT COLUMN: Brief Composer Card + Style & Locked Slots Card */}
          <div className="studio-left-col">
            <section className="atelier-shell brief-composer-card" aria-label={t.briefHeading}>
              <div className="section-header">
                <h2 className="section-title">{t.briefHeading}</h2>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                  onClick={() => selectPreset(activePreset)}
                >
                  <RotateCcw size={13} strokeWidth={1.8} />
                  {t.resetPresetBtn}
                </button>
              </div>

              <textarea
                className="brief-textarea"
                value={briefText}
                onChange={(e) => setBriefText(e.target.value)}
                placeholder={t.briefPlaceholder}
                aria-label={t.briefHeading}
              />

              <button
                id="studio-primary-action"
                type="button"
                className="primary-cta-btn"
                onClick={handlePrimarySynthesize}
              >
                <Sparkles size={16} strokeWidth={1.9} />
                {targetFrames !== baseScene.frames ? t.primaryRechoreoBtn : t.primaryGenerateBtn}
              </button>
            </section>

            <section className="atelier-shell style-slots-card" aria-label={t.styleGalleryHeading}>
              <div className="section-header">
                <h2 className="section-title" style={{ fontSize: "0.96rem" }}>
                  {t.styleGalleryHeading}
                </h2>
              </div>

              <div className="mode-switch-row">
                <button
                  type="button"
                  className={`mode-chip ${stageMode === "scene" ? "active" : ""}`}
                  onClick={() => selectPreset(SINGLE_SCENE_PRESETS[0])}
                >
                  <Sparkles size={13} strokeWidth={1.8} />
                  {t.modeSingleLabel}
                </button>
                <button
                  type="button"
                  className={`mode-chip ${stageMode === "storyboard" ? "active" : ""}`}
                  onClick={() => selectPreset(STORYBOARD_PRESETS[0])}
                >
                  <Film size={13} strokeWidth={1.8} />
                  {t.modeStoryboardLabel}
                </button>
              </div>

              <div className="style-swatch-grid">
                {(stageMode === "scene" ? SINGLE_SCENE_PRESETS : STORYBOARD_PRESETS).map(
                  (preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`style-pill ${selectedPresetId === preset.id ? "active" : ""}`}
                      onClick={() => selectPreset(preset)}
                    >
                      <span className="pigment-trio" aria-hidden="true">
                        {preset.swatches.map((hex, i) => (
                          <span
                            key={`${preset.id}-c-${i}`}
                            className="pigment-drop"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <span className="style-pill-text">
                        <span className="style-pill-name">
                          {lang === "zh" ? preset.nameZh : preset.nameEn}
                        </span>
                        <span className="style-pill-code code-mono">{preset.code}</span>
                      </span>
                    </button>
                  )
                )}
              </div>

              {stageMode === "scene" && (
                <div className="subsection-block">
                  <div className="section-header">
                    <h3 className="section-title" style={{ fontSize: "0.94rem" }}>
                      {t.slotsHeading}
                    </h3>
                    <span className="status-pill tabular" style={{ padding: "3px 9px" }}>
                      <Lock size={12} strokeWidth={1.8} />
                      {Object.keys(displayedScene.slots).length > 0
                        ? Object.keys(displayedScene.slots).length
                        : displayedScene.layers.filter((l) => l.text || l.sub).length}{" "}
                      {t.slotLockedTag}
                    </span>
                  </div>
                  <p className="section-sub">{t.slotsHint}</p>

                  <div className="slots-list">
                    {Object.keys(displayedScene.slots).length > 0
                      ? Object.entries(displayedScene.slots).map(([key, val]) => (
                          <label key={key} className="slot-capsule">
                            <span className="slot-meta-row">
                              <span className="code-mono">{key}</span>
                              <span>{t.slotLockedTag}</span>
                            </span>
                            <input
                              className="slot-input"
                              type="text"
                              value={val}
                              onChange={(e) => handleSlotEdit(key, e.target.value)}
                            />
                          </label>
                        ))
                      : displayedScene.layers
                          .filter((l) => l.text !== undefined || l.sub !== undefined)
                          .flatMap((l) => {
                            const rows: React.ReactNode[] = [];
                            if (l.text !== undefined) {
                              rows.push(
                                <label key={`${l.id}.text`} className="slot-capsule">
                                  <span className="slot-meta-row">
                                    <span className="code-mono">{`${l.id}.text`}</span>
                                    <span>MF-DSL v0.2</span>
                                  </span>
                                  <input
                                    className="slot-input"
                                    type="text"
                                    value={l.text}
                                    onChange={(e) =>
                                      handleInlineCopyEdit(l.id, "text", e.target.value)
                                    }
                                  />
                                </label>
                              );
                            }
                            if (l.sub !== undefined) {
                              rows.push(
                                <label key={`${l.id}.sub`} className="slot-capsule">
                                  <span className="slot-meta-row">
                                    <span className="code-mono">{`${l.id}.sub`}</span>
                                    <span>MF-DSL v0.2</span>
                                  </span>
                                  <input
                                    className="slot-input"
                                    type="text"
                                    value={l.sub}
                                    onChange={(e) =>
                                      handleInlineCopyEdit(l.id, "sub", e.target.value)
                                    }
                                  />
                                </label>
                              );
                            }
                            return rows;
                          })}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* CENTER WORKBENCH (#studio-thesis-stage): 30fps Vector Stage + Capsule Tolerance Diff Timeline */}
          <section id="studio-thesis-stage" className="center-workbench">
            <div className="stage-well">
              <div className="stage-topbar">
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span
                    className={`provenance-badge ${
                      previewNaiveConflict || !activeReport.valid
                        ? "warn"
                        : provenance === "projected"
                          ? "projected"
                          : ""
                    }`}
                  >
                    {previewNaiveConflict || !activeReport.valid ? (
                      <AlertTriangle size={14} strokeWidth={1.9} />
                    ) : (
                      <ShieldCheck size={14} strokeWidth={1.9} />
                    )}
                    {provenanceLabel}
                  </span>
                  <span className="audio-tag">
                    <Music2 size={14} strokeWidth={1.8} />
                    {lang === "zh" ? activePreset.audioStyleZh : activePreset.audioStyleEn}
                  </span>
                </div>

                <button
                  type="button"
                  className={`pill-btn ${showOverlay ? "cobalt" : ""}`}
                  style={{ padding: "5px 12px", fontSize: "0.78rem" }}
                  onClick={() => setShowOverlay((v) => !v)}
                >
                  {showOverlay ? (
                    <Eye size={14} strokeWidth={1.8} />
                  ) : (
                    <EyeOff size={14} strokeWidth={1.8} />
                  )}
                  {t.overlayToggle}
                </button>
              </div>

              <div className="stage-plinth">
                {stageMode === "scene" ? (
                  <Player
                    ref={playerRef}
                    component={MotionFlowCanvas}
                    inputProps={{
                      scene: displayedScene,
                      showDebugOverlay: showOverlay || previewNaiveConflict,
                    }}
                    durationInFrames={Math.max(1, displayedScene.frames)}
                    compositionWidth={displayedScene.size[0]}
                    compositionHeight={displayedScene.size[1]}
                    fps={displayedScene.fps}
                    initialFrame={38}
                    style={{ width: "100%", height: "100%" }}
                    loop
                    acknowledgeRemotionLicense
                  />
                ) : (
                  <Player
                    ref={playerRef}
                    component={MotionFlowStoryboard}
                    inputProps={{
                      storyboard: activeStoryboard,
                      showDebugOverlay: showOverlay,
                    }}
                    durationInFrames={Math.max(1, totalStageFrames)}
                    compositionWidth={activeStoryboard.size[0]}
                    compositionHeight={activeStoryboard.size[1]}
                    fps={activeStoryboard.fps}
                    initialFrame={28}
                    style={{ width: "100%", height: "100%" }}
                    loop
                    acknowledgeRemotionLicense
                  />
                )}
              </div>

              <div className="transport-bar">
                <div className="transport-left">
                  <button
                    type="button"
                    className="icon-circle-btn"
                    onClick={togglePlay}
                    aria-label={isPlaying ? t.pauseBtn : t.playBtn}
                  >
                    {isPlaying ? (
                      <Pause size={15} strokeWidth={2} />
                    ) : (
                      <Play size={15} strokeWidth={2} />
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-circle-btn subtle"
                    onClick={() => scrubToFrame(0)}
                    aria-label={t.restartBtn}
                  >
                    <RotateCcw size={14} strokeWidth={1.9} />
                  </button>
                  <span className="timecode-readout code-mono">
                    F{String(currentFrame).padStart(3, "0")} / {totalStageFrames}
                    {t.frameUnit} ({(currentFrame / 30).toFixed(2)}s)
                  </span>
                </div>

                <input
                  className="scrubber-range"
                  type="range"
                  min={0}
                  max={Math.max(1, totalStageFrames - 1)}
                  value={Math.min(currentFrame, Math.max(0, totalStageFrames - 1))}
                  onChange={(e) => scrubToFrame(Number(e.target.value))}
                  aria-label="Timeline Frame Scrubber"
                />

                <div className="transport-right">
                  <span className="timecode-readout tabular">{t.fpsUnit}</span>
                </div>
              </div>
            </div>

            {/* Signature Sculpted Capsule Tolerance Diff Timeline */}
            <div className="atelier-shell">
              {stageMode === "scene" ? (
                <>
                  <div className="timeline-controls-row">
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                      <h2 className="section-title">{t.timelineHeading}</h2>
                      <span className="section-sub tabular">{t.beatGridNote}</span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.79rem", fontWeight: 600, color: "var(--color-ink-secondary)" }}>
                        {t.durationLabel}
                      </span>
                      <div className="duration-segmented">
                        {[
                          { frames: 180, label: "6.0s · 180f" },
                          { frames: 120, label: "4.0s · 120f" },
                          { frames: 108, label: "3.6s · 108f" },
                          { frames: 90, label: "3.0s · 90f" },
                        ].map((opt) => (
                          <button
                            key={opt.frames}
                            type="button"
                            className={`duration-pill tabular ${
                              targetFrames === opt.frames ? "active" : ""
                            }`}
                            onClick={() => handleDurationChange(opt.frames)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {targetFrames < baseScene.frames && (
                        <button
                          type="button"
                          className={`pill-btn ${previewNaiveConflict ? "vermilion" : ""}`}
                          style={{ padding: "5px 12px", fontSize: "0.78rem" }}
                          onClick={() => {
                            const next = !previewNaiveConflict;
                            setPreviewNaiveConflict(next);
                            if (next && naiveReport.firstConflictFrame !== null) {
                              scrubToFrame(naiveReport.firstConflictFrame);
                            }
                          }}
                        >
                          <ArrowLeftRight size={13} strokeWidth={1.8} />
                          {t.compareBaselineToggle}
                        </button>
                      )}
                    </div>
                  </div>

                  {previewNaiveConflict && (
                    <div className="conflict-alert-strip">
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
                        <AlertTriangle size={15} strokeWidth={1.9} />
                        {t.viewingConflictBanner}
                      </span>
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ padding: "4px 11px", fontSize: "0.76rem" }}
                        onClick={() => setPreviewNaiveConflict(false)}
                      >
                        {t.restoreGuidedBtn}
                      </button>
                    </div>
                  )}

                  {/* Dual Comparison Rail with Calibrated 120 BPM Frame/Beat Scale Ruler */}
                  <div className="tolerance-compare-rail">
                    <div className="beat-scale-ruler">
                      <span className="lane-label" style={{ fontSize: "0.72rem" }}>
                        {t.rulerUnitLabel}
                      </span>
                      <div className="ruler-track">
                        {rulerMarks.map((mk) => (
                          <span
                            key={`rm-${mk.frame}`}
                            className="ruler-mark code-mono"
                            style={{ left: `${mk.pct}%` }}
                          >
                            {mk.frame}f
                          </span>
                        ))}
                      </div>
                      <span
                        className="code-mono"
                        style={{
                          fontSize: "0.68rem",
                          color: "var(--color-ink-muted)",
                          textAlign: "right",
                        }}
                      >
                        120BPM
                      </span>
                    </div>

                    <div className="compare-lane">
                      <span className="lane-label">{t.trackMotionFlow}</span>
                      <div
                        className="capsule-track"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
                          scrubToFrame(ratio * activeScene.frames);
                        }}
                      >
                        {beatTicks.map((pct, idx) => (
                          <span
                            key={`bt-mf-${idx}`}
                            className="beat-tick"
                            style={{ left: `${pct}%` }}
                          />
                        ))}
                        <span
                          className="capsule-bar celadon"
                          style={{ left: "1%", width: "98%" }}
                        >
                          0 {t.metricCollisions} · ≥{sharedMinReadable}f PASS
                        </span>
                        <span
                          className="playhead-needle"
                          style={{
                            left: `${(currentFrame / Math.max(1, displayedScene.frames)) * 100}%`,
                          }}
                        />
                      </div>
                      <span className="verdict-pill pass tabular">PASS</span>
                    </div>

                    <div className="compare-lane">
                      <span className="lane-label">{t.trackNaiveBaseline}</span>
                      <div
                        className="capsule-track"
                        onClick={() => {
                          if (naiveReport.firstConflictFrame !== null) {
                            setPreviewNaiveConflict(true);
                            scrubToFrame(naiveReport.firstConflictFrame);
                          }
                        }}
                      >
                        {beatTicks.map((pct, idx) => (
                          <span
                            key={`bt-nv-${idx}`}
                            className="beat-tick"
                            style={{ left: `${pct}%` }}
                          />
                        ))}
                        {naiveReport.valid ? (
                          <span
                            className="capsule-bar stone"
                            style={{ left: "1%", width: "98%" }}
                          >
                            {t.noConflictNote}
                          </span>
                        ) : (
                          naiveReport.issues.slice(0, 2).map((iss, idx) => {
                            const fStart = iss.firstFrame ?? 0;
                            const fSpan = Math.max(16, iss.frameCount ?? 26);
                            const leftPct = Math.min(
                              78,
                              (fStart / Math.max(1, naiveBaselineScene.frames)) * 100
                            );
                            const widthPct = Math.max(
                              22,
                              Math.min(100 - leftPct, (fSpan / Math.max(1, naiveBaselineScene.frames)) * 100)
                            );
                            return (
                              <span
                                key={`iss-bar-${idx}`}
                                className="capsule-bar vermilion-conflict code-mono"
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              >
                                {iss.code === "FORBIDDEN_OVERLAP"
                                  ? `OVERLAP F${String(fStart).padStart(3, "0")}`
                                  : `HOLD ${iss.frameCount ?? 0}F < ${naiveReport.minReadableRequired}F`}
                              </span>
                            );
                          })
                        )}
                      </div>
                      {naiveReport.valid ? (
                        <span className="verdict-pill pass tabular">OK</span>
                      ) : (
                        <button
                          type="button"
                          className="verdict-pill fail tabular"
                          style={{ border: "none", cursor: "pointer" }}
                          onClick={() => {
                            setPreviewNaiveConflict(true);
                            if (naiveReport.firstConflictFrame !== null) {
                              scrubToFrame(naiveReport.firstConflictFrame);
                            }
                          }}
                        >
                          {naiveReport.issues.length} FAIL
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-Layer Sculpted Capsule Tracks */}
                  <div className="layer-tracks-stack">
                    {displayedScene.layers.map((layer) => {
                      const leftPct =
                        (layer.show[0] / Math.max(1, displayedScene.frames)) * 100;
                      const widthPct = Math.max(
                        6,
                        ((layer.show[1] - layer.show[0]) /
                          Math.max(1, displayedScene.frames)) *
                          100
                      );
                      const hasLayerIssue = activeReport.issues.some((iss) =>
                        iss.layers?.includes(layer.id)
                      );
                      const isSelected = selectedLayer?.id === layer.id;

                      return (
                        <div
                          key={layer.id}
                          className={`layer-track-row ${isSelected ? "selected" : ""}`}
                          onClick={() => setSelectedLayerId(layer.id)}
                        >
                          <span className="lane-label code-mono">{layer.id}</span>
                          <div
                            className="capsule-track"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLayerId(layer.id);
                              const rect = e.currentTarget.getBoundingClientRect();
                              const ratio =
                                (e.clientX - rect.left) / Math.max(1, rect.width);
                              scrubToFrame(ratio * displayedScene.frames);
                            }}
                          >
                            {beatTicks.map((pct, idx) => (
                              <span
                                key={`lt-${layer.id}-${idx}`}
                                className="beat-tick"
                                style={{ left: `${pct}%` }}
                              />
                            ))}
                            <span
                              className={`capsule-bar ${
                                hasLayerIssue
                                  ? "vermilion-conflict"
                                  : isSelected
                                    ? "cobalt"
                                    : "stone"
                              }`}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            >
                              {layer.kind}
                              {layer.slot ? ` · ${layer.slot}` : ""}
                            </span>
                            <span
                              className="playhead-needle"
                              style={{
                                left: `${
                                  (currentFrame / Math.max(1, displayedScene.frames)) * 100
                                }%`,
                              }}
                            />
                          </div>
                          <span
                            className="code-mono"
                            style={{
                              fontSize: "0.73rem",
                              color: "var(--color-ink-secondary)",
                              textAlign: "right",
                            }}
                          >
                            {layer.show[0]}..{layer.show[1]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div className="section-header">
                    <h2 className="section-title">{t.storyboardShotsLabel}</h2>
                    <span className="status-pill tabular">
                      {activeStoryboard.shots.length} {t.shotsUnit} · {totalStageFrames}f (
                      {(totalStageFrames / activeStoryboard.fps).toFixed(1)}s)
                    </span>
                  </div>
                  <div className="shot-pills-strip">
                    {(() => {
                      let cursor = 0;
                      return activeStoryboard.shots.map((shot, idx) => {
                        const startF = cursor;
                        const isLast = idx === activeStoryboard.shots.length - 1;
                        const overlap =
                          !isLast && shot.transition && shot.transition !== "none"
                            ? shot.transitionFrames ?? 18
                            : 0;
                        cursor += shot.scene.frames - overlap;
                        return (
                          <button
                            key={shot.id}
                            type="button"
                            className="shot-capsule-card"
                            onClick={() => scrubToFrame(startF + 16)}
                          >
                            <span
                              style={{
                                fontSize: "0.8rem",
                                fontWeight: 700,
                                color: "var(--color-ink)",
                              }}
                            >
                              {shot.title ?? shot.id}
                            </span>
                            <span
                              className="code-mono"
                              style={{
                                fontSize: "0.72rem",
                                color: "var(--color-ink-secondary)",
                              }}
                            >
                              F{startF}..{startF + shot.scene.frames} ·{" "}
                              {shot.transition ?? "cut"}
                            </span>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* RIGHT COLUMN: Per-Frame Geometric Clearance, Layer Fine-Tuner, Bidirectional MF-DSL */}
          <aside className="atelier-shell studio-right-col" aria-label={t.clearanceHeading}>
            <div className="section-header">
              <h2 className="section-title">{t.clearanceHeading}</h2>
              <span
                className={`verdict-pill ${activeReport.valid ? "pass" : "fail"}`}
              >
                {activeReport.valid ? (
                  <ShieldCheck size={13} strokeWidth={2} />
                ) : (
                  <AlertTriangle size={13} strokeWidth={2} />
                )}
                {activeReport.valid ? "PASS" : "CONFLICT"}
              </span>
            </div>

            <div className="clearance-grid">
              <div
                className={`gauge-tile ${
                  activeReport.issues.some((i) => i.code === "SAFE_AREA_VIOLATION")
                    ? "alert"
                    : ""
                }`}
              >
                <span className="gauge-label">{t.metricSafeMargin}</span>
                <span className="gauge-value tabular">
                  {(displayedScene.safe * 100).toFixed(1)}%
                </span>
              </div>

              <div
                className={`gauge-tile ${
                  activeReport.collidingFrameCount > 0 ? "alert" : ""
                }`}
              >
                <span className="gauge-label">{t.metricCollisions}</span>
                <span className="gauge-value tabular">
                  {activeReport.collidingFrameCount} {t.frameUnit}
                </span>
              </div>

              <div
                className={`gauge-tile ${
                  activeReport.minReadableObserved < activeReport.minReadableRequired
                    ? "alert"
                    : ""
                }`}
              >
                <span className="gauge-label">{t.metricMinReadable}</span>
                <span className="gauge-value tabular">
                  {activeReport.minReadableObserved}f / {activeReport.minReadableRequired}f
                </span>
              </div>

              <div
                className={`gauge-tile ${
                  activeReport.boundSlotsCount < activeReport.totalSlotsCount
                    ? "alert"
                    : ""
                }`}
              >
                <span className="gauge-label">{t.metricSlotsBound}</span>
                <span className="gauge-value tabular">
                  {activeReport.boundSlotsCount} / {activeReport.totalSlotsCount}
                </span>
              </div>
            </div>

            {!activeReport.valid && (
              <div className="issues-stack">
                {activeReport.issues.slice(0, 3).map((iss, idx) => (
                  <div key={`iss-msg-${idx}`} className="issue-capsule">
                    <AlertTriangle
                      size={14}
                      strokeWidth={1.9}
                      style={{ flexShrink: 0, marginTop: "2px" }}
                    />
                    <span>{lang === "zh" ? iss.message : iss.messageEn}</span>
                  </div>
                ))}
                <button
                  type="button"
                  className="pill-btn cobalt"
                  style={{ justifyContent: "center", width: "100%" }}
                  onClick={handleAutoProjectRepair}
                >
                  <Wand2 size={14} strokeWidth={1.9} />
                  {t.autoProjectBtn}
                </button>
              </div>
            )}

            {stageMode === "scene" && selectedLayer && (
              <div className="subsection-block">
                <div className="section-header">
                  <h3 className="section-title" style={{ fontSize: "0.94rem" }}>
                    {t.layerTunerHeading}
                  </h3>
                  <span className="code-mono" style={{ fontSize: "0.76rem", fontWeight: 600 }}>
                    {selectedLayer.id}
                  </span>
                </div>

                <div className="tuner-controls">
                  <label className="slider-row">
                    <span>{t.layerPosX}</span>
                    <input
                      type="range"
                      min={0.08}
                      max={0.92}
                      step={0.01}
                      value={(selectedLayer.center ?? [0.5, 0.5])[0]}
                      onChange={(e) =>
                        handleLayerTune({ cx: Number(e.target.value) })
                      }
                    />
                    <span className="code-mono">
                      {(selectedLayer.center ?? [0.5, 0.5])[0].toFixed(2)}
                    </span>
                  </label>

                  <label className="slider-row">
                    <span>{t.layerPosY}</span>
                    <input
                      type="range"
                      min={0.08}
                      max={0.92}
                      step={0.01}
                      value={(selectedLayer.center ?? [0.5, 0.5])[1]}
                      onChange={(e) =>
                        handleLayerTune({ cy: Number(e.target.value) })
                      }
                    />
                    <span className="code-mono">
                      {(selectedLayer.center ?? [0.5, 0.5])[1].toFixed(2)}
                    </span>
                  </label>

                  <label className="slider-row">
                    <span>{t.layerShowStart}</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, displayedScene.frames - 10)}
                      step={1}
                      value={selectedLayer.show[0]}
                      onChange={(e) =>
                        handleLayerTune({ show0: Number(e.target.value) })
                      }
                    />
                    <span className="code-mono">{selectedLayer.show[0]}f</span>
                  </label>

                  <label className="slider-row">
                    <span>{t.layerShowEnd}</span>
                    <input
                      type="range"
                      min={Math.min(displayedScene.frames, selectedLayer.show[0] + 6)}
                      max={displayedScene.frames}
                      step={1}
                      value={selectedLayer.show[1]}
                      onChange={(e) =>
                        handleLayerTune({ show1: Number(e.target.value) })
                      }
                    />
                    <span className="code-mono">{selectedLayer.show[1]}f</span>
                  </label>

                  {selectedLayer.fontPx !== undefined && (
                    <label className="slider-row">
                      <span>{t.layerFontPx}</span>
                      <input
                        type="range"
                        min={18}
                        max={172}
                        step={2}
                        value={selectedLayer.fontPx}
                        onChange={(e) =>
                          handleLayerTune({ fontPx: Number(e.target.value) })
                        }
                      />
                      <span className="code-mono">{selectedLayer.fontPx}</span>
                    </label>
                  )}
                </div>
              </div>
            )}

            <div className="subsection-block">
              <div className="section-header">
                <h3 className="section-title" style={{ fontSize: "0.94rem" }}>
                  {t.dslHeading}
                </h3>
              <button
                type="button"
                className="pill-btn"
                style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                onClick={() => {
                  navigator.clipboard?.writeText(dslDraft);
                  setCopiedDsl(true);
                  window.setTimeout(() => setCopiedDsl(false), 1600);
                }}
              >
                {copiedDsl ? (
                  <Check size={13} strokeWidth={1.9} />
                ) : (
                  <Copy size={13} strokeWidth={1.8} />
                )}
                {copiedDsl ? t.dslCopied : t.dslCopyBtn}
              </button>
            </div>

            <textarea
              className="dsl-editor"
              value={dslDraft}
              onChange={(e) => setDslDraft(e.target.value)}
              spellCheck={false}
              aria-label={t.dslHeading}
            />

            {dslError && (
              <div className="issue-capsule">
                <AlertTriangle size={14} strokeWidth={1.9} />
                <span>{dslError}</span>
              </div>
            )}

              <div className="dsl-footer">
                <span style={{ fontSize: "0.74rem", color: "var(--color-ink-secondary)" }}>
                  {t.dslSyntaxValid}
                </span>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ padding: "6px 12px", fontSize: "0.79rem" }}
                  onClick={handleApplyDsl}
                >
                  <Sliders size={13} strokeWidth={1.8} />
                  {t.dslApplyBtn}
                </button>
              </div>
            </div>
          </aside>
        </main>
      ) : (
        /* VIEW 2: DOUBLE-BLIND A/B HUMAN EVALUATION LAB & BENCHMARK EXPLORER */
        <main className="lab-stack">
          <section className="atelier-shell">
            <div className="ab-header-controls">
              <div>
                <h2 className="section-title" style={{ fontSize: "1.18rem" }}>
                  {t.abHeading}
                </h2>
                <p className="section-sub" style={{ marginTop: "4px" }}>
                  {t.abSubtitle}
                </p>
              </div>

              <div className="participant-bar">
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem" }}>
                  <span>{t.participantIdLabel}</span>
                  <input
                    className="inline-input code-mono"
                    type="text"
                    value={participantId}
                    onChange={(e) => setParticipantId(e.target.value)}
                  />
                </label>

                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem" }}>
                  <span>{t.participantGroupLabel}</span>
                  <select
                    className="inline-select"
                    value={participantGroup}
                    onChange={(e) =>
                      setParticipantGroup(e.target.value as "expert" | "general")
                    }
                  >
                    <option value="expert">{t.groupExpert}</option>
                    <option value="general">{t.groupGeneral}</option>
                  </select>
                </label>

                <span className="status-pill tabular">
                  {t.completedPairsLabel}: {completedTrialsCount} /{" "}
                  {BLIND_STUDY_TRIALS.length}
                </span>
              </div>
            </div>

            <div className="ab-header-controls">
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <h3 className="section-title">
                  {lang === "zh" ? activeStimulus.titleZh : activeStimulus.titleEn}
                </h3>
                <span className="status-pill code-mono">{activeStimulus.styleTag}</span>
                <span className="section-sub">
                  {lang === "zh" ? activeStimulus.promptZh : activeStimulus.promptEn}
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => {
                    leftAbPlayerRef.current?.seekTo(0);
                    rightAbPlayerRef.current?.seekTo(0);
                    leftAbPlayerRef.current?.play();
                    rightAbPlayerRef.current?.play();
                  }}
                >
                  <Play size={14} strokeWidth={1.9} />
                  {t.syncPlayBoth}
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => setUnblinded((u) => !u)}
                >
                  {unblinded ? (
                    <EyeOff size={14} strokeWidth={1.8} />
                  ) : (
                    <Eye size={14} strokeWidth={1.8} />
                  )}
                  {unblinded ? t.hideBlindToggle : t.revealBlindToggle}
                </button>
                <button
                  type="button"
                  className="pill-btn cobalt"
                  onClick={exportBlindStudyCsv}
                >
                  <Download size={14} strokeWidth={1.8} />
                  {t.exportCsvBtn}
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={exportBlindStudyJson}
                >
                  <Code2 size={14} strokeWidth={1.8} />
                  {t.exportStudyJsonBtn}
                </button>
              </div>
            </div>

            <div className="ab-dual-players">
              <div className="ab-candidate-card">
                <div className="section-header">
                  <h3 className="section-title">{t.candidateLeft}</h3>
                  {unblinded && (
                    <span
                      className={`verdict-pill ${
                        mfOnLeftForCurrent ? "pass" : "fail"
                      }`}
                    >
                      {activeLeftProv}
                    </span>
                  )}
                </div>
                <div className="ab-stage-frame">
                  <Player
                    key={`${activeStimulus.id}-${participantId}-left`}
                    ref={leftAbPlayerRef}
                    component={MotionFlowCanvas}
                    inputProps={{
                      scene: activeLeftScene,
                      showDebugOverlay: unblinded,
                    }}
                    durationInFrames={activeStimulus.durationFrames}
                    compositionWidth={1920}
                    compositionHeight={1080}
                    fps={30}
                    style={{ width: "100%", height: "100%" }}
                    loop
                    autoPlay
                    controls
                    acknowledgeRemotionLicense
                  />
                </div>
              </div>

              <div className="ab-candidate-card">
                <div className="section-header">
                  <h3 className="section-title">{t.candidateRight}</h3>
                  {unblinded && (
                    <span
                      className={`verdict-pill ${
                        !mfOnLeftForCurrent ? "pass" : "fail"
                      }`}
                    >
                      {activeRightProv}
                    </span>
                  )}
                </div>
                <div className="ab-stage-frame">
                  <Player
                    key={`${activeStimulus.id}-${participantId}-right`}
                    ref={rightAbPlayerRef}
                    component={MotionFlowCanvas}
                    inputProps={{
                      scene: activeRightScene,
                      showDebugOverlay: unblinded,
                    }}
                    durationInFrames={activeStimulus.durationFrames}
                    compositionWidth={1920}
                    compositionHeight={1080}
                    fps={30}
                    style={{ width: "100%", height: "100%" }}
                    loop
                    autoPlay
                    controls
                    acknowledgeRemotionLicense
                  />
                </div>
              </div>
            </div>

            <div className="rating-axes-grid">
              {(
                [
                  ["intent", t.axisIntent],
                  ["hierarchy", t.axisHierarchy],
                  ["rhythm", t.axisRhythm],
                  ["overall", t.axisOverall],
                ] as Array<[keyof TrialRatings, string]>
              ).map(([axisKey, axisLabel]) => (
                <div key={axisKey} className="axis-card">
                  <span className="axis-title">{axisLabel}</span>
                  <div className="vote-pill-group">
                    {(
                      [
                        ["left", t.voteLeft],
                        ["tie", t.voteTie],
                        ["right", t.voteRight],
                      ] as Array<[VoteChoice, string]>
                    ).map(([choiceKey, choiceLabel]) => (
                      <button
                        key={choiceKey}
                        type="button"
                        className={`vote-btn ${
                          currentRatings[axisKey] === choiceKey ? "selected" : ""
                        }`}
                        onClick={() => setVote(axisKey, choiceKey)}
                      >
                        {choiceLabel}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="ab-header-controls">
              <button
                type="button"
                className="pill-btn"
                disabled={trialIndex === 0}
                onClick={() => setTrialIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={15} strokeWidth={1.9} />
                {t.prevPairBtn}
              </button>

              <div className="duration-segmented">
                {BLIND_STUDY_TRIALS.map((tr, idx) => (
                  <button
                    key={tr.id}
                    type="button"
                    className={`duration-pill code-mono ${
                      trialIndex === idx ? "active" : ""
                    }`}
                    onClick={() => setTrialIndex(idx)}
                  >
                    {tr.id}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="pill-btn"
                disabled={trialIndex === BLIND_STUDY_TRIALS.length - 1}
                onClick={() =>
                  setTrialIndex((i) =>
                    Math.min(BLIND_STUDY_TRIALS.length - 1, i + 1)
                  )
                }
              >
                {t.nextPairBtn}
                <ChevronRight size={15} strokeWidth={1.9} />
              </button>
            </div>
          </section>

          {/* Objective Dual-Track Benchmark & Duration Compression Audit */}
          <section className="atelier-shell">
            <div className="section-header">
              <div>
                <h2 className="section-title" style={{ fontSize: "1.12rem" }}>
                  {t.benchHeading}
                </h2>
                <p className="section-sub" style={{ marginTop: "4px" }}>
                  {t.benchSubtitle}
                </p>
              </div>
              <span className="status-pill">
                {bridge.evalSummary ? t.benchNoteLiveColab : t.benchNoteAuditReady}
              </span>
            </div>

            <div className="bench-two-col">
              <div className="bench-flat-pane">
                <h3 className="section-title" style={{ fontSize: "0.95rem" }}>
                  {t.benchDatasetCardTitle}
                </h3>
                <div className="stat-fact-list">
                  <div className="gauge-tile">
                    <span className="gauge-label">{t.dsTileTotal}</span>
                    <span className="gauge-value tabular">
                      {DATASET_V2_SUMMARY.totalSamples.toLocaleString()}
                    </span>
                  </div>
                  <div className="gauge-tile">
                    <span className="gauge-label">{t.dsTileSplits}</span>
                    <span className="gauge-value tabular">
                      {DATASET_V2_SUMMARY.trainSamples.toLocaleString()} / 1,380
                    </span>
                  </div>
                  <div className="gauge-tile">
                    <span className="gauge-label">{t.dsTileKinds}</span>
                    <span className="gauge-value tabular">
                      {DATASET_V2_SUMMARY.distinctLayerKinds}
                    </span>
                  </div>
                  <div className="gauge-tile">
                    <span className="gauge-label">{t.dsTileUnique}</span>
                    <span className="gauge-value tabular">
                      {DATASET_V2_SUMMARY.uniqueMfdslRatio}
                    </span>
                  </div>
                  <div className="gauge-tile">
                    <span className="gauge-label">{t.dsTileDomains}</span>
                    <span className="gauge-value tabular">{t.dsTileDomainsVal}</span>
                  </div>
                  <div className="gauge-tile">
                    <span className="gauge-label">{t.dsTileTokens}</span>
                    <span className="gauge-value tabular">
                      {DATASET_V2_SUMMARY.maxT5Tokens}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bench-flat-pane">
                <h3 className="section-title" style={{ fontSize: "0.95rem" }}>
                  {t.benchCompressionCardTitle}
                </h3>
                <div className="table-scroll">
                  <table className="atelier-table">
                    <thead>
                      <tr>
                        <th>{t.benchColMethod}</th>
                        <th>{t.benchColParadigm}</th>
                        <th>{t.benchColTokens}</th>
                        <th>{t.benchCol6to4}</th>
                        <th>{t.benchCol6to3}</th>
                        <th>{t.benchColEditable}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {AUDITED_BENCHMARK_ROWS.map((row) => (
                        <tr
                          key={row.id}
                          className={row.highlight ? "highlight-row" : undefined}
                        >
                          <td>{lang === "zh" ? row.methodZh : row.methodEn}</td>
                          <td>{lang === "zh" ? row.paradigmZh : row.paradigmEn}</td>
                          <td className="code-mono">{row.avgTokens}</td>
                          <td className="tabular">
                            {lang === "zh" ? row.pass6to4Zh : row.pass6to4En}
                          </td>
                          <td className="tabular">
                            {lang === "zh" ? row.pass6to3Zh : row.pass6to3En}
                          </td>
                          <td>{lang === "zh" ? row.editableZh : row.editableEn}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      <footer className="atelier-colophon">
        <span>{t.colophon}</span>
        <span className="code-mono">MF-DSL v5.0 · 30 FPS · 120 BPM</span>
      </footer>
    </div>
  );
};
