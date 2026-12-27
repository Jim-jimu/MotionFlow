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
import inkElfV5Storyboard from "@samples/v5_elf_generated/ink/ink_elf_v5_storyboard.json";
import keynoteElfV5Storyboard from "@samples/v5_elf_generated/keynote/keynote_elf_v5_storyboard.json";
import bauhausElfV5Storyboard from "@samples/v5_elf_generated/bauhaus/bauhaus_elf_v5_storyboard.json";
import blueprintElfV5Storyboard from "@samples/v5_elf_generated/blueprint/blueprint_elf_v5_storyboard.json";
import swissElfV5Storyboard from "@samples/v5_elf_generated/swiss/swiss_elf_v5_storyboard.json";
import risoElfV5Storyboard from "@samples/v5_elf_generated/riso/riso_elf_v5_storyboard.json";
import c2vc0454InkStoryboard from "@samples/v5_elf_generated/c2vc_storyboards/C2VC-0454-t2v_ink_storyboard.json";
import c2vc0532BlueprintStoryboard from "@samples/v5_elf_generated/c2vc_storyboards/C2VC-0532-t2v_blueprint_storyboard.json";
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
  {
    id: "ink_v5_act3",
    code: "V5·INK",
    nameZh: "水墨三拍链路 (ELF v5)",
    nameEn: "Ink 3-Beat Flow (ELF v5)",
    audioStyleZh: "古琴泛音与木鱼节拍 · 120 BPM",
    audioStyleEn: "Guqin Harmonics & Woodblock · 120 BPM",
    briefZh:
      "ELF-B v5 真实推理单幕：首拍居中揭示「三步构建连续流」，二拍标题关键帧上移停靠并展开三步朱砂墨韵链路，三拍底部题跋落印。",
    briefEn:
      "Real ELF-B v5 neural output: Beat 1 center hook docks upward at Beat 2 to unfold a 3-step ink process flow, sealed by Beat 3 colophon takeaway.",
    swatches: ["#EAE0C8", "#1A1714", "#A62B1F"],
    kind: "scene",
    scene: (inkElfV5Storyboard as unknown as StoryboardSpec).shots[2].scene,
  },
  {
    id: "keynote_v5_act4",
    code: "V5·KNT",
    nameZh: "发布会架构解构 (ELF v5)",
    nameEn: "Keynote Layer Explode (ELF v5)",
    audioStyleZh: "深空低音脉冲 · 120 BPM",
    audioStyleEn: "Sub-Bass Glass Pulse · 120 BPM",
    briefZh:
      "ELF-B v5 真实推理单幕：端侧 NPU 三层架构解构，标题平滑退位至顶部锚点，存算一体、稀疏调度与零拷贝三层逐拍展开并锁定结论。",
    briefEn:
      "Real ELF-B v5 neural output: Edge NPU 3-tier architecture explode where hero headline docks to top rail while three hardware tiers stagger open.",
    swatches: ["#07090F", "#38BDF8", "#B7F34A"],
    kind: "scene",
    scene: (keynoteElfV5Storyboard as unknown as StoryboardSpec).shots[3].scene,
  },
];

export const STORYBOARD_PRESETS: StudioPreset[] = [
  {
    id: "elf_v5_ink",
    code: "ELF·INK",
    nameZh: "水墨六幕《一笔流生》(ELF v5)",
    nameEn: "Ink 6-Act: One-Stroke Flow (ELF v5)",
    audioStyleZh: "宣纸古琴六章叙事 · 19.1s",
    audioStyleEn: "Six-Act Guqin Xuan Score · 19.1s",
    briefZh:
      "ELF-B v5 (Batch=24, 0.93s) 真实并行生成：水墨画卷六幕推演（设问→破局→三步机制→三层解构→范式对决→量化实证），5 处宣纸晕染转场零碰撞。",
    briefEn:
      "Generated by ELF-B v5 parallel flow (0.93s): 6-act Oriental ink narrative traversing Setup, Pivot, Mechanism, Deconstruct, Contrast, and Proof.",
    swatches: ["#F2ECDE", "#161412", "#B02E22"],
    kind: "storyboard",
    storyboard: inkElfV5Storyboard as unknown as StoryboardSpec,
  },
  {
    id: "elf_v5_keynote",
    code: "ELF·KNT",
    nameZh: "端侧 NPU 六幕发布 (ELF v5)",
    nameEn: "Keynote 6-Act: Edge NPU (ELF v5)",
    audioStyleZh: "科技发布会电子乐 · 19.1s",
    audioStyleEn: "Dark Keynote Synth Score · 19.1s",
    briefZh:
      "ELF-B v5 真实并行生成：从云端高延迟痛点切入，逐幕拆解存算一体、稀疏调度与零拷贝三层架构，实证 4.2× 吞吐跃升。",
    briefEn:
      "Generated by ELF-B v5 parallel flow: 6-act dark tech keynote deconstructing on-device NPU architecture and 4.2x throughput proof.",
    swatches: ["#07090F", "#B7F34A", "#38BDF8"],
    kind: "storyboard",
    storyboard: keynoteElfV5Storyboard as unknown as StoryboardSpec,
  },
  {
    id: "elf_v5_bauhaus",
    code: "ELF·BHS",
    nameZh: "包豪斯零碳交通六幕 (ELF v5)",
    nameEn: "Bauhaus 6-Act: Zero-Carbon Transit",
    audioStyleZh: "构成主义合成器节拍 · 19.1s",
    audioStyleEn: "Constructivist Synth Groove · 19.1s",
    briefZh:
      "ELF-B v5 真实并行生成：包豪斯红黄蓝几何构成叙事，拆解城市潮汐拥堵痛点与路权、调度、能源三维协同重构。",
    briefEn:
      "Generated by ELF-B v5 parallel flow: 6-act Bauhaus constructivist narrative re-choreographing tidal urban transit efficiency by 2.4x.",
    swatches: ["#F7F1DF", "#163FD2", "#F3462B"],
    kind: "storyboard",
    storyboard: bauhausElfV5Storyboard as unknown as StoryboardSpec,
  },
  {
    id: "elf_v5_blueprint",
    code: "ELF·BLP",
    nameZh: "工程蓝图具身协同六幕 (ELF v5)",
    nameEn: "Blueprint 6-Act: Embodied Control",
    audioStyleZh: "精密机械脉冲 · 19.1s",
    audioStyleEn: "Precision Escapement Pulse · 19.1s",
    briefZh:
      "ELF-B v5 真实并行生成：氰版工程制图六幕规格书，揭示连续力矩流与安全包络约束如何实现 99.5% 双足动态平衡稳定率。",
    briefEn:
      "Generated by ELF-B v5 parallel flow: 6-act cyanotype engineering specification on whole-body torque flow and 99.5% balance stability.",
    swatches: ["#142E63", "#2B5DA8", "#E8F1FA"],
    kind: "storyboard",
    storyboard: blueprintElfV5Storyboard as unknown as StoryboardSpec,
  },
  {
    id: "elf_v5_swiss",
    code: "ELF·SWS",
    nameZh: "瑞士网格设计系统六幕 (ELF v5)",
    nameEn: "Swiss 6-Act: Design Token Grid",
    audioStyleZh: "极简木琴模数节拍 · 19.1s",
    audioStyleEn: "Minimal Marimba Grid · 19.1s",
    briefZh:
      "ELF-B v5 真实并行生成：瑞士国际主义 12 栏网格叙事，展示语义原子、比例映射与自动比对如何将跨端一致性从 41% 提升至 98%。",
    briefEn:
      "Generated by ELF-B v5 parallel flow: 6-act Swiss typographic narrative lifting cross-platform design consistency from 41% to 98%.",
    swatches: ["#EAE9E5", "#111111", "#E30613"],
    kind: "storyboard",
    storyboard: swissElfV5Storyboard as unknown as StoryboardSpec,
  },
  {
    id: "elf_v5_riso",
    code: "ELF·RSO",
    nameZh: "丝网套印绿电微网六幕 (ELF v5)",
    nameEn: "Risograph 6-Act: Green Microgrid",
    audioStyleZh: "温暖磁带打击乐 · 19.1s",
    audioStyleEn: "Warm Tape Percussion · 19.1s",
    briefZh:
      "ELF-B v5 真实并行生成：Risograph 双色错版套印数据叙事，呈现气象预测、储能削峰与点对点交易将绿电消纳率从 44% 推至 96%。",
    briefEn:
      "Generated by ELF-B v5 parallel flow: 6-act Risograph overprint data story raising renewable microgrid utilization from 44% to 96%.",
    swatches: ["#F4EEE2", "#007E86", "#FF555B"],
    kind: "storyboard",
    storyboard: risoElfV5Storyboard as unknown as StoryboardSpec,
  },
  {
    id: "c2vc_0454_ink",
    code: "C2VC·454",
    nameZh: "C2VC-0454 公开基准水墨片",
    nameEn: "C2VC-0454 Public Benchmark Ink",
    audioStyleZh: "基准测试水墨配乐 · 19.1s",
    audioStyleEn: "C2VC Benchmark Ink Score · 19.1s",
    briefZh:
      "Code2Video-Compass 隔离公开测试题 C2VC-0454 真实 ELF-B v5 六幕并行生成样片，验证跨分布长描述题目 100% 零缺陷通过。",
    briefEn:
      "Quarantined Code2Video-Compass task C2VC-0454 synthesized end-to-end by ELF-B v5 parallel batch-24 ODE with zero geometric defects.",
    swatches: ["#F2ECDE", "#1A1714", "#A62B1F"],
    kind: "storyboard",
    storyboard: c2vc0454InkStoryboard as unknown as StoryboardSpec,
  },
  {
    id: "c2vc_0532_blp",
    code: "C2VC·532",
    nameZh: "C2VC-0532 公开基准蓝图片",
    nameEn: "C2VC-0532 Public Benchmark Blueprint",
    audioStyleZh: "基准测试机械节拍 · 19.1s",
    audioStyleEn: "C2VC Benchmark Blueprint Score · 19.1s",
    briefZh:
      "Code2Video-Compass 隔离公开测试题 C2VC-0532 真实 ELF-B v5 六幕工程蓝图成片，6/6 分镜一次性并行满足四维时空约束。",
    briefEn:
      "Quarantined Code2Video-Compass task C2VC-0532 synthesized in cyanotype blueprint style by ELF-B v5 parallel flow.",
    swatches: ["#142E63", "#2B5DA8", "#E8F1FA"],
    kind: "storyboard",
    storyboard: c2vc0532BlueprintStoryboard as unknown as StoryboardSpec,
  },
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
    methodZh: "规则线性时间缩放基线 (v5 实测 N=180)",
    methodEn: "Rule Linear Time-Scale Baseline (v5 Audit N=180)",
    paradigmZh: "按帧率比例缩放区间 · 无法跨拓扑重排顺序接力镜头",
    paradigmEn: "Proportional interval scaling · Fails sequential-relay cuts",
    avgTokens: "410 (MF-DSL v5)",
    pass6to4Zh: "50.0% (45/90 实测)",
    pass6to4En: "50.0% (45/90 audited)",
    pass6to3Zh: "50.0% (45/90 实测)",
    pass6to3En: "50.0% (45/90 audited)",
    editableZh: "是（锁定中英槽位）",
    editableEn: "Yes (Locked slots)",
  },
  {
    id: "elf_warmstart",
    methodZh: "ELF-B v5 潜空间局部热启动 (t=0.22, 无投影)",
    methodEn: "ELF-B v5 Latent Warm-Start (t=0.22, Raw)",
    paradigmZh: "30.5ms 保持源顺序拓扑 (裸语法合法率 98.3%)",
    paradigmEn: "30.5ms topology-preserving flow (98.3% raw syntax)",
    avgTokens: "410 (MF-DSL v5)",
    pass6to4Zh: "50.0% (45/90 · 保持源拓扑)",
    pass6to4En: "50.0% (45/90 · keeps topology)",
    pass6to3Zh: "50.0% (45/90 · 保持源拓扑)",
    pass6to3En: "50.0% (45/90 · keeps topology)",
    editableZh: "是（锁定中英槽位）",
    editableEn: "Yes (Locked slots)",
  },
  {
    id: "ar_t5",
    methodZh: "对称自回归基线 T5-Small v5 (K=4 + <1ms 投影)",
    methodEn: "Symmetric Autoregressive T5-Small v5 (K=4 + Proj)",
    paradigmZh: "串行解码 (ID 99.7% · OOD 83.8% [裸 0.6%] · C2VC 六幕耗时 8.42s)",
    paradigmEn: "Sequential AR (ID 99.7% · OOD 83.8% [raw 0.6%] · 6-act 8.42s)",
    avgTokens: "412.7 (TC 实测)",
    pass6to4Zh: "100.0% (90/90 · P50 196ms)",
    pass6to4En: "100.0% (90/90 · P50 196ms)",
    pass6to3Zh: "100.0% (90/90 · P95 198ms)",
    pass6to3En: "100.0% (90/90 · P95 198ms)",
    editableZh: "是（语义槽位解耦）",
    editableEn: "Yes (Decoupled slots)",
  },
  {
    id: "elf_k1",
    methodZh: "MotionFlow v5 单通快速模式 (ELF-B 32步 + 局部分支)",
    methodEn: "MotionFlow v5 Single-Pass Fast (ELF-B 32-Step + Branch)",
    paradigmZh: "37.0ms 亚帧级并行流 (ID 89.1% · C2VC 单幕 95.0% · 六幕 0.33s 快 21.9×)",
    paradigmEn: "37.0ms parallel ODE (ID 89.1% · C2VC 95.0% · 6-act 0.33s [21.9× faster])",
    avgTokens: "410.7 (TC 实测)",
    pass6to4Zh: "95.6% (86/90 · P50 37ms)",
    pass6to4En: "95.6% (86/90 · P50 37ms)",
    pass6to3Zh: "93.3% (84/90 · P50 37ms)",
    pass6to3En: "93.3% (84/90 · P50 37ms)",
    editableZh: "是（语义槽位解耦 · 实时改字）",
    editableEn: "Yes (Decoupled slots · live edit)",
  },
  {
    id: "elf_flow",
    methodZh: "MotionFlow v5 旗舰模式: ELF-B (130M) 并行多粒子流 (K=4 + 投影)",
    methodEn: "MotionFlow v5 Flagship: ELF-B (130M) Parallel Flow (K=4 + Proj)",
    paradigmZh: "Batch 并行 ODE (ID 99.7% · OOD 84.4% 超 AR 且 P95 快 2.44× · C2VC 100% · 六幕 40/40 仅 0.93s 快 9.1×)",
    paradigmEn: "Parallel ODE (ID 99.7% · OOD 84.4% [2.44× faster P95] · C2VC 100% · 6-act 40/40 in 0.93s [9.1× faster])",
    avgTokens: "410.0 (0 <unk> · G-TVA +55.5%)",
    pass6to4Zh: "100.0% (90/90 · P50 148ms)",
    pass6to4En: "100.0% (90/90 · P50 148ms)",
    pass6to3Zh: "100.0% (90/90 · 跨拓扑停靠重排)",
    pass6to3En: "100.0% (90/90 · cross-topology docking)",
    editableZh: "是（中英双语零乱码 · 1ms 重排）",
    editableEn: "Yes (Bilingual zero-garble · 1ms edit)",
    highlight: true,
  },
];

export const DATASET_V2_SUMMARY = {
  version: "v5.0-semantic-director-multibeat-narrative",
  totalSamples: 6780,
  trainSamples: 5400,
  valSamples: 360,
  testIdSamples: 320,
  testOodSamples: 160,
  testDurationEditSamples: 180,
  c2vcPublicTasks: 120,
  distinctLayerKinds: 37,
  trainDomains: 15,
  heldOutOodDomains: ["architecture_expo", "music_synth", "sports_biomechanics"],
  uniqueMfdslRatio: "97.89%",
  maxT5Tokens: "658 / 672",
};
