export type Lang = "zh" | "en";

export interface CopyDict {
  appName: string;
  appMeta: string;
  colophon: string;
  navStudio: string;
  navLab: string;
  bridgeOnlineElf: string;
  bridgeOnlinePy: string;
  bridgeOffline: string;
  exportMenu: string;
  exportMfdsl: string;
  exportJson: string;
  exportMp4: string;
  exportingMp4: string;
  mp4Success: string;
  mp4NeedBridge: string;

  // Left panel — Brief, Styles, Slots
  briefHeading: string;
  briefPlaceholder: string;
  styleGalleryHeading: string;
  modeSingleLabel: string;
  modeStoryboardLabel: string;
  primaryGenerateBtn: string;
  primaryRechoreoBtn: string;
  slotsHeading: string;
  slotsHint: string;
  slotLockedTag: string;
  resetPresetBtn: string;

  // Center stage & transport
  stageProvenanceRef: string;
  stageProvenanceProjected: string;
  stageProvenanceLinearWarn: string;
  stageProvenanceElfLive: string;
  stageProvenanceEdited: string;
  overlayToggle: string;
  playBtn: string;
  pauseBtn: string;
  restartBtn: string;
  frameUnit: string;
  shotsUnit: string;
  fpsUnit: string;

  // Tolerance Diff Timeline (Signature mechanism)
  timelineHeading: string;
  rulerUnitLabel: string;
  durationLabel: string;
  compareBaselineToggle: string;
  viewingConflictBanner: string;
  restoreGuidedBtn: string;
  trackMotionFlow: string;
  trackNaiveBaseline: string;
  beatGridNote: string;
  jumpToConflictBtn: string;
  noConflictNote: string;
  storyboardShotsLabel: string;

  // Right panel — Clearance Gauges, Layer Fine-Tuner, MF-DSL Drawer
  clearanceHeading: string;
  statusAllPass: string;
  statusHasIssues: string;
  metricSafeMargin: string;
  metricCollisions: string;
  metricMinReadable: string;
  metricSlotsBound: string;
  autoProjectBtn: string;
  layerTunerHeading: string;
  layerPosX: string;
  layerPosY: string;
  layerShowStart: string;
  layerShowEnd: string;
  layerFontPx: string;
  dslHeading: string;
  dslApplyBtn: string;
  dslCopyBtn: string;
  dslCopied: string;
  dslSyntaxValid: string;

  // View 2 — Benchmark & Double-Blind A/B Evaluation Lab
  abHeading: string;
  abSubtitle: string;
  participantIdLabel: string;
  participantGroupLabel: string;
  groupExpert: string;
  groupGeneral: string;
  candidateLeft: string;
  candidateRight: string;
  syncPlayBoth: string;
  syncRestartBoth: string;
  axisIntent: string;
  axisHierarchy: string;
  axisRhythm: string;
  axisOverall: string;
  voteLeft: string;
  voteTie: string;
  voteRight: string;
  prevPairBtn: string;
  nextPairBtn: string;
  revealBlindToggle: string;
  hideBlindToggle: string;
  exportCsvBtn: string;
  exportStudyJsonBtn: string;
  completedPairsLabel: string;

  // Objective Benchmark Explorer
  benchHeading: string;
  benchSubtitle: string;
  benchDatasetCardTitle: string;
  benchCompressionCardTitle: string;
  dsTileTotal: string;
  dsTileSplits: string;
  dsTileKinds: string;
  dsTileUnique: string;
  dsTileDomains: string;
  dsTileDomainsVal: string;
  dsTileTokens: string;
  benchColMethod: string;
  benchColParadigm: string;
  benchColTokens: string;
  benchCol6to4: string;
  benchCol6to3: string;
  benchColEditable: string;
  benchNoteLiveColab: string;
  benchNoteAuditReady: string;
}

export const COPY: Record<Lang, CopyDict> = {
  zh: {
    appName: "MotionFlow Studio",
    appMeta: "浙江大学工业设计 · 时空受控动态图形系统",
    colophon: "浙江大学工业设计系 2026 届毕业设计 · 作者：金一棵 · 指导教师：李泽健",
    navStudio: "创作与约束工作台",
    navLab: "基准评测与双盲实验",
    bridgeOnlineElf: "ELF-B 本地引擎已就绪",
    bridgeOnlinePy: "Python 校验桥已连接",
    bridgeOffline: "浏览器独立矢量引擎",
    exportMenu: "导出产物",
    exportMfdsl: "下载 MF-DSL 代码 (.mfdsl)",
    exportJson: "下载场景 AST (.json)",
    exportMp4: "渲染 1080p MP4 + 120BPM 配乐",
    exportingMp4: "正在渲染 MP4 与配乐…",
    mp4Success: "已输出至 results/renders/",
    mp4NeedBridge: "离线模式下可直接下载 MF-DSL / JSON；启动 scripts/studio_bridge.py 即可一键合成 MP4。",

    briefHeading: "创作简报与风格母本",
    briefPlaceholder: "输入自然语言动态图形简报，例如：瑞士国际主义 12 栏网格数据海报，突出 99.8% 零碰撞通过率…",
    styleGalleryHeading: "正交视觉风格与空间舞台",
    modeSingleLabel: "单幕受控镜头",
    modeStoryboardLabel: "多幕叙事故事板",
    primaryGenerateBtn: "生成并校验受控动画",
    primaryRechoreoBtn: "重排当前时长公差",
    slotsHeading: "锁定文案与数值槽位",
    slotsHint: "槽位与语义布局解耦：修改任意中英文标题或指标，30fps 矢量舞台与包围盒公差在 1ms 内同步更新。",
    slotLockedTag: "已锁定",
    resetPresetBtn: "还原母本",

    stageProvenanceRef: "参考真值 MF-DSL",
    stageProvenanceProjected: "1ms 确定性受控重排 MF-DSL",
    stageProvenanceLinearWarn: "线性缩放冲突基线（反例对比）",
    stageProvenanceElfLive: "ELF-B 连续流采样输出",
    stageProvenanceEdited: "实时交互调校 MF-DSL",
    overlayToggle: "安全区与包围盒透视",
    playBtn: "播放",
    pauseBtn: "暂停",
    restartBtn: "重播",
    frameUnit: "帧",
    shotsUnit: "幕",
    fpsUnit: "30 FPS · 1920×1080",

    timelineHeading: "时空公差对比时间轴",
    rulerUnitLabel: "节拍标尺",
    durationLabel: "目标总时长",
    compareBaselineToggle: "舞台预览线性缩放反例",
    viewingConflictBanner: "当前舞台正在展示「简单线性时间缩放」引发的驻留不足或图层碰撞故障",
    restoreGuidedBtn: "切回受控重排方案",
    trackMotionFlow: "受控重排轨道",
    trackNaiveBaseline: "线性缩放基线",
    beatGridNote: "120 BPM 节拍对齐（每 15 帧一拍）",
    jumpToConflictBtn: "定位至首帧冲突",
    noConflictNote: "当前时长下全部图层净空与可读驻留均达标",
    storyboardShotsLabel: "多幕转场序列",

    clearanceHeading: "逐帧几何净空诊断",
    statusAllPass: "四维约束全部通过",
    statusHasIssues: "检测到时空公差冲突",
    metricSafeMargin: "安全区边界",
    metricCollisions: "碰撞重叠帧",
    metricMinReadable: "最短可读驻留",
    metricSlotsBound: "锁定槽位完整率",
    autoProjectBtn: "一键投影修复公差 (<1ms)",
    layerTunerHeading: "选中图层微调",
    layerPosX: "水平中心 X",
    layerPosY: "垂直中心 Y",
    layerShowStart: "入场帧",
    layerShowEnd: "退场帧",
    layerFontPx: "字号 (px)",
    dslHeading: "双向 MF-DSL 轨迹代码",
    dslApplyBtn: "解析并应用至舞台",
    dslCopyBtn: "复制代码",
    dslCopied: "已复制",
    dslSyntaxValid: "零 <unk> T5 安全语法 · 双向无损编译",

    abHeading: "双盲 A/B 视觉审美与可读性评估台",
    abSubtitle: "左右候选位置按「受试者编号 × 题组编号」确定性哈希随机盲化，不同受试者拥有独立左右顺序，支持同步播放与评分导出。",
    participantIdLabel: "受试者编号",
    participantGroupLabel: "受试者组别",
    groupExpert: "设计专业组（工业设计 / 视传）",
    groupGeneral: "普通大众组",
    candidateLeft: "候选方案 甲",
    candidateRight: "候选方案 乙",
    syncPlayBoth: "双屏同步播放",
    syncRestartBoth: "同步回到首帧",
    axisIntent: "文本意图契合度",
    axisHierarchy: "版式层次与可读性",
    axisRhythm: "动效节奏与转场自然度",
    axisOverall: "综合视觉偏好",
    voteLeft: "方案甲更优",
    voteTie: "两者持平",
    voteRight: "方案乙更优",
    prevPairBtn: "上一组",
    nextPairBtn: "下一组",
    revealBlindToggle: "揭盲查看方案归属",
    hideBlindToggle: "隐藏方案归属",
    exportCsvBtn: "导出评估表 (.csv)",
    exportStudyJsonBtn: "导出完整记录 (.json)",
    completedPairsLabel: "已完成题组",

    benchHeading: "五赛道零双标客观基准与跨拓扑时长压缩审计 (v5.0)",
    benchSubtitle: "基于 MotionFlow-Bench v5.0（6,780 条跨 18 领域多拍叙事样本，含 22 种多拍关键帧停靠拓扑与 3 个未见 OOD 领域）及 Code2Video-Compass 官方 12 维对齐评测。",
    benchDatasetCardTitle: "数据集与零泄漏隔离统计 (v5.0)",
    benchCompressionCardTitle: "跨拓扑时长压缩 (180f → 108f / 90f) 零双标评测审计",
    dsTileTotal: "验证样本总量",
    dsTileSplits: "训练 / 评测划分",
    dsTileKinds: "组件类型覆盖",
    dsTileUnique: "唯一 MF-DSL 占比",
    dsTileDomains: "领域划分 (ID+OOD)",
    dsTileDomainsVal: "15 训练 + 3 未见",
    dsTileTokens: "T5 序列长度上限",
    benchColMethod: "生成 / 编辑范式",
    benchColParadigm: "表示与求解机制",
    benchColTokens: "平均序列长度",
    benchCol6to4: "6.0s → 3.6s (108f)",
    benchCol6to3: "6.0s → 3.0s (90f)",
    benchColEditable: "槽位零乱码可编辑",
    benchNoteLiveColab: "已连接本地桥并加载 ELF-B v5 实测汇总 (eval_summary.json)",
    benchNoteAuditReady: "已同步 Colab RTX PRO 6000 零双标实测数据 (MotionFlow-Bench v5.0 & C2VC 12 维评测)",
  },
  en: {
    appName: "MotionFlow Studio",
    appMeta: "ZJU Industrial Design · Spatiotemporal-Constrained Motion System",
    colophon: "Graduation Design by Yike Jin · Advisor: Zejian Li · Industrial Design, Zhejiang University (2026)",
    navStudio: "Studio Workbench",
    navLab: "Benchmark & Blind A/B Lab",
    bridgeOnlineElf: "Local ELF-B Engine Ready",
    bridgeOnlinePy: "Python Validator Connected",
    bridgeOffline: "Standalone Browser Vector Engine",
    exportMenu: "Export",
    exportMfdsl: "Download MF-DSL (.mfdsl)",
    exportJson: "Download Scene AST (.json)",
    exportMp4: "Render 1080p MP4 + 120BPM Score",
    exportingMp4: "Rendering MP4 & Audio…",
    mp4Success: "Saved to results/renders/",
    mp4NeedBridge: "Download MF-DSL / JSON offline anytime; start scripts/studio_bridge.py for 1-click MP4 export.",

    briefHeading: "Motion Brief & Style Archetype",
    briefPlaceholder: "Describe the motion graphic brief, e.g., Swiss 12-column modular data poster highlighting 99.8% zero-overlap pass rate…",
    styleGalleryHeading: "Orthogonal Visual Styles & 2.5D Stage",
    modeSingleLabel: "Single-Shot Scene",
    modeStoryboardLabel: "Multi-Act Storyboard",
    primaryGenerateBtn: "Synthesize & Verify Motion",
    primaryRechoreoBtn: "Re-choreograph Duration",
    slotsHeading: "Locked Copy & Metric Slots",
    slotsHint: "Copy is decoupled from layout tokens: edit any bilingual title or number to update the 30fps vector stage and AABB clearance in <1ms.",
    slotLockedTag: "Locked",
    resetPresetBtn: "Reset Preset",

    stageProvenanceRef: "Reference Oracle MF-DSL",
    stageProvenanceProjected: "1ms Deterministic Projected MF-DSL",
    stageProvenanceLinearWarn: "Naive Linear-Scale Baseline (Failure View)",
    stageProvenanceElfLive: "Live ELF-B Continuous Flow Output",
    stageProvenanceEdited: "Live Interactive MF-DSL",
    overlayToggle: "Safe-Zone & AABB Overlay",
    playBtn: "Play",
    pauseBtn: "Pause",
    restartBtn: "Restart",
    frameUnit: "f",
    shotsUnit: "Shots",
    fpsUnit: "30 FPS · 1920×1080",

    timelineHeading: "Tolerance Diff Timeline",
    rulerUnitLabel: "Beat Scale",
    durationLabel: "Target Duration",
    compareBaselineToggle: "Preview Linear-Scale Failure on Stage",
    viewingConflictBanner: "Stage is currently previewing unreadable holds or AABB collisions caused by naive linear time scaling",
    restoreGuidedBtn: "Restore Guided Re-choreography",
    trackMotionFlow: "Guided Flow Track",
    trackNaiveBaseline: "Linear-Scale Baseline",
    beatGridNote: "120 BPM Beat Grid (15 frames / beat)",
    jumpToConflictBtn: "Scrub to First Conflict",
    noConflictNote: "All layers satisfy safe margins and readable hold duration",
    storyboardShotsLabel: "Multi-Shot Transition Strip",

    clearanceHeading: "Per-Frame Geometric Clearance",
    statusAllPass: "All 4 Constraint Axes Valid",
    statusHasIssues: "Spatiotemporal Conflict Detected",
    metricSafeMargin: "Safe Margin",
    metricCollisions: "Collision Frames",
    metricMinReadable: "Min Readable Hold",
    metricSlotsBound: "Locked Slots Bound",
    autoProjectBtn: "Project & Repair Clearance (<1ms)",
    layerTunerHeading: "Selected Layer Fine-Tuner",
    layerPosX: "Center X",
    layerPosY: "Center Y",
    layerShowStart: "In Frame",
    layerShowEnd: "Out Frame",
    layerFontPx: "Font Size (px)",
    dslHeading: "Bidirectional MF-DSL Code",
    dslApplyBtn: "Parse & Apply to Stage",
    dslCopyBtn: "Copy DSL",
    dslCopied: "Copied",
    dslSyntaxValid: "Zero-<unk> T5-Safe Grammar · Lossless Roundtrip",

    abHeading: "Double-Blind A/B Aesthetic & Readability Lab",
    abSubtitle: "Left/Right placement is deterministically hashed from (Participant ID × Trial ID) so side assignment varies per rater while staying reproducible.",
    participantIdLabel: "Participant ID",
    participantGroupLabel: "Participant Cohort",
    groupExpert: "Design Specialists (ID / Visual Comm)",
    groupGeneral: "General Viewers",
    candidateLeft: "Candidate Alpha",
    candidateRight: "Candidate Beta",
    syncPlayBoth: "Sync Play Both",
    syncRestartBoth: "Sync Reset Frame 0",
    axisIntent: "Prompt & Copy Fidelity",
    axisHierarchy: "Visual Hierarchy & Readability",
    axisRhythm: "Motion Rhythm & Transitions",
    axisOverall: "Overall Aesthetic Preference",
    voteLeft: "Prefer Alpha",
    voteTie: "Tie",
    voteRight: "Prefer Beta",
    prevPairBtn: "Previous",
    nextPairBtn: "Next Pair",
    revealBlindToggle: "Unblind Provenance",
    hideBlindToggle: "Hide Provenance",
    exportCsvBtn: "Export Study (.csv)",
    exportStudyJsonBtn: "Export Full Log (.json)",
    completedPairsLabel: "Completed Trials",

    benchHeading: "5-Track Zero-Double-Standard Benchmark & Duration Audit (v5.0)",
    benchSubtitle: "Grounded in MotionFlow-Bench v5.0 (6,780 multi-beat records across 22 topologies & 18 domains, 3 held-out OOD domains) and official Code2Video-Compass 12-metric evaluation.",
    benchDatasetCardTitle: "Dataset v5.0 & Zero-Leakage Quarantine",
    benchCompressionCardTitle: "Cross-Topology Duration Compression (180f → 108f / 90f) Audit",
    dsTileTotal: "Total Validated",
    dsTileSplits: "Train / Eval Splits",
    dsTileKinds: "Component Kinds",
    dsTileUnique: "Unique MF-DSL",
    dsTileDomains: "Domains (ID + OOD)",
    dsTileDomainsVal: "15 Train + 3 OOD",
    dsTileTokens: "T5 Token Budget",
    benchColMethod: "Generation / Edit Method",
    benchColParadigm: "Representation & Solver",
    benchColTokens: "Avg Token Budget",
    benchCol6to4: "6.0s → 3.6s (108f)",
    benchCol6to3: "6.0s → 3.0s (90f)",
    benchColEditable: "Editable Zero-Garble Copy",
    benchNoteLiveColab: "Connected to local bridge with live ELF-B v5 summary (eval_summary.json)",
    benchNoteAuditReady: "Synced with RTX PRO 6000 zero-double-standard v5.0 & official C2VC 12-metric audit",
  },
};
