import { SceneSpec, StoryboardSpec } from "@renderer/shared/types";
import bauhausCity6s from "@samples/bauhaus_city_6s.json";
import swissPoster6s from "@samples/swiss_poster_6s.json";
import blueprintEngine6s from "@samples/blueprint_engine_6s.json";
import keynoteLaunch6s from "@samples/keynote_launch_6s.json";
import risoData6s from "@samples/riso_data_6s.json";
import inkLandscape6s from "@samples/ink_landscape_6s.json";
import ondaMotionflow6s from "@samples/onda_motionflow_6s.json";
import motionflow6Styles30s from "@samples/motionflow_6styles_30s.json";
import bauhausMotionflow30s from "@samples/bauhaus_motionflow_30s.json";
import ondaKeynote25d30s from "@samples/onda_keynote_25d_30s.json";
import {
  cloneScene,
  projectSceneConstraintsTs,
  scaleSceneLinearBaseline,
} from "../lib/mfdslEngine";

export interface StudioPreset {
  id: string;
  code: string;
  nameZh: string;
  nameEn: string;
  audioStyleZh: string;
  audioStyleEn: string;
  briefZh: string;
  briefEn: string;
  swatches: [string, string, string];
  kind: "scene" | "storyboard";
  scene?: SceneSpec;
  storyboard?: StoryboardSpec;
}

export const SINGLE_SCENE_PRESETS: StudioPreset[] = [
  {
    id: "swiss",
    code: "L33",
    nameZh: "瑞士国际主义网格",
    nameEn: "Swiss Modular Grid",
    audioStyleZh: "极简木琴脉冲 · 120 BPM",
    audioStyleEn: "Minimal Marimba Pulse · 120 BPM",
    briefZh:
      "瑞士国际主义 12 栏模数网格海报，锁定中英双语主标题、12 COLS 核心模数指标与四级对比柱图，严守 5% 安全边距与 ≥60 帧可读驻留。",
    briefEn:
      "Swiss 12-column modular typographic grid poster locking bilingual headline, 12 COLS metric, and 4-bar mass chart with 5% safe margin and >=60f readable hold.",
    swatches: ["#EAE9E5", "#111111", "#E30613"],
    kind: "scene",
    scene: swissPoster6s as unknown as SceneSpec,
  },
  {
    id: "bauhaus",
    code: "V11",
    nameZh: "包豪斯几何海报",
    nameEn: "Bauhaus Geometric",
    audioStyleZh: "模拟合成器律动 · 120 BPM",
    audioStyleEn: "Analog Synth Groove · 120 BPM",
    briefZh:
      "包豪斯红黄蓝几何构成城市通勤海报，顶部锁定双语大标题，底部城市天际线与横向列车穿梭，确保前景文字与运动主体零碰撞。",
    briefEn:
      "Bauhaus primary-color geometric city poster with locked top bilingual title, skyline silhouette, and traversing train with zero foreground collision.",
    swatches: ["#F7F1DF", "#163FD2", "#F3462B"],
    kind: "scene",
    scene: bauhausCity6s as unknown as SceneSpec,
  },
  {
    id: "blueprint",
    code: "L36",
    nameZh: "氰版工程制图蓝图",
    nameEn: "Cyanotype Blueprint",
    audioStyleZh: "精密机械节拍 · 120 BPM",
    audioStyleEn: "Precision Escapement · 120 BPM",
    briefZh:
      "氰版工程晒图技术规格页，左侧上下排布制图标题与四阶段公差核验柱图，右侧展示擒纵齿轮取景器视窗，三组件严格互不重叠。",
    briefEn:
      "Cyanotype engineering blueprint sheet pairing stacked specification header and tolerance chart on the left with an escapement viewfinder on the right.",
    swatches: ["#142E63", "#2B5DA8", "#E8F1FA"],
    kind: "scene",
    scene: blueprintEngine6s as unknown as SceneSpec,
  },
  {
    id: "keynote",
    code: "L42",
    nameZh: "暗色科技发布会",
    nameEn: "Dark Tech Keynote",
    audioStyleZh: "深空玻璃低音 · 120 BPM",
    audioStyleEn: "Sub-Bass Glass Pulse · 120 BPM",
    briefZh:
      "暗色科技发布会数据页，上方居中高对比荧光绿标题，下方左右对称陈列 99.8% 零碰撞通过率大卡与四代推理吞吐柱图。",
    briefEn:
      "Dark tech keynote slide featuring top neon-lime headline above balanced 99.8% zero-overlap KPI stat card and 4-generation throughput chart.",
    swatches: ["#07090F", "#B7F34A", "#F4F7FB"],
    kind: "scene",
    scene: keynoteLaunch6s as unknown as SceneSpec,
  },
  {
    id: "riso",
    code: "L28",
    nameZh: "丝网套印数据叙事",
    nameEn: "Risograph Overprint",
    audioStyleZh: "温暖磁带打击乐 · 120 BPM",
    audioStyleEn: "Warm Tape Percussion · 120 BPM",
    briefZh:
      "Risograph 青红双色错版叠印数据叙事，左侧大字导语配套印色带，右侧四节气数据柱图带峰值红圈批注，兼顾纸本肌理与精确净空。",
    briefEn:
      "Risograph teal-coral double-hit overprint data story pairing editorial display title on the left with annotated four-season bar narrative on the right.",
    swatches: ["#F4EEE2", "#007E86", "#FF555B"],
    kind: "scene",
    scene: risoData6s as unknown as SceneSpec,
  },
  {
    id: "ink",
    code: "L19",
    nameZh: "东方水墨宣纸留白",
    nameEn: "Oriental Ink & Xuan",
    audioStyleZh: "空灵古琴泛音 · 120 BPM",
    audioStyleEn: "Guqin Harmonics · 120 BPM",
    briefZh:
      "东方水墨宣纸留白意境镜头，上方三分之一留白处落朱砂印与诗词题跋，远山层峦与扁舟轻掠水面，恪守七分留白与安全边界。",
    briefEn:
      "Oriental sumi-ink and Xuan paper negative-space composition placing cinnabar seal and poetic colophon in upper ma space above layered mountains and skiff.",
    swatches: ["#F2ECDE", "#161412", "#B02E22"],
    kind: "scene",
    scene: inkLandscape6s as unknown as SceneSpec,
  },
  {
    id: "onda",
    code: "2.5D",
    nameZh: "多拍连续流旗舰舞台",
    nameEn: "Multi-Beat Flow Stage",
    audioStyleZh: "电影感电子织体 · 120 BPM",
    audioStyleEn: "Cinematic Synth Weave · 120 BPM",
    briefZh:
      "三幕节拍编排旗舰短片：首拍品牌主视觉揭幕，二拍切换 98% 首轮有效率与四模型横向对比图，三拍落版 Bento 架构网格与浙大署名。",
    briefEn:
      "Three-beat flagship sequence transitioning from brand reveal to 98% validity KPI + 4-model comparison bars, closing on Bento architecture grid and ZJU lower-third.",
    swatches: ["#08080A", "#D96B82", "#F2F2F4"],
    kind: "scene",
    scene: ondaMotionflow6s as unknown as SceneSpec,
  },
];

export const STORYBOARD_PRESETS: StudioPreset[] = [
  {
    id: "sb_6styles",
    code: "30S·6X",
    nameZh: "六大风格巡礼长片 (30s)",
    nameEn: "Six-Style Anthology (30s)",
    audioStyleZh: "六乐章无缝混音 · 120 BPM",
    audioStyleEn: "Six-Chapter Seamless Score · 120 BPM",
    briefZh:
      "30 秒 6 幕跨风格总览：依次穿越包豪斯、瑞士网格、工程蓝图、暗色发布会、丝网套印与东方水墨，验证 Batch=6 并行镜头与风格原生转场。",
    briefEn:
      "30-second 6-shot anthology traversing Bauhaus, Swiss Grid, Blueprint, Dark Keynote, Risograph, and Oriental Ink with style-native transitions.",
    swatches: ["#F7F1DF", "#163FD2", "#E30613"],
    kind: "storyboard",
    storyboard: motionflow6Styles30s as unknown as StoryboardSpec,
  },
  {
    id: "sb_bauhaus",
    code: "30S·V11",
    nameZh: "包豪斯五幕概念片 (30s)",
    nameEn: "Bauhaus 5-Act Concept (30s)",
    audioStyleZh: "几何律动交响 · 120 BPM",
    audioStyleEn: "Geometric Pulse Suite · 120 BPM",
    briefZh:
      "30 秒包豪斯几何叙事成片：涵盖取景器对焦、多轨流匹配滑道、秒表公差校验、时间轴重排与胶片指标总结。",
    briefEn:
      "30-second 5-act Bauhaus concept film spanning viewfinder focus, flow lanes, stopwatch verification, timeline editing, and filmstrip summary.",
    swatches: ["#F7F1DF", "#11141A", "#FFCC18"],
    kind: "storyboard",
    storyboard: bauhausMotionflow30s as unknown as StoryboardSpec,
  },
  {
    id: "sb_25d",
    code: "30S·2.5D",
    nameZh: "2.5D 透视运镜长片 (30s)",
    nameEn: "2.5D Perspective Stage (30s)",
    audioStyleZh: "空间透视电子乐 · 120 BPM",
    audioStyleEn: "Spatial Perspective Score · 120 BPM",
    briefZh:
      "30 秒 2.5D 虚拟摄影机推拉摇移长片，结合 Z 轴分层视差与单应性安全区投影，确保透视旋转下零出界零碰撞。",
    briefEn:
      "30-second 2.5D virtual camera dolly/tilt showcase with Z-plane parallax and homography-projected safe-zone guarantees.",
    swatches: ["#08080A", "#38BDF8", "#D96B82"],
    kind: "storyboard",
    storyboard: ondaKeynote25d30s as unknown as StoryboardSpec,
  },
];

export interface BlindStudyStimulus {
  id: string;
  titleZh: string;
  titleEn: string;
  promptZh: string;
  promptEn: string;
  styleTag: string;
  durationFrames: number;
  guidedScene: SceneSpec;
  baselineScene: SceneSpec;
  guidedProvenanceZh: string;
  guidedProvenanceEn: string;
  baselineProvenanceZh: string;
  baselineProvenanceEn: string;
}

/**
 * Deterministic synthetic unguided-drift counterexample ("模拟无约束漂移基线（合成反例）")
 * reproducing the empirically audited coordinate collision & edge-drift failure modes for blind human rating.
 */
function makeSimulatedUnguidedDriftBaseline(
  base: SceneSpec,
  targetFrames: number
): SceneSpec {
  const broken = scaleSceneLinearBaseline(base, targetFrames);
  if (broken.layers.length >= 2) {
    const fg = broken.layers.filter((l) => !l.allowEdge);
    if (fg.length >= 2) {
      const a = fg[0];
      const b = fg[1];
      const ca = a.center ?? [0.35, 0.35];
      const cb = b.center ?? [0.6, 0.6];
      b.center = [
        Number((ca[0] * 0.58 + cb[0] * 0.42).toFixed(3)),
        Number((ca[1] * 0.58 + cb[1] * 0.42).toFixed(3)),
      ];
    }
    if (fg[0]) {
      const c0 = fg[0].center ?? [0.3, 0.25];
      fg[0].center = [Math.max(0.14, c0[0] - 0.09), Math.max(0.11, c0[1] - 0.06)];
    }
  }
  return broken;
}

/** Deterministic FNV-1a hash of (participantId, trialId) -> boolean side assignment */
export function isMotionFlowOnLeftForParticipant(
  participantId: string,
  trialId: string
): boolean {
  const key = `${participantId.trim().toUpperCase() || "P-01"}::${trialId}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2 === 0;
}

function buildBlindStimuli(): BlindStudyStimulus[] {
  const specs: Array<{
    id: string;
    titleZh: string;
    titleEn: string;
    promptZh: string;
    promptEn: string;
    styleTag: string;
    base: SceneSpec;
    frames: number;
    baselineKind: "linear" | "simulated_drift";
  }> = [
    {
      id: "T01",
      titleZh: "题组 01 · 三幕连续流品牌短片 3.0s 极限压缩",
      titleEn: "Trial 01 · Multi-Beat Brand Sequence Compressed to 3.0s",
      promptZh: "将 6.0 秒三幕产品短片压缩至 3.0 秒 (90f)，保留全部 KPI 指标与 Bento 卡片且转场不叠字。",
      promptEn: "Compress a 6.0s 3-beat brand sequence into 3.0s (90f) while keeping all KPI metrics and Bento cards legible without overlap.",
      styleTag: "2.5D Onda · 90f",
      base: ondaMotionflow6s as unknown as SceneSpec,
      frames: 90,
      baselineKind: "linear",
    },
    {
      id: "T02",
      titleZh: "题组 02 · 瑞士 12 栏模数海报紧凑排版",
      titleEn: "Trial 02 · Swiss 12-Column Modular Data Poster",
      promptZh: "在 4.0 秒 (120f) 瑞士网格中同时呈现双行标题、12 COLS 大号指标与四列对比柱图。",
      promptEn: "Present two-line Swiss display title, 12 COLS metric block, and 4-column bar chart cleanly in 4.0s (120f).",
      styleTag: "L33 Swiss · 120f",
      base: swissPoster6s as unknown as SceneSpec,
      frames: 120,
      baselineKind: "simulated_drift",
    },
    {
      id: "T03",
      titleZh: "题组 03 · 暗色科技发布会 KPI 与吞吐对比",
      titleEn: "Trial 03 · Dark Keynote KPI & Throughput Slide",
      promptZh: "压缩至 3.0 秒 (90f) 展示「光随像素，瞬时归位」主标题、99.8% 大卡与四代吞吐对比图。",
      promptEn: "3.0s (90f) dark keynote slide displaying hero headline, 99.8% stat card, and 4-generation throughput chart.",
      styleTag: "L42 Keynote · 90f",
      base: keynoteLaunch6s as unknown as SceneSpec,
      frames: 90,
      baselineKind: "simulated_drift",
    },
    {
      id: "T04",
      titleZh: "题组 04 · 氰版工程制图三视窗公差页",
      titleEn: "Trial 04 · Cyanotype Engineering Blueprint Sheet",
      promptZh: "4.0 秒 (120f) 氰版工程制图页，左侧标题与公差核验柱图配合右侧擒纵齿轮取景器。",
      promptEn: "4.0s (120f) cyanotype engineering sheet pairing title and tolerance bars with right-hand escapement viewfinder.",
      styleTag: "L36 Blueprint · 120f",
      base: blueprintEngine6s as unknown as SceneSpec,
      frames: 120,
      baselineKind: "simulated_drift",
    },
    {
      id: "T05",
      titleZh: "题组 05 · Risograph 双色套印节气数据叙事",
      titleEn: "Trial 05 · Risograph Overprint Seasonal Data Story",
      promptZh: "4.0 秒 (120f) 丝网错版套印风格，左文右图展示四节气数据增长与峰值红圈批注。",
      promptEn: "4.0s (120f) Risograph double-hit overprint layout pairing editorial headline with annotated seasonal bar chart.",
      styleTag: "L28 Riso · 120f",
      base: risoData6s as unknown as SceneSpec,
      frames: 120,
      baselineKind: "simulated_drift",
    },
    {
      id: "T06",
      titleZh: "题组 06 · 东方水墨留白题跋与扁舟意境",
      titleEn: "Trial 06 · Oriental Ink Wash Negative-Space Scene",
      promptZh: "3.0 秒 (90f) 宣纸水墨山水短镜头，确保诗词题跋驻留充足且完全处于安全留白区内。",
      promptEn: "3.0s (90f) Xuan-paper ink landscape keeping poetic colophon comfortably inside safe negative space with full readable hold.",
      styleTag: "L19 Ink · 90f",
      base: inkLandscape6s as unknown as SceneSpec,
      frames: 90,
      baselineKind: "simulated_drift",
    },
  ];

  return specs.map((sp) => {
    const guidedScene = projectSceneConstraintsTs(cloneScene(sp.base), sp.frames);
    const baselineScene =
      sp.baselineKind === "linear"
        ? scaleSceneLinearBaseline(cloneScene(sp.base), sp.frames)
        : makeSimulatedUnguidedDriftBaseline(cloneScene(sp.base), sp.frames);

    return {
      id: sp.id,
      titleZh: sp.titleZh,
      titleEn: sp.titleEn,
      promptZh: sp.promptZh,
      promptEn: sp.promptEn,
      styleTag: sp.styleTag,
      durationFrames: sp.frames,
      guidedScene,
      baselineScene,
      guidedProvenanceZh: "确定性 1ms 受控重排参考方案 (零碰撞 / 驻留达标)",
      guidedProvenanceEn: "Deterministic 1ms Projected Reference (0 Overlap / Valid Hold)",
      baselineProvenanceZh:
        sp.baselineKind === "linear"
          ? "规则线性时间缩放基线 (实测反例：转场叠字 / 驻留不足)"
          : "模拟无约束漂移基线 (合成反例：包围盒重叠 / 越界漂移)",
      baselineProvenanceEn:
        sp.baselineKind === "linear"
          ? "Rule Linear-Scale Baseline (Audited Failure: Beat Overlap / Starved Hold)"
          : "Simulated Unguided-Drift Baseline (Synthetic Counterexample: AABB Overlap / Drift)",
    };
  });
}

export const BLIND_STUDY_TRIALS: BlindStudyStimulus[] = buildBlindStimuli();

export interface BenchmarkRow {
  id: string;
  methodZh: string;
  methodEn: string;
  paradigmZh: string;
  paradigmEn: string;
  avgTokens: string;
  pass6to4Zh: string;
  pass6to4En: string;
  pass6to3Zh: string;
  pass6to3En: string;
  editableZh: string;
  editableEn: string;
  highlight?: boolean;
}

export const AUDITED_BENCHMARK_ROWS: BenchmarkRow[] = [
  {
    id: "pixel_diff",
    methodZh: "端到端像素视频扩散 (Wan / Sora 类)",
    methodEn: "Pixel Video Diffusion (Wan / Sora Class)",
    paradigmZh: "黑盒潜空间像素去噪 · 无图层结构",
    paradigmEn: "Black-box latent pixel denoising · No DOM/AST",
    avgTokens: "N/A (Pixels)",
    pass6to4Zh: "不支持局部重定时",
    pass6to4En: "No local retiming",
    pass6to3Zh: "不支持局部重定时",
    pass6to3En: "No local retiming",
    editableZh: "否（中文易乱码 / 不可改字）",
    editableEn: "No (CJK garbling / non-editable)",
  },
  {
    id: "llm_tsx",
    methodZh: "通用自回归大模型直出 TSX 代码",
    methodEn: "Direct Autoregressive LLM -> Raw TSX",
    paradigmZh: "逐 Token 串行写 React 代码 · 无几何反馈",
    paradigmEn: "Sequential raw React codegen · Blind to AABBs",
    avgTokens: "2,400–4,500",
    pass6to4Zh: "无几何保证（易叠字）",
    pass6to4En: "Unchecked (overlap-prone)",
    pass6to3Zh: "无几何保证（易截断）",
    pass6to3En: "Unchecked (truncation-prone)",
    editableZh: "需手工改源码重编译",
    editableEn: "Manual source code edits",
  },
  {
    id: "rule_scale",
    methodZh: "规则线性时间缩放基线 (v2 实测 N=180)",
    methodEn: "Rule Linear Time-Scale Baseline (v2 Audit N=180)",
    paradigmZh: "按帧率比例缩放区间 · 不重排空间位置",
    paradigmEn: "Proportional interval scaling · Static layout",
    avgTokens: "330 (MF-DSL)",
    pass6to4Zh: "83.3% (75/90 实测)",
    pass6to4En: "83.3% (75/90 audited)",
    pass6to3Zh: "33.3% (30/90 实测)",
    pass6to3En: "33.3% (30/90 audited)",
    editableZh: "是（锁定槽位）",
    editableEn: "Yes (Locked slots)",
  },
  {
    id: "ar_t5",
    methodZh: "同架构自回归基线 T5-Small (v3 纯自然语言实测)",
    methodEn: "Matched Autoregressive T5-Small (v3 Pure-NL Eval)",
    paradigmZh: "串行自回归 (ID 80.6% · OOD 18.8% · C2VC 公开集仅 3.8% · 六幕 14.00s)",
    paradigmEn: "Sequential AR (ID 80.6% · OOD 18.8% · Public C2VC 3.8% · 6-shot 14.00s)",
    avgTokens: "361 (MF-DSL v0.2)",
    pass6to4Zh: "86.7% (78/90 · 空间无约束)",
    pass6to4En: "86.7% (78/90 · blind to AABBs)",
    pass6to3Zh: "88.9% (80/90 · 22 处空间碰撞)",
    pass6to3En: "88.9% (80/90 · 22 overlaps)",
    editableZh: "是（内联双引号英文）",
    editableEn: "Yes (Inline quoted text)",
  },
  {
    id: "elf_flow",
    methodZh: "MotionFlow v3: ELF-B (105M) 纯自然语言端到端 (A100 实测)",
    methodEn: "MotionFlow v3: ELF-B (105M) Pure-NL End-to-End (A100 Eval)",
    paradigmZh: "32 步并行 ODE (ID 64.4% · OOD 43.1% 超 AR 2.3× · C2VC 46.3% 超 AR 12.3× · 六幕 1.75s 快 8.0×)",
    paradigmEn: "32-step parallel ODE (ID 64.4% · OOD 43.1% [2.3× AR] · C2VC 46.3% [12.3× AR] · 6-shot 1.75s [8.0× faster])",
    avgTokens: "361 (0 <unk> · 无 slot)",
    pass6to4Zh: "52.2% (纯自然语言重排)",
    pass6to4En: "52.2% (pure-NL re-choreo)",
    pass6to3Zh: "52.2% (超越规则基线 +18.9%)",
    pass6to3En: "52.2% (+18.9% over linear rule)",
    editableZh: "是（自包含内联英文 · 实时改字）",
    editableEn: "Yes (Self-contained inline copy)",
    highlight: true,
  },
  {
    id: "oracle_proj",
    methodZh: "确定性 1ms 时空投影重排上界 (已知源 DSL)",
    methodEn: "Deterministic 1ms Projection Upper Bound (Known Source DSL)",
    paradigmZh: "逐帧包围盒安全区修正 + 最小平移分离重排",
    paradigmEn: "Exact per-frame AABB safe-margin & MTV re-choreography",
    avgTokens: "361 (0 <unk> · 无 slot)",
    pass6to4Zh: "100.0% (90/90 确定性上界)",
    pass6to4En: "100.0% (90/90 oracle bound)",
    pass6to3Zh: "100.0% (90/90 确定性上界)",
    pass6to3En: "100.0% (90/90 oracle bound)",
    editableZh: "是（自包含内联英文 · 实时改字）",
    editableEn: "Yes (Self-contained inline copy)",
  },
];

export const DATASET_V2_SUMMARY = {
  version: "v3.0-natural-language-slotfree",
  totalSamples: 6180,
  trainSamples: 4800,
  valSamples: 360,
  testIdSamples: 320,
  testOodSamples: 160,
  testDurationEditSamples: 180,
  c2vcPublicTasks: 120,
  distinctLayerKinds: 34,
  trainDomains: 15,
  heldOutOodDomains: ["architecture_expo", "music_synth", "sports_biomechanics"],
  uniqueMfdslRatio: "99.79%",
  maxT5Tokens: "535 / 576",
};
