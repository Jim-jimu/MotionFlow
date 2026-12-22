# MotionFlow 研究记录：公开基准复用、双轨评测体系与 30s 多幕并行流匹配架构设计

- **记录日期**：2026-12-22
- **项目名称**：基于流匹配的连续扩散文本生成方法研究——面向时空约束的组件化 MG 动画生成（MotionFlow）
- **作者 / 专业**：金艺轲（浙江大学工业设计专业，指导老师：李泽健）
- **关联前序实测**：[2026-12-21_elf_tokenizer_report.md](../results/probes/2026-12-21_elf_tokenizer_report.md)

---

## 1. 背景与核心问题演进

在完成 `MF-DSL` 分号键值语法（对 `google-t5/t5-small` 实现 `0 <unk>` 与 100% 往返无损）、1ms 级逐帧确定性时空约束验证器（`dsl/`）以及 `degueba/onda` 视觉引擎移植（`renderer/`）后，项目进入数据构建与模型实验阶段，需明确解决三个关键设计决策：

1. **公开基准与数据集如何复用**：2025–2026 年新发布的 `figma-ai/motion-graphics-bench`、`code2video-compass/Code2Video-Compass` 与 `HeyGen Code2Video` 能否用于本项目的训练与评测？
2. **主观审美与用户实验如何设计**：除客观硬约束通过率外，工业设计毕业论文应如何组织严谨、轻量的人因审美与交互评估？
3. **如何突破“3–8 秒单场景”限制扩展至 25–30 秒复杂商业成片**：在 `ELF-B`（105M 参数）底层冻结 `t5-small` `512` token 窗口硬上限的前提下，如何让连续流匹配生成 30 秒级多幕复杂 MG 视频，并把并行生成优势最大化？

---

## 2. 现有代码驱动动画（Code-to-Video / MG）基准横向调研与复用策略

### 2.1 主流公开基准对比

| 基准 / 数据集 | 发布机构与文献 | 规模与开源协议 | 输入 $\rightarrow$ 输出范式 | 核心评测机制 | 与 MotionFlow 的关系与复用定位 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Code2Video-Compass** | Chen et al., 2026.11 ([arXiv:2610.28416](https://arxiv.org/abs/2610.28416), [HF Dataset](https://huggingface.co/datasets/code2video-compass/Code2Video-Compass)) | 共 2,104 题（含 **718 题纯文本 T2V**）；代码 `Apache-2.0`，数据 `CC BY-NC 4.0` | 详细创意剧本（含 `events` 事件序列与复杂度分级 `C1-C3`/`D1-D3`） $\rightarrow$ **Remotion** / HTML / SVG 视频代码 | 12 项客观指标 + 5 项主观指标 + 每题专属 **QA Checklist** | **最高契合度外部基准**。其 10 大类别中的前 7 类（品牌宣传、动态字体排版、UI 产品展示、数据图表叙事、片头标题、广电字幕包装、概念解析）与 Onda 组件体系 1:1 对应。 |
| **MotionGraphicsBench** | Stanford & Figma AI, 2026.11 ([arXiv:2611.10592](https://arxiv.org/abs/2611.10592), [HF Dataset](https://huggingface.co/datasets/figma-ai/motion-graphics-bench)) | 100 道测试题（无训练集）+ 72,480 条模型输出与 1,980 条人工标注；数据 `CC BY-NC-SA 4.0`，代码 `MIT` | 现成静态 `<svg>` 代码 + 自然语言动作编辑指令 $\rightarrow$ 操纵 SVG DOM 的 GSAP 代码 | Playwright 逐帧提取仿射矩阵与包围盒，运行**确定性 Python 验证程序**（与人类一致率 **93.3%**） | **方法论权威背书与验证原语参考**。任务属于“底层矢量图标微动效绑定”，不直接作训练集，但其实证结论直接支撑本项目“确定性逐帧时空程序验证优于纯 VLM 主观打分”的核心论点。 |
| **HeyGen Code2Video / HyperFrames** | HeyGen Research & Artificial Analysis, 2026 ([GitHub](https://github.com/heygen-com/hyperframes)) | 开源渲染框架 + `Code2Video-AA` Elo 榜单 | 产品/品牌 Brief $\rightarrow$ HTML + GSAP 商业宣传片 | 5 维成对盲评（*Engagement, Prompt Intent, Composition, Temporal Consistency, Craft*） | **审美评估维度对标**。复用其工业界公认的 5 维动态设计评价轴构建主观盲评问卷与自动化多模态裁判。 |
| **InternSVG / SArena** & **Show Lab Code2Video (MMMC)** | 上海 AI Lab ([arXiv:2510.11341](https://arxiv.org/abs/2510.11341)) / NUS Show Lab (ICML) | SVG SMIL 动画集 / Python `Manim` 数学科普课件集 | 文本 $\rightarrow$ `<svg>` 路径动画或 `Manim` 几何教学视频 | 矢量相似度 / `TeachQuiz` 知识点问答 | **文献综述（Related Work）边界对照**，区分底层矢量/教学课件与商业版式 MG。 |

### 2.2 实测 `Code2Video-Compass` 原始样本后的两项物理约束发现

通过对 `Code2Video-Compass` 的 `t2v` 真实样本（如 `C2VC-0001-t2v` 至 `C2VC-0578-t2v`）抽样检查，确认不能将原始数据不加适配地直接裸喂给单次 `ELF`：
1. **单条 Prompt 长度超限**：`Code2Video-Compass` 原始 `prompt` 多为 20–60 秒、含 4–8 个连续事件阶段（`events`）的完整分镜脚本，单条长度达 **4,000–6,000 字符（约 1,000–1,500 tokens）**，远超 `ELF-B` 冻结 `t5-small` 的 **`512` token 总序列上限**。
2. **非组件化品类需透明过滤**：其第 8 类（手绘卡通角色叙事，如企鹅破壳孵蛋 `C2VC-0003`）、第 9 类（抽象粒子实验）与第 10 类（写实 3D 渲染）不属于组件化版式/数据 MG 范畴。

---

## 3. 从 6 秒单镜到 30 秒复杂成片：多幕并行流匹配架构（Multi-Scene Parallel Flow Architecture）

### 3.1 Token 预算账本：为什么单次序列不应硬塞 30 秒

根据 Colab T4 分词器探针实测（`google-t5/t5-small`，`max_length = 512`）：
- 结构化条件前缀 `Condition`（含主题、时长、画幅、风格、槽位摘要）约占 **`80–130` tokens**；
- 单个 `MF-DSL` 图层语句（含类型、槽位、归一化坐标、尺寸、帧区间、颜色）约占 **`35–48` tokens**；
- 一个包含 2–3 拍叙事推进、4–6 个 Onda 组件图层的 **4s–8s 单镜头（Atomic Scene）**，其 `Condition + MF-DSL` 总长恰好落在 **`260–440` tokens** 的黄金甜点区内。

若强行将一条 30 秒、含 20–25 个图层的长视频塞入**单次** 512-token 窗口，不仅必然触发物理截断（需 `1,200–1,600` tokens），而且违背专业动态图形设计的真实构成规律——**任何优秀的 30 秒商业 MG 成片均由 4–6 个紧凑的 `4s–7s` 叙事分镜（Scenes / Shots）配合镜头转场（Transitions）构成，而非同一画布堆叠 20 个元素站桩 30 秒**。

### 3.2 分幕规划 + `ELF` Batch 并行流采样 + Onda 电影级转场组装

我们将系统架构划分为 **“原子镜头层（`SceneSpec` / `MF-DSL`）”** 与 **“多幕故事板层（`StoryboardSpec`）”** 两级：

```text
用户 25~30s 复杂需求 / Code2Video-Compass 多阶段长剧本 (含 K=4~6 个 events)
   │
   ▼  Stage 1: 分幕故事板规划器 (Storyboard Planner)
   │  • 锁定全片统一视觉基因：全局品牌调色板 Palette、画幅 Size、安全区 Safe、字体风格 Style=onda
   │  • 按总时长预算 F_total 与转场重叠帧 τ 分配各幕帧数 d_1..d_K，提取各幕文案槽位 Slots_k 与条件 c_k
   │
   ├──▶ [Shot 1: 6.0s 品牌破题]   (c_1, Slots_1) ──┐
   ├──▶ [Shot 2: 6.6s 核心主张]   (c_2, Slots_2) ──┤
   ├──▶ [Shot 3: 6.6s 数据图表]   (c_3, Slots_3) ──┼──▶ 拼成 Batch = K (每条均严守 <= 512 tokens)
   ├──▶ [Shot 4: 7.2s Bento 矩阵] (c_4, Slots_4) ──┤    在 GPU 上【单次 Batch 并行】执行 32-step ODE 流匹配采样！
   └──▶ [Shot 5: 6.0s 落版署名]   (c_5, Slots_5) ──┘
                                                   │
   ▼  Stage 2: 逐镜 1ms 确定性时空硬约束验证 + 局部靶向重采样 (Localized Repair)
   │  • 对 Shot 1..K 并行执行 validate_scene()（语法、必选槽位、8% 安全区、防碰撞、跨转场净可读帧）
   │  • 若仅 Shot 3 发生碰撞，仅对 Shot 3 单独引导重采样，其余合格分镜零改动保留！
   │
   ▼  Stage 3: Remotion <TransitionSeries> + Onda 转场引擎确定性合成
   │  • 接入已移植的 Onda 专业转场（blur 光学离焦、depth-push 纵深推镜、glass-wipe 毛玻璃擦除、zoom 穿镜等）
   └──▶ 输出帧级精确的 25~30s 1080p@30fps 商业级成片
```

#### 精确帧时长守恒公式
设故事板包含 $K$ 个分镜（帧数分别为 $d_1, d_2, \dots, d_K$），相邻分镜之间插入 $K-1$ 个时长为 $\tau_k$ 帧（默认 `18` 帧，即 `0.6s`，配 `HOUSE_EASE` 曲线）的转场。由于 Remotion `<TransitionSeries>` 在转场期间将上一镜尾部与下一镜头部重叠 $\tau_k$ 帧，全片精确总帧数为：

$$F_{\text{total}} = \sum_{k=1}^{K} d_k - \sum_{k=1}^{K-1} \tau_k$$

例如 $K=5$ 个分镜取 $(180, 198, 198, 216, 180)$ 帧（合计 $972$ 帧），配 $4$ 个 $18$ 帧转场（重叠 $72$ 帧），则最终成片总帧数恒等于：

$$F_{\text{total}} = 972 - 4 \times 18 = 900 \text{ frames} = 30.00 \text{ s } (@30\text{fps})$$

#### 该架构对毕设的三大核心收益
1. **训练零额外风险**：`ELF-B`（105M）只需在 Colab T4/L4 上专注训练 **`3s–8s` 单镜多拍原子生成**，无需强改 `t5-small` 的 512 预训练位置编码，收敛快、风险可控。
2. **并行推理与全局时长弹性缩放碾压自回归写代码**：
   - 自回归大模型写一条 30 秒完整 HTML/TSX 视频需串行解码 2,500–4,000 tokens（数十秒），且修改全片总时长（如 **30s 压缩至 20s**）必须整份代码推倒重写；
   - `MotionFlow` 将 5 个分镜组成 `Batch = 5` 在 GPU 上**同时并行去噪**，模型采样耗时与生成单条 6 秒几乎相同；当全片从 30s 压缩至 20s 时，规划器重分配各镜帧预算，`ELF` 一次性并行重排 5 幕内部所有组件的入场与停留时序。
3. **局部可编辑性（对接毕业展 `MotionFlow Studio` 工作台）**：观众可在多幕时间轴上单独点选任意一幕微调时长、锁定标题或更换转场，其余分镜不受干扰。

---

## 4. 双轨实验评测与三层人因审美评估设计

为保证毕业论文因果归因严密（避免评委将“Onda 组件库本身的视觉升级”混淆为“流匹配算法的增益”），实验采用 **双轨客观评测 + 三层主观人因评估**：

### 4.1 双轨客观实验（Objective Dual-Track）

1. **轨道 A：受控核心基准 `MotionFlow-Bench`（论文第 4.1–4.3 节主实验）**
   - **严格控制变量**：`基础条件 ELF`、`约束引导/重采样 ELF`、`同规模 AR`、`Qwen3.5-9B/27B`、`规则线性时间缩放` **全部共用同一套 `MF-DSL` 语法、验证器与 Onda 渲染器**，仅改变生成机制。
   - **两大子任务**：
     - *Task A1（多时长受控生成）*：给定 `(Condition, Slots)` 生成 `3s / 4s / 6s / 8s` 动画，按留出模板族区分同分布（ID）与组合外（OOD）；
     - *Task A2（时长压缩重排）*：将合格 `6s`（或 `30s` 五幕）动画压缩至 `4s / 3s`（或 `20s`），锁定必选文案槽位，对比一次全部硬约束通过率、违规类别分布（语法/语义遗漏/越界/碰撞/可读时长不足）及首个合格预览耗时（P50 / P95）。

2. **轨道 B：外部公开基准 `Code2Video-Compass (MG-Core 子集)`（论文第 4.4 节泛化与跨范式评测）**
   - **透明筛选规则**：从 `Code2Video-Compass` 的 `718` 道 T2V 题目中，按官方 `taxonomy` 筛出属于前 7 类商业/排版/数据/UI MG 的公开测试集（严格与训练合成种子物理隔离，零数据泄漏）。
   - **单镜与多幕双模式评测**：
     - 利用每道题官方标注的 `events` 序列，既可提取核心单幕测 `3s–8s` 原子生成，也可按 `events` 拆分为 `4–6` 幕直接生成 **20s–30s 完整多幕视频**；
     - 同时开展 **同表示对比**（同在 `MF-DSL` 下 `ELF` vs `Qwen`）与 **跨范式系统对比**（`MotionFlow 105M ELF + MF-DSL` vs `通用大模型原生自由编写 HTML/Remotion 代码`），对比编译渲染成功率、版式零碰撞率、生成延迟与 QA Checklist 达成率。

### 4.2 三层主观审美与交互用户实验（Human Evaluation for Industrial Design）

针对工业设计专业答辩要求，建立轻量、高信度的三层评估：
1. **第一层（全量测试集自动预评）**：参照 `Code2Video-Compass` 与 `HeyGen Code2Video-AA` 协议，在全量测试集上统计多模态裁判成对偏好。
2. **第二层（16–20 道分层抽样题 × 16–20 名被试双盲 A/B 视觉盲评）**：
   - **被试分组**：8–10 名工业设计/视觉传达背景被试（专业组）+ 8–10 名非设计背景被试（大众组）；
   - **盲评机制**：构建专用本地/Web 并排双盲播放页，随机打乱左右顺序并隐去方法名（允许平局 Tie），按 **① 主题意图契合度、② 版式层级与清晰可读性、③ 动效节奏与转场流畅感、④ 整体视觉偏好** 4 维计分；
   - **防幸存者偏差准则**：单独报告“包含渲染失败判负的端到端系统胜率”与“双方均成功渲染子集上的纯视觉胜率”。
3. **第三层（毕业展 `MotionFlow Studio` 工作台 5–8 人可用性走查）**：
   - 围绕“生成多幕动画 $\rightarrow$ 拖动总时长滑块压缩时长 $\rightarrow$ 锁定槽位局部微调导出”核心任务流，采集 **SUS 系统可用性量表** 与定性访谈反馈，支撑论文第五章系统验证。

---

## 5. 近期工程与实验落地路线与 2.5D 升级实测结论（已完成归档）

1. **阶段 A（30s 多幕故事板协议 + 2.5D 透视运镜与投影包络验证）**：
   - 在 `dsl/` 中新增 `StoryboardSpec`、`ShotSpec`、`CameraSpec`（`cam zoom=z0..z1 rx=a0..a1 ry=b0..b1 pan=...`）、图层 `z` 三层景深视差与 `tilt` 面板空间倾角；
   - 基于 W3C CSS Transforms Level 2 三维旋转与 `perspective(1300px)` 投影方程，在 `dsl/kinematics.py` 与 `renderer/src/shared/kinematics.ts` 中同步实现 **1ms 级逐帧 2.5D 屏幕投影包络验证（`project_25d_aabb`）**，能精确捕获平面正交坐标无交集、但在推镜与 Z 轴视差放大后产生的真实屏幕碰撞；
   - 在 `renderer/` 中解锁 `node_graph`、`line_chart`、`terminal`、`code_diff`、`studio_window`、`progress_steps`、`pie_card`、`shimmer_text`、`callout`、`cursor` 等 10 类高复杂度动态与二次微交互组件及 `atmo=stage3d` 纵深地平线舞台，以 **8 幕快切节奏（平均每幕 `3.75s`、共 27 个动态图层、900 帧全程零静止死帧）** 完成 30.0 秒 `1080p@30fps` 标杆成片实测。
2. **阶段 B（`Code2Video-Compass` 隔离筛选与 2.5D 多时长双轨数据集构建）**：
   - 从 `Code2Video-Compass` 全量 `718` 道 T2V 任务筛出 `356` 道商业/排版/数据/UI MG 任务，严格按 `sample_id` 零重合隔离出 `80` 道外部单镜测试题（`c2vc_mg_single_test.jsonl`）与 `40` 道 8 幕 30 秒故事板测试题（`c2vc_mg_storyboard_test.jsonl`）；
   - 构建完成 `train.jsonl`（`3,200` 条，`t5-small` 总长 `P50=340`、`P95=464`、`Max=474 <= 512`、`0 <unk>`）、`val.jsonl`（`300` 条）、`test_id.jsonl`（`240` 条）、`test_ood.jsonl`（`120` 条）、`test_duration_edit.jsonl`（`160` 条）与 `negatives_diagnostic.jsonl`（`200` 条）；
   - **首组基线实测结论**：在 160 组多拍时长压缩测试中，简单线性时间缩放基线在 `6s -> 4s` 仅通过 **`33.75%`**，在 `6s -> 3s` 通过率为 **`0.00%`**，而联合重排空间布局与拍数的目标 `MF-DSL` 通过率为 **`100.0%`**。
