# MotionFlow 研究记录（v3.1 规划）：成片视觉质量复盘与“满版高张力 + 零乱码 + 多幕快切”升级方案

- **记录日期**：2026-12-22
- **项目名称**：基于流匹配的连续扩散文本生成方法研究——面向时空约束的组件化 MG 动画生成（MotionFlow）
- **作者 / 专业**：金艺轲（浙江大学工业设计专业，指导教师：李泽健）
- **关联前序文档**：
  - [2026-12-22_v3_natural_language_slotfree_architecture.md](./2026-12-22_v3_natural_language_slotfree_architecture.md)
  - [2026-12-22_motionflow_comprehensive_summary_v1_to_v3.md](./2026-12-22_motionflow_comprehensive_summary_v1_to_v3.md)

---

## 1. 背景：与 `fy-code-animation` 标杆成片的逐帧视觉对比复盘

在完成 `v3` 纯英文无 `slot` 端到端架构升级与 Colab `NVIDIA A100` 训练评测后，我们将 `ELF-B v3` 直接生成的 6 条单镜视频（`results/renders/elf_v3_natural_language/01..06`）与前沿大模型配合 `fy-code-animation` Skill 生成的 30 秒概念宣传片 `MotionFlow-Concept.mp4`（以及本项目同一套 Remotion 渲染器前期渲染的标杆长片 `bauhaus_motionflow_30s.mp4`、`motionflow_6styles_30s.mp4`）进行了逐帧抽图对比。

**核心诊断结论**：当前 `ELF-B v3` 端到端直出的 6 条单镜视频在视觉审美、文字精致度与动态叙事节奏上与 `fy-code-animation` 仍存在显著差距。经代码与抽帧交叉排查，该差距可明确拆解为两部分：
- **80% 来自当前 v3“生成—投影—渲染”链路中 5 项可定位、可彻底根治的工程与训练短板**（导致甚至未能发挥出本项目自身 Remotion 多风格渲染器原本已具备的视觉上限）；
- **20% 来自 `0.1B`（105M）轻量非自回归流匹配模型与“千亿前沿大模型手写数百行底层 C++ 矢量绘图代码 + 多轮截图修图 Agent 工作流”之间的客观范式边界**。

---

## 2. 五大具体视觉病灶与代码级根因定位

| 序号 | 抽帧暴露的直观病灶 | 典型问题样本 | 代码级与模型级根本原因 |
| :--- | :--- | :--- | :--- |
| **病灶 1** | **刺眼异常配色与包豪斯浅底白字样式回退 Bug** | `01_v3_swiss` 出现刺眼荧光黄外框 `#E9EE55`；`04_v3_bauhaus` 出现惨白半透明毛玻璃卡片叠在米白底 `#F7F1DF` 上完全看不清，且转场帧半透明重影。 | ① 让 `105M` 非自回归模型逐字符并行预测 `#RRGGBB` 十六进制色码，单个 T5 子词滑移即将瑞士暖纸白 `#EFECE6` 解码为荧光黄 `#E9EE55`；<br>② `renderer/src/components/MotionFlowCanvas.tsx` 中 `BAUHAUS_KINDS` 仅拦截了 7 类专属组件，导致 `style=bauhaus` 下的通用 `metric`、`chart`、`stat_card` 回退到暗色主题白字半透明卡片；<br>③ 两拍 `fade_out=46..58` 与 `fade=48..60` 交叠过宽导致画面发灰重影。 |
| **病灶 2** | **非自回归自由拼写产出“火星文”伪词与脏数据** | `01` 出现 `"28xx"` 与重复主副标题；`04` 出现 `"I. my THE COURT"`；`05` 出现 `"Sassiquet \| BANDing"` 与 `"EXPLAINER RECENCE"`；`06` 出现 `"ComPTION verified"`；柱状图 `data=98,0.677,90` 混入小数导致中间柱高塌缩为 `1`。 | `ELF-B`（105M）全序列独立位置 `argmax` 解码缺乏自回归语言模型的左向右子词连贯约束；而 `model/projection.py` 目前仅对与 Prompt 词编辑距离 $\ge 0.78$ 的近似词做吸附，对距离较远的非英语无意义子词拼接（如 `Sass`+`iquet`、`RE`+`CENCE`）未做英语词典净网拦截。 |
| **病灶 3** | **孤立单幕“三格 PPT 站桩 7 秒” vs “30 秒 8 幕快切叙事”** | `01..06` 全部为 `3s–8s` 不切镜头的单幕，且结构高度趋同为“顶标题 + 左数字 + 右图表”三格仪表盘。 | `MotionFlow-Concept.mp4` 在 30 秒内切了 **8 幕截然不同的构图**（平均每 `3.5s` 卡 120 BPM 节拍切换新场景：片头构成 $\rightarrow$ 圆形车窗 $\rightarrow$ 三层轨道拆解 $\rightarrow$ 圆表盘提问 $\rightarrow$ 指针拖拽时间轴 $\rightarrow$ 全屏列车穿城 $\rightarrow$ 胶片条核验 $\rightarrow$ 品牌收束）。单拿一张 7 秒不切镜头的三格图表与 8 幕叙事成片对比，天然缺乏蒙太奇节奏与叙事张力。 |
| **病灶 4** | **前 `0.5s` 入场后画面“冻住”，`95%` 样本丢失显式运动语句** | `01`、`02`、`05`、`06` 在前 15 帧入场动画播完后，剩余 `5s–7s` 像素几乎静止。 | 统计 `ELF-B v3` 在 `test_id` 生成的 206 条合格样本：**仅 `10` 条（`4.8%`）含 `spring`，`0` 条含 `kf`，仅 `11` 条（`5.3%`）含 `cam` 运镜**；且部分静态图表组件在入场完成后缺乏持续贯穿镜头生命周期的二级微动效（Secondary / Ambient Motion）。 |
| **病灶 5** | **版式构图过于保守稀疏，中央大片死空间** | `02_blueprint`、`05_riso`、`06_ood` 组件偏小且缩在四角，画布中央 `50%–60%` 留空，缺少平面构成冲击力。 | `scripts/build_datasets.py` 在合成训练数据时为优先迁就 100% 零碰撞率，将卡片 `size`（如 `0.34×0.36`）和字号设得过小，缺少 `fy-code-animation` 及 `style_02_swiss.png` 那种满版 12 栏模数分割、超大视觉主焦点（Giant Typography / Hero Graphic）与阶梯递进的数据张力。 |

---

## 3. 客观范式边界界定（论文学术定位准则）

在制定改进方案时，必须对两类系统的客观物理边界保持清晰、诚实的学术界定：

- **前沿编码 Agent 工作流（`fy-code-animation`）**：依托百亿/千亿级前沿自回归大模型 + 设计风格库提示词，针对单一命题编写 **400–800 行专属 C++17 CoreGraphics / Canvas 矢量绘制代码**（如 `MotionFlow-Concept-Source` 中 `422` 行 `scene.cpp` + `90` 行 `score.py`），并配合抽帧脚本进行**多轮人工/多模态看图修 Bug**，单条成片生成周期约 **10–20 分钟**。其强项是可以为任意具象故事自由手绘全新矢量插画。
- **本研究轻量连续流匹配架构（`MotionFlow: 105M ELF-B + MF-DSL v0.2`）**：依托仅 **`0.1B`（105M）参数**的非自回归潜空间流匹配模型，在 **单镜 `65 ms`、6 幕并行 `1.75 s`（比 Agent 写底层代码快 500–1000 倍）** 内从纯英文自然语言端到端并行生成结构化、可局部编辑、经 `<1 ms` 确定性验证零碰撞的组件化动态图形 DSL。
- **改进目标边界**：我们不追求让 `105M` 流模型凭空手绘任意具象 C++ 卡通/风景插画，但必须在**组件化商业动态海报、数据叙事、系统架构拆解、UI 交互演示与 24–30 秒多幕快切 MG** 核心场景下，**100% 消灭配色翻车、英文乱码与静态站桩**，使 `ELF-B` 端到端生成成片稳定达到本项目渲染器标杆（如 `bauhaus_motionflow_30s.mp4`、`style_02_swiss.png`、`style_05_riso.png`）的专业平面构成与动态节奏水准。

---

## 4. 两阶段靶向升级技术方案（保持 100% 纯英文无 `slot` 端到端架构）

在不回退外挂 `slot`、完全保留 **“纯英文自然语言输入 $\rightarrow$ 自包含内联文案 `MF-DSL v0.2` 输出”** 的前提下，分两阶段实施升级：

### 阶段一：本地渲染器、投影净网层与多幕快切编排升级（零 GPU 成本，立即见效）

#### 1.1 全艺术风格组件视觉补齐（根治 `04_bauhaus` 浅底白字毛玻璃回退）
- **修改位置**：`renderer/src/components/MotionFlowCanvas.tsx`、`renderer/src/components/bauhaus/BauhausPosterLayers.tsx` 及 `renderer/src/components/styles/StyleLayerRenderer.tsx`。
- **具体措施**：
  - 将 `bauhaus` 正式纳入全组件接管风格体系：当 `scene.style === "bauhaus"` 时，包括 `metric`、`stat_card`、`chart`、`onda_chart`、`line_chart`、`ring`、`pie_card`、`bento_grid`、`callout`、`progress_steps`、`terminal`、`badge` 在内的所有通用组件均使用**包豪斯构成主义高对比视觉语言**渲染（暖米宣纸底 `#F7F1DF` 或深炭黑底 `#11141A` + 高饱和红 `#F3462B` / 钴蓝 `#163FD2` / 明黄 `#FFCC18` 实心几何色块 + `4px` 纯黑硬边线框 + 无阴影高锐度几何数字排版），彻底切断向暗色半透明毛玻璃组件的错误回退；
  - 同步审查 `swiss`、`riso`、`ink`、`blueprint` 下所有长尾组件的对比度（确保任意文字与其所在色块底色的明度对比度严格满足 WCAG AAA $\ge 7:1$），并优化多拍衔接时的交叉淡入淡出曲线，杜绝半透明叠印发灰。

#### 1.2 大师级设计色板吸附（Curated Design-System Palette Snapping，根治 `#E9EE55` 荧光色失真）
- **修改位置**：`model/projection.py`。
- **具体措施**：
  - 为 `bauhaus`、`swiss`、`blueprint`、`keynote`、`riso`、`ink`、`onda` 各内置 4–6 套经过严格色彩学与明度对比校验的大师级标准调色板簇（如瑞士经典暖灰朱红 `#EFECE6 / #111111 / #E0241A / #6E6A63`、包豪斯原色构成 `#F7F1DF / #11141A / #163FD2 / #F3462B / #FFCC18`、Riso 纸感双色叠印 `#F4EEE2 / #152238 / #FF4C3B / #008080` 等）；
  - 当 `ELF-B` 非自回归解码出的 `palette` 存在格式残缺、背景与主文字明度差不足，或偏离该风格合法色域时，按 RGB/感知色差最近邻自动吸附至最匹配的标准设计色板，100% 杜绝荧光黄等解码脏色。

#### 1.3 英语词典 + Prompt 实体词库双重净网（Lexicon-Grounded Copy Sanitization，根治“火星文”乱码）
- **修改位置**：`model/projection.py`。
- **具体措施**：
  - 构建“**当前输入 Prompt 实词表 + 标准英语常用词典（系统内置词库 + MG/科技/设计领域专业词库）**”双层合法词表；
  - 对 `text="..."` 与 `sub="..."` 中的每个英文词执行确定性净网：
    1. 若单词存在于输入 Prompt 或标准英语词典中，原样保留；
    2. 若单词属于非自回归子词滑移产出的“非英语伪词”（如 `"Sassiquet"`、`"RECENCE"`、`"ComPTION"`），优先匹配编辑距离最近的 Prompt 原始实词，否则回退替换为与当前 `theme` / 组件 `kind` 匹配的干净专业英文术语；
    3. 自动清理重复量纲与口吃前缀（如 `"28xx"` $\rightarrow$ `"28x"`、`"% 99%"` $\rightarrow$ `"99%"`、`"I. my THE COURT"` $\rightarrow$ `"I. THE COURT"`），消除 `text` 与 `sub` 完全雷同的冗余展示；
    4. 清洗 `data=` 序列中的异常小数（如 `98,0.677,90` 自动规范化为合理的整数阶梯对比序列），保证图表视觉高低错落有致。

#### 1.4 全组件贯穿式二级动效与默认呼吸运镜（根治前 `0.5s` 后画面静止罚站）
- **修改位置**：`renderer/src/components/` 各组件层与 `model/projection.py`。
- **具体措施**：
  - **渲染层贯穿式连续微动效（Continuous Intra-Shot Motion）**：让所有组件在完成入场过渡（前 `0.5s`）后，在整个 `show` 生命周期内持续呈现有设计节制的动态细节——
    - `chart` / `onda_chart` / `line_chart`：120 BPM 节拍驱动的峰值扫描游标、数据点呼吸脉冲与高亮轮巡；
    - `ring` / `pie_card` / `stopwatch_dial`：外圈精密刻度环缓慢匀速旋转、指针微摆与游标读数跳动；
    - `skyline` + `train` / `track_lanes` / `timeline_editor`：列车与背景云层/建筑持续视差横移、时间轴播放头（Playhead）与拖拽光标连续滑动推进、帧计数器实时滚动；
    - `viewfinder` / `filmstrip_stats` / `terminal` / `node_graph`：胶片齿孔连续匀速横滚、取景框十字准星对焦微动、终端命令行逐行打印与光标闪烁、节点连线脉冲流向；
  - **默认微幅呼吸运镜**：对于 `onda`、`keynote`、`blueprint` 等空间感场景，若模型未显式输出 `cam` 语句，默认赋予极克制的连续电影感微推镜（如 `zoom=1.00..1.04` 配合景深层微视差），彻底消除“静态 PPT 截图感”。

#### 1.5 基于 `ELF-B v3` 并行生成真正的 `24s–30s`（6 幕快切 + 风格转场 + 分段配乐）完整叙事成片
- **新增/升级脚本**：`scripts/generate_v3_showcase_films.py`（调用本地 `checkpoints/best_elf_mfdsl_v3_ema_fp16.pt` 与 `guided_sample_storyboard`）。
- **具体措施**：
  - 对标 `fy-code-animation` 的 **每 `3.5s–4.5s` 一幕** 快切叙事密度，不再仅用孤立的 7 秒单镜头代表模型水平，而是给定完整英文创意主题，拆解为 **6 个视觉构图截然不同的连续分镜英文 Prompt**（例如：① 满版巨字破题海报 $\rightarrow$ ② 取景窗/架构概览 $\rightarrow$ ③ 多轨道/流程步骤拆解 $\rightarrow$ ④ 时间轴/终端动态演进 $\rightarrow$ ⑤ 关键量化指标与阶梯图表实证 $\rightarrow$ ⑥ 胶片逐帧核验与品牌收束）；
  - 将 6 条纯英文分镜 Prompt 组成 `Batch=6` 送入本地 `ELF-B v3` **一次性并行流匹配采样**，经阶段一升级后的投影净网与 1ms 四维验证器校验后，通过 Remotion `<TransitionSeries>`（衔接 `bauhaus-curtain`、`swiss-knife`、`riso-roller`、`depth-push` 等几何转场）与 120 BPM 多段落立体声配乐，直出 24–30 秒商业级多幕成片。

---

### 阶段二（可选进阶）：满版高动态数据集 `MotionFlow-Bench v3.1` 与 A100 增量精调

若希望 `ELF-B` 模型在**不依赖后处理兜底的裸采样阶段**即原生具备更强的平面构成美感与丰富组件/运动多样性，可在阶段一验证满意后执行一次轻量数据与权重升级（Colab A100 约 **20–25 分钟**）：

1. **重构 `scripts/build_datasets.py` 合成版式美学规范**：
   - **满版高密度模数构图**：放大核心主视觉与大标题占画布比例（占幅提升至 `75%–88%`），引入非对称左右分栏、上下黄金分割与满版 Bento 网格，消除四角小卡片与中央大空洞；
   - **平衡 36 类高表现力叙事组件权重**：大幅降低单一“标题 + 数字 + 柱状图”仪表盘占比（控制在 `<20%`），显著提升 `skyline + train`、`viewfinder`、`track_lanes`、`stopwatch_dial`、`timeline_editor + cursor`、`filmstrip_stats`、`node_graph`、`studio_window`、`code_diff`、`bento_grid`、`progress_steps` 等高动态叙事场景比例；
   - **强制丰富运动学语句与标准色板**：令 `85%+` 的训练目标 `MF-DSL` 原生包含多组交错 `spring` 物理弹簧、`kf` 连续位移轨迹（如列车穿行、游标拖拽）或 `cam` 2.5D 相机推拉，且训练目标 `palette` 100% 取自大师级高对比标准色板。
2. **基于 `v3` 权重的快速增量精调（20 Epochs）**：
   - 直接加载 `best_elf_mfdsl_v3_ema_fp16.pt` 作为起点，在 `v3.1` 满版高动态纯英文训练集上精调 20 Epochs（约 `3,000` 步，`~22` 分钟），刷新测试集指标后立即关停云端 GPU。

---

## 5. 升级验收标准（Acceptance Criteria）

完成改进后，新生成的 `ELF-B` 视频成片须全部通过以下 5 项视觉与客观检验：
1. **零脏色与零样式回退**：`bauhaus`、`swiss`、`riso`、`ink`、`blueprint`、`keynote`、`onda` 全风格画面色彩纯正，文字与底色对比度全部 $\ge 7:1$，彻底无荧光色框与浅底白字卡片；
2. **100% 纯正英文屏显文案**：画面上所有单词均为合法英文词或输入 Prompt 专有名词，零伪词乱码、零 `"28xx"` 重复后缀、零异常浮点柱高；
3. **全程零静止死帧**：任意连续 `0.5s`（15 帧）区间内画面均存在清晰的组件连续二级动效、节拍交互或相机视差运动；
4. **多幕快切大片节奏**：交付至少 2–3 条由 `ELF-B` 并行生成的 **24–30 秒 6 幕快切完整成片**（平均每幕 `3.5s–4.5s`，6 幕构图类型互不重复，配风格化几何转场与 120 BPM 立体声编曲）；
5. **1ms 四维硬约束 100% 达标**：所有单镜与多幕成片 100% 通过 `validate_scene` / `validate_storyboard`（语法合法、Prompt 核心实体忠实、安全区内零包围盒碰撞、净可读停留帧充足）。
