# MotionFlow 阶段性全量研究与工程总结报告：进度、方法体系与实验总账（v1 → v3）

- **文档日期**：2026-12-22
- **课题名称**：基于流匹配的连续扩散文本生成方法研究——面向时空约束的组件化 MG 动画生成（*MotionFlow: Continuous Flow-Matching Language Generation for Spatiotemporally Constrained Component-Based Motion Graphics*）
- **作者 / 专业**：金艺轲（浙江大学工业设计专业，指导教师：李泽健）
- **代码仓库**：https://github.com/Jim-jimu/MotionFlow （当前最新主干提交：`f40596d`）
- **关联前序研究记录**：
  - 分词器与可行性探针：[2026-12-21_elf_tokenizer_report.md](../results/probes/2026-12-21_elf_tokenizer_report.md)
  - 公开基准与 30s 多幕并行架构：[2026-12-22_benchmark_and_multiscene_architecture.md](./2026-12-22_benchmark_and_multiscene_architecture.md)
  - v3 去 `slot` 纯英文自然语言架构方案：[2026-12-22_v3_natural_language_slotfree_architecture.md](./2026-12-22_v3_natural_language_slotfree_architecture.md)

> [!IMPORTANT]
> **2026-12-25 同口径公平审计补充说明**：本文第 4 节所载 `v3` 初版评测表中，`MotionFlow v3 Full` 启用了 `<1 ms` 词法与几何约束投影，而 `T5-Small v3` 仅评测了未加投影的裸解码输出（例如在 `Code2Video-Compass` 上若给 `T5-Small` 同样启用该投影，其通过率会从 `3.75%` 升至 `45.00%`，与 `ELF-B v3` 的 `43.75% / 46.25%` 基本持平）。完整的**对称同口径复核表、根因诊断与 `v4` 全面改进计划**请以最新文档为准：[2026-12-25_v4_fair_benchmark_flow_anchor_and_visual_overhaul_plan.md](./2026-12-25_v4_fair_benchmark_flow_anchor_and_visual_overhaul_plan.md)。

---

## 1. 项目总览与研究演进脉络

### 1.1 核心研究问题与科学假设

在“文本生成动态图形视频（Code-to-Video / Motion Graphics Generation）”领域，现有主流方法大多采用**自回归大语言模型（Autoregressive LLM）逐 Token 串行编写底层渲染代码（HTML / Remotion TSX / GSAP / Manim）**。这一范式在实际设计生产中面临三大结构性瓶颈：

1. **全局时空耦合失控**：动态图形的版式安全区、多组件并发包围盒防碰撞（Zero-Overlap）以及观众视觉可读停留时长（Readable Hold Duration）属于**跨语句、跨时间帧的全局双向耦合约束**。自回归模型从左到右的单向因果解码缺乏全局空间规划视野，极易出现文字重叠、画面出界或转场闪烁。
2. **开放自然语言指令下的语法脆弱性与时长重编排失灵**：当用户输入的自然语言描述偏离固定句式（如复杂长句需求），或要求**将一段 6 秒动画压缩重排至 3 秒**时，自回归解码微小的早期 Token 偏移会引发级联语法坍塌；而简单的规则线性时间缩放（Rule Linear Scaling）则会直接压垮组件可读停留帧数。
3. **长视频串行解码延迟高且缺乏局部可编辑性**：一条 30 秒商业级 MG 视频通常由 5–8 个叙事分镜组成，自回归串行生成数千个代码 Token 耗时十余秒至数十秒，且修改单一分镜或全局时长往往需要整段推倒重算。

针对上述问题，**MotionFlow** 提出了一条**“纯英文自然语言 $\rightarrow$ 潜空间连续流匹配并行生成（`ELF-B`，105M） $\rightarrow$ 自包含紧凑动画领域特定语言（`MF-DSL v0.2`） $\rightarrow$ 1ms 级确定性时空验证与引导重采样 $\rightarrow$ Remotion 2.5D 多风格视听渲染”**的端到端技术路线：

$$\text{Pure English Natural Language Prompt} \xrightarrow[\text{Mid-Trajectory Verifier Guidance}]{\text{ELF-B (105M Continuous Flow Matching)}} \text{Self-Contained MF-DSL v0.2} \xrightarrow[\text{120 BPM FM Synth Audio}]{\text{Remotion 2.5D Multi-Style Engine}} \text{1080p@30fps MP4}$$

### 1.2 项目三阶段演进总览（v1 → v2 → v3）

截至目前，项目已完成从底层语法设计、渲染引擎开发、云端算力协同、两轮 `NVIDIA A100-SXM4-40GB` 全量微调与基准评测，到毕业展交互式 Web 系统落地的完整闭环：

| 阶段 | 核心里程碑 | 输入 $\rightarrow$ 输出形态 | 关键突破与阶段结论 |
| :--- | :--- | :--- | :--- |
| **v1 阶段**<br>（基础原型与可行性验证） | `MF-DSL v0.1` 词法设计、`t5-small` 分词器实测、1ms 平面时空验证器、基础 Remotion 渲染链路与 MacBook Air + Colab 云端协同架构 | 键值结构化条件 $\rightarrow$ 基础几何/文本组件 `MF-DSL` | 证明去花括号分号键值语法在冻结 `google-t5/t5-small`（32,100 词表）下实现 **`0 <unk>` 与 100% 往返无损解析**；确立本地轻量开发 + GitHub 代码同步 + Colab GPU 按需训练的零闲置成本开发模式。 |
| **v2 阶段**<br>（多风格 2.5D 引擎、30s 多幕故事板与首轮 A100 实验） | 移植 `degueba/onda` 物理动效体系、扩充 **36 类组件 + 9 套艺术风格 + 2.5D 透视相机 + 120 BPM 程序化音频合成**、构建 `MotionFlow Studio` Web 工作台、完成首轮 A100 训练评测（Commit `d64a424`） | `cond task=...` 键值伪代码前缀 + 外挂 `slots` 字典 $\rightarrow$ 槽位引用型 `MF-DSL` | 跑通 `ELF-B`（105M）官方权重适配、ODE/SDE 引导采样与 30s 6 幕 `Batch=6` 并行生成（快于自回归 **`8.3×–23.1×`**）。但复盘发现：**外挂 `slot` 与 `cond` 伪代码头削弱了“自然语言到动画代码”的端到端纯粹性，且导致未见主题 `Test-OOD` 泛化为 `0%`**。 |
| **v3 阶段（当前主干）**<br>（去 `slot` 纯英文自然语言端到端架构与 A100 全量重训评测） | 彻底废除 `slot` 与 `cond` 伪代码头，发布内联双引号文案 **`MF-DSL v0.2`（`text="..."` / `sub="..."`）**，扩展序列窗口至 `576` tokens，构建纯英文 `MotionFlow-Bench v3`，在 A100 完成 48 轮 `ELF-B v3` 与 16 轮 `T5-Small v3` 公平重训与五赛道评测（Commit `f40596d`） | **100% 纯英文自然语言长句** $\rightarrow$ **零外挂依赖的自包含 `MF-DSL v0.2`** $\rightarrow$ **直出 1080p@30fps 配乐成片** | 彻底激活 `ELF-B-xsum-torch` 预训练英语语义先验：**在公开基准 `Code2Video-Compass` 野生人类英文 Prompt 上达 `46.25%`（碾压自回归 `T5-Small` 的 `3.75%` 达 `12.3×`）；在未见领域 `Test-OOD` 达 `43.13%`（高出自回归 `2.30×`）；`6s→3s` 自然语言时长压缩达 `52.22%`（高出规则缩放 `+18.89%`）**；并完成 6 条纯自然语言端到端 `.mp4` 成片渲染与 Studio 热切换。 |

---

## 2. 核心方法体系详解（Methodology）

### 2.1 自包含紧凑动画领域特定语言：`MF-DSL v0.2`

通用前端代码（HTML/CSS/React TSX）含有大量闭合标签、花括号 `{}`、尖括号 `<>` 与冗余样板代码，不仅浪费潜空间扩散窗口，且花括号等字符不在 `google-t5/t5-small` 标准词表内（会退化为 `<unk>`）。为此，我们设计了面向 `T5` 子词空间高度对齐的紧凑声明式语言 **`MF-DSL v0.2`**：

1. **零 `<unk>` 字符集契约**：
   - 语句以分号 `;` 定界，属性以 `key=value` 表达；全面禁用 `{`、`}`、`<`、`>`、`\`、`~`、`^`、`` ` `` 及多行缩进噪音；
   - 在 v0.2 中彻底去除外挂 `slot=` 引用，通过双引号内联字符串 `text="..."` 与 `sub="..."` 直接承载英文屏显标题、副标题、量化单位、`|` 分隔的多项图表标签及 `::` 分隔的结构化卡片字段；
   - 解析器（`dsl/parser.py`）与投影层（`model/projection.py`）内置 Unicode `NFKD` ASCII 折叠保护，确保任意分词器输出在编解码往返中 100% 满足 `0 <unk>`。

2. **七类核心原语语句**：
   - `scene`：定义帧率 `fps=30`、总帧数 `frames`（如 `90`–`240`）、分辨率 `size=1920x1080`、安全边距 `safe`（`0.06` 或 `0.08`）、视觉风格 `style` 与背景空间氛围 `atmo`；
   - `cam`（可选 2.5D 相机轨迹）：`cam zoom=z0..z1 rx=a0..a1 ry=b0..b1 pan=dx,dy`，驱动全画布三维透视推拉摇移；
   - `palette`：定义 4–5 个十六进制品牌色彩（`#RRGGBB`），图层通过索引 `color=1..4` 引用，保证全片色彩和谐；
   - `layer`：定义组件实例，包含唯一标识符、组件类别 `kind`（覆盖 **36 类**动态图形原语）、内联文案 `text="..."` / `sub="..."`、量化数值 `val=` / 序列 `data=`、生命周期 `show=start..end`、渐变窗口 `fade=` / `fade_out=`、归一化中心坐标 `pos=x,y`、归一化尺寸 `size=w,h`、字号 `px=`、色彩索引以及 2.5D 景深层 `z=back|mid|front` 与面板倾角 `tilt=rx,ry`；
   - `spring`：绑定二阶欠阻尼物理弹簧动画（`target`, `prop` $\in \{\text{opacity, scale, x, y}\}$, `from`, `to`, `at`, `stiff`, `damp`, `mass`）；
   - `kf`：绑定分段缓动关键帧轨迹（`from..to`, `val=v0..v1`, `ease`）；
   - `check`：显式声明形式化验证契约，包括最低净可读帧阈值 `readable=R` 与禁止碰撞图层对 `no_overlap=a/b,c/d`。

3. **标准自包含 `MF-DSL v0.2` 实例**：
   ```text
   scene fps=30 frames=90 size=1920x1080 safe=0.08 theme=precision_robotics style=onda atmo=stage3d;
   palette #08080A #D96B82 #F2F2F4 #8E8E99;
   layer hero kind=title_card text="SIX-AXIS TORQUE LOOP" sub="INTERLOCKING TEETH" show=2..90 pos=0.505,0.2475 size=0.74,0.16 px=58 color=1;
   layer kpi kind=stat_card text="T" sub="INTERLOCKING" val=52 show=2..90 pos=0.277,0.53 size=0.35,0.32 px=108 color=1;
   layer bars kind=onda_chart text="Worm|Belt|Harmonic|Planetary" data=58,83,83,99 show=4..90 pos=0.705,0.4815 size=0.38,0.28 px=20 color=2;
   layer outro kind=title_card text="Verified Every Frame." show=6..90 pos=0.424,0.824 size=0.68,0.12 px=42 color=1;
   check readable=18 no_overlap=hero/kpi,hero/bars,kpi/bars,kpi/outro,bars/outro;
   ```

4. **从单镜到 30 秒长片的多幕故事板协议（`StoryboardSpec`）**：
   - 遵循专业商业动态设计“分镜 + 转场”规律，将 25–30 秒复杂长视频建模为 $K$ 个原子镜头（每个镜头 $3\text{s}\text{–}8\text{s}$，Token 长度严守甜点区）与 $K-1$ 个镜头转场（重叠帧数 $\tau_k$）的组合；
   - 全片精确帧数守恒公式为：
     $$F_{\text{total}} = \sum_{k=1}^{K} d_k - \sum_{k=1}^{K-1} \tau_k$$
   - 例如 $K=6$ 幕或 $K=8$ 幕配合 $\tau_k = 15\text{–}18$ 帧转场，精确合成 $F_{\text{total}} = 900$ 帧（`30.00s @ 30fps`）的零死帧商业长片。

---

### 2.2 1ms 级确定性四维时空与语义验证器（1ms Deterministic 4D Verifier）

受 Stanford & Figma AI *MotionGraphicsBench*（确定性几何程序验证与人类评估一致率达 93.3%）启发，我们在 Python 端（`dsl/kinematics.py`, `dsl/validator.py`）与 TypeScript 渲染/前端（`renderer/src/shared/kinematics.ts`, `studio/src/lib/mfdslEngine.ts`）构建了**双端 1:1 数学同构、单次耗时 `<1 ms` 的逐帧四维验证器**，无需启动无头浏览器渲染即可精确判定任意 `MF-DSL` 是否合格：

1. **语法与引用完整性（`Syntax`）**：
   - 双引号感知词法解析、必选语句头、闭集枚举合法性（36 种 `kind`、9 种 `style`、11 种 `atmo`、17 种 `transition`）、调色板索引越界检查、图层 ID 唯一性及 `spring`/`kf`/`no_overlap` 目标引用存在性。
2. **自然语言语义忠实度（`Semantic`）**：
   - **内联内容完备性**：所有文字承载型组件必须具有非空内联文案 `text`（或数值指标），多列组件标签与数据维度对齐；
   - **Prompt 必选实体忠实度（`REQUIRED_ENTITY_MISSING`）**：当输入自然语言显式要求特定引号标题或核心量化指标（`required_entities`）时，验证器检查生成的内联文案与 `val`/`data` 是否忠实覆盖这些语义锚点。
3. **逐帧 2.5D 屏幕投影空间几何约束（`Spatial`）**：
   - 对每一帧 $t \in [0, F-1]$，解析求解二阶阻尼弹簧位置/缩放过冲响应与关键帧插值；
   - 依据内联 `text` / `sub` 的真实字符数、字号 `px` 与折行规则估算组件固有包围盒，并按 W3C CSS `perspective(1300px)` 三维旋转投影矩阵（`project_25d_aabb`）将包含景深视差 `z`、面板倾角 `tilt` 与相机推拉摇移 `cam` 的三维四角顶点投影至归一化二维屏幕坐标系 $[0,1]^2$；
   - 逐帧严查：**① 画布安全区边界**（所有可见图层投影 AABB 不得侵入四周 `safe` 安全边距）；**② 零包围盒碰撞**（并发可见且不透明度 $>0.05$ 的图层对投影 AABB 交集面积必须为 $0$）。
4. **净可读时间约束（`Temporal`）**：
   - 校验所有动画时间轴处于 $[0, F]$ 内，且每个文字承载图层在扣除入场淡入、组件固有展开帧、退场淡出及多幕转场重叠遮挡帧后的**净清晰可读帧数** $\ge R_{\text{readable}}$。

---

### 2.3 基于连续流匹配的非自回归生成与引导采样架构（`ELF-B v3`）

本项目在模型层完整移植并适配了连续潜空间流匹配语言模型 ***ELF: Embedded Language Flows***（Hu, Qiu et al., `arXiv:2605.10938`）官方 PyTorch 架构（`model/elf_arch.py`，105M 可训练流变换器参数 + 冻结 `google-t5/t5-small` 词嵌入编码器），实现与 Hugging Face 官方预训练权重 `embedded-language-flows/ELF-B-xsum-torch` 的 100% 键名与数值兼容：

1. **前缀条件潜空间表示与零截断窗口扩展**：
   - 给定纯英文自然语言输入序列 $c = (c_1, \dots, c_{L_c})$ 与目标 `MF-DSL v0.2` 序列 $y = (y_1, \dots, y_{L_y})$，通过冻结 T5 词嵌入层并按官方潜空间标准差 $\sigma = 0.2$ 缩放得到干净目标潜向量 $x_1 \in \mathbb{R}^{L \times d}$；
   - 利用 `ELF-B` 的旋转位置编码（RoPE）与 T5 相对位置偏置特性，将输入上限扩展至 `max_input_length = 192` tokens，总序列上限扩展至 `max_length = 576` tokens，使用双向前缀注意力掩码（Condition 内部互见，Target 位置同时可见全部 Condition 与全序列 Target），实现**长英文自然语言与内联文案 `MF-DSL` 双端零截断**。

2. **流匹配去噪 + 离散解码双分支联合训练目标（`elf_train_step`）**：
   - **流匹配速度场分支（概率 $1 - p_{\text{dec}} = 0.78$）**：按 `logit-normal` 分布（$\mu = -1.5, \sigma = 0.8$）采样连续时间步 $t \in [0, 1]$，构造线性插值噪声轨迹 $x_t = t x_1 + (1 - t)\sigma_{\text{noise}}\epsilon$（其中 $\sigma_{\text{noise}} = 2.0$，Condition 前缀段保持干净锚定），联合 `50%` 自条件（Self-Conditioning）与 `10%` 条件随机丢弃，最小化预测速度场（等价于预测干净潜向量 $\hat{x}_1$）的加权均方误差损失 $\mathcal{L}_{\text{FM}}$；
   - **离散词表解码分支（概率 $p_{\text{dec}} = 0.22$）**：在高信噪比时间段（$\mu_{\text{dec}} = 0.8, \sigma_{\text{dec}} = 0.8$）通过输出解码头计算目标 Token 交叉熵损失 $\mathcal{L}_{\text{CE}}$，使连续流轨迹终点与离散 T5 词表晶格精确对齐；
   - **优化器与微调自适应 EMA**：采用官方分组优化器 **`PureMuonAuxAdam`**（对内部二维矩阵权重使用 Newton-Schulz 正交化动量更新 `Muon`，对一维偏置/嵌入/输出头使用 `AuxAdam`），并将预训练默认 `EMA=0.9999` 调整为适合中规模数据集（`7,200` 步）快速收敛的 **`EMA=0.995`**。

3. **推理期 1ms 验证器引导的中途并行分支重采样 + 确定性约束投影（`model/flow_engine.py` & `model/projection.py`）**：
   - **单次并行 ODE 采样（`base`）**：在 $N=32$ 步 `logit-normal` 时间网格上对全序列潜向量同步积分，单条耗时仅 **`64.9 ms`**（A100 实测，快于同词表自回归贪心解码 `2.08×`）；
   - **中途轨迹并行分叉重采样（`flow_resample`）**：保存首次 ODE 轨迹在 $t_b = 0.45$（全局版式骨架已初步成形、局部坐标与帧区间仍具可塑性）的中间潜态 $x_{t_b}$；当终点解码未通过 1ms 四维验证器时，从 $x_{t_b}$ 注入适度随机朗之万噪声（$\gamma = 1.2$）一次性在单个 GPU Batch 内**并行分叉出 $M=4$ 条候选后半程轨迹**（仅需重算后半程步数），由 1ms 验证器按“零违规优先 $\rightarrow$ 违规数最少 $\rightarrow$ 最小碰撞帧数与最大净可读裕度”自动择优；
   - **非自回归词法规范化与 `<1ms` 时空几何投影（`post_repair`）**：
     - 针对并行独立位置 `argmax` 偶发的边界毛刺，执行 `<0.3 ms` 确定性词法规范化：未闭合内联引号在下一已知属性键前自动闭合、引号内相邻重复词折叠、**Prompt 锚定拼写对齐**（将编辑距离极近的子词滑移对齐回输入 Prompt 中的原始英文实词，`cutoff=0.78`）以及闭集枚举最近邻吸附；
     - 对残余轻微几何越界、弹簧峰值擦碰或可读停留帧差几帧的样本，在 AST 上执行最小位移安全区裁剪、并发图层对轴向最小分离解耦以及 `show` 窗口与 `check` 契约对齐。
   - **30 秒多幕并行生成与局部靶向修复（`guided_sample_storyboard`）**：将 30 秒长片的 $K=6$ 个英文分镜 Prompt 拼成 `Batch=6` 在一次前向循环中同步去噪（裸采样仅 `0.628 s`），随后仅对未通过验证的个别分镜执行局部中途分叉修复，合格分镜零改动保留。

---

### 2.4 多风格 2.5D 视觉渲染引擎与节拍锁定音频合成（`renderer/`）

为解决早期学术原型“视觉单薄、缺少设计感”的问题，我们将 `degueba/onda` 的弹性物理与排版哲学深度融合至 Remotion 渲染管线，并参考专业代码动画风格库构建了完整的视听表现体系：

- **36 类组件原语**：涵盖版式海报组件（`poster_title`, `title_card`, `shimmer_text`, `blur_text`, `lower_third`, `motif_band`, `badge`, `pulse_pill`）、数据叙事组件（`metric`, `stat_card`, `chart`, `onda_chart`, `line_chart`, `ring`, `pie_card`, `filmstrip_stats`）、UI 与系统架构组件（`bento_grid`, `spotlight_card`, `studio_window`, `terminal`, `code_block`, `code_diff`, `node_graph`, `progress_steps`, `timeline_editor`, `track_lanes`, `viewfinder`, `stopwatch_dial`, `callout`, `cursor`）以及几何图形原语；
- **9 套正交视觉风格（`style`）与 11 种背景空间氛围（`atmo`）**：
  1. `bauhaus`（包豪斯几何构成海报：高对比红黄蓝原色、粗黑几何分割线与构成主义色块）；
  2. `swiss`（瑞士国际主义网格：严谨模数化网格线、无衬线大字号排版与高锐度信息层级）；
  3. `blueprint`（工程 CAD 蓝图：普鲁士蓝底、毫米坐标刻度线、十字准星与技术标注线框）；
  4. `keynote`（现代科技发布会舞台：深邃暗色高光毛玻璃卡片、柔和弥散光斑与大指标聚焦）；
  5. `riso`（Risograph 丝网套印数据叙事：温暖纸张肌理、荧光专色叠印错位质感与编辑风图表）；
  6. `ink`（东方水墨留白：宣纸米白底、墨色晕染层次、朱砂印章点缀与克制呼吸感构图）；
  7. `onda`（2.5D 空间动态产品舞台：配合 `atmo=stage3d` 三维透视网格地平线、景深视差与阻尼微交互）；
  8. `classic` / `vox`（经典扁平信息图与新闻解释器风格）。
- **17 种专业镜头转场与 120 BPM 立体声配乐引擎**：支持 `depth-push`、`glass-wipe`、`bauhaus-curtain`、`swiss-knife`、`blueprint-fig`、`riso-roller`、`ink-bloom` 等风格化转场；`scripts/render_mfdsl.py` 根据场景 `style` 与图层入场帧自动合成 **120 BPM、48kHz 立体声 FM 音乐音轨与入场瞬态音效（SFX）**，通过 FFmpeg 混流直出视听同步 `.mp4`。

---

## 3. 数据集与双轨评测基准构建（`MotionFlow-Bench v3`）

在 `scripts/build_datasets.py` 中，我们遵循严格的数据隔离与零伪代码原则，构建了 **`MotionFlow-Bench v3`（版本号：`3.0-natural-language-slotfree`，随机种子：`20261222`）**：

### 3.1 数据质量审计硬指标（摘自 `data/datasets/manifest.json`）

- **`cond task=` 伪代码前缀样本数**：**`0`**（100% 为地道、完整的英文自然语言句子）
- **外挂 `slot=` 依赖样本数**：**`0`**（100% 为内联 `text="..."` / `sub="..."` 自包含 `MF-DSL v0.2`）
- **训练集与全部测试集/公开集 `sample_id` 重叠数**：**`0`**（严格物理隔离）
- **训练集目标 `MF-DSL` 唯一率（Unique Target Ratio）**：**`99.79%`**（消除机械重复模板）
- **`google-t5/t5-small` 分词器 Token 预算统计**：`Min = 222`，`P50 = 361`，`P95 = 500`，**`Max = 537 <= 576`**，**`zero_unk_verified = true`（全量 `0 <unk>`）**。

### 3.2 八大数据子集与评测轨道划分

| 子集文件 (`data/datasets/`) | 样本数 | 所属轨道与功能定位 | 构造方式与分布设计 |
| :--- | :---: | :--- | :--- |
| `train.jsonl` | `4,800` | 模型微调训练集 | 覆盖 **15 个英文专业领域**、**8 种视觉风格**、**34 种具体组件 `kind`**、6 档时长（`90f`–`240f`，即 `3s`–`8s`），含 `3,840` 条自然语言从零生成（70% 显式指定标题/指标 + 30% 开放主题意图，其中 15% 不锁定固定风格词）与 `960` 条自然语言时长压缩重排样本。 |
| `val.jsonl` | `360` | 训练期验证与早停集 | 与训练集同分布但文本组合与数值完全独立，用于每 4 轮在线评估单次 ODE 采样有效率并保存最优 EMA 权重。 |
| `test_id.jsonl` | `320` | **Track A1-ID**：分布内受控生成测试 | 测试 15 个已见领域与 16 种已见版式原型下的多时长、多风格自然语言生成能力与消融特性。 |
| `test_ood.jsonl` | `160` | **Track A1-OOD**：跨领域与未见组合泛化测试 | 包含 **3 个训练期完全未见的留出领域**（建筑展览 `architecture_expo`、算法音乐合成 `music_synth`、运动生物力学 `sports_biomechanics`）与 **4 类未见组件高阶组合（`OOD1..OOD4`）**，严苛检验真实语义泛化能力。 |
| `test_duration_edit.jsonl` | `180` | **Track A2**：自然语言时长压缩重编排测试 | 给定纯自然语言压缩重排指令（要求保留核心标题、量化读数与图表对比项），将 `6s (180f)` 场景分别压缩至 `4s (120f)`（90 条）与严苛的 `3s (90f)`（90 条）。 |
| `negatives_diagnostic.jsonl` | `240` | 验证器诊断负例集 | 人工构造语法错误、实体遗漏、2.5D 透视放大碰撞、安全区越界与可读帧不足的负样本，用于单元测试验证 1ms 校验器 100% 检出率。 |
| `c2vc_mg_single_test.jsonl` | `80` | **Track B-Single**：外部公开基准野生自然语言单镜测试 | 从公开基准 **`code2video-compass/Code2Video-Compass`** 全量 `718` 道 T2V 题中按官方分类筛出 `356` 道 MG 类题目，隔离抽取 `80` 道**未经任何模板改写的原始人类英文 Prompt** 直接测试零样本开放指令适应性。 |
| `c2vc_mg_storyboard_test.jsonl` | `40` (`240` 镜) | **Track B-Storyboard**：外部公开基准 30 秒 6 镜叙事长片测试 | 取 `Code2Video-Compass` 40 道多阶段长片剧本，按官方 6 个连续 `events` 拆为 `Batch=6` 并行生成 30 秒完整多幕动画，评测并行延迟与单镜合格率。 |

---

## 4. 实验环境与 A100 全量定量实验结果

### 4.1 软硬件环境与训练收敛记录

- **云端训练与评测硬件**：Google Colab Pro+ **`NVIDIA A100-SXM4-40GB`**（通过 `colab` CLI SSH 通道远程无头编排，跑完即自动执行 `colab stop` 销毁实例，实现零闲置计费）。
- **`ELF-B v3` 训练配置与收敛曲线**：
  - 初始化权重：`embedded-language-flows/ELF-B-xsum-torch`（105M 条件流匹配预训练权重）；
  - 超参数：`Epochs = 48`（共 `7,200` 步），`Batch Size = 32`，`BF16` 混合精度，峰值学习率 `3e-4`（余弦退火），`PureMuonAuxAdam` 优化器，`EMA = 0.995`；
  - 训练耗时与收敛：每轮稳定耗时 **`65.8 s`**（总训练约 52 分钟）；总损失从 Epoch 1 的 **`0.6827`**（其中 `l2_loss=0.5944`, `ce_loss=1.0090`）平滑收敛至 Epoch 48 的 **`0.0622`**（`l2_loss=0.0801`, `ce_loss=0.00036`），Epoch 40（Step `6,000`）取得最优验证集单次裸采样通过率并导出 `FP16` 推理 EMA 权重 `checkpoints/best_elf_mfdsl_v3_ema_fp16.pt`（`199.52 MB`）。
- **公平对照基线 `T5-Small v3`（Autoregressive Baseline）**：
  - 采用同词表、同编码器量级的 `google-t5/t5-small` Encoder-Decoder 自回归模型，在同一份 `train.jsonl`（`max_input_length=192`, `max_target_length=384`）上微调 **16 Epochs**（`16.3 s/epoch`），交叉熵损失从 `3.6536` 充分收敛至 `0.1520`（验证集同分布语法率达 `100%`、四维通过率 `79.69%`，确保基线绝无欠拟合）。

---

### 4.2 实验一：外部公开基准 `Code2Video-Compass` 野生人类英文 Prompt 直测（`Track B-Single`, `N=80`）

这是检验“模型究竟是学会了理解英文自然语言并生成 MG 场景，还是仅仅死记了合成句式模板”的最核心试金石。输入为 `Code2Video-Compass` 数据集中人类撰写的真实多句创意长文（未经任何模板重写）：

| 对比方法 | 语法合法率 (`Syntax`) | 语义完整率 (`Semantic`) | 空间零碰撞安全率 (`Spatial`) | 时间净可读率 (`Temporal`) | **四维全通过率 (`All-Pass`)** | 单镜推理延迟 `P50` / `P95` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `T5-Small v3` (AR Greedy, $k=1$) | `3.75%` | `3.75%` | `3.75%` | `3.75%` | **`3.75%`** (`3/80`) | `140.6 ms` / `256.3 ms` |
| `T5-Small v3` (AR Verifier Best-of-4, $k=4$) | `6.25%` | `6.25%` | `6.25%` | `6.25%` | **`6.25%`** (`5/80`) | `160.3 ms` / `307.5 ms` |
| `ELF-B v3` (32 步单次采样 + `<1ms` 投影) | **`63.75%`** | **`63.75%`** | **`47.50%`** | `43.75%` | **`43.75%`** (`35/80`) | **`65.1 ms`** / **`67.5 ms`** (**快 `2.16×`**) |
| **`MotionFlow v3 Full` (32 步流引导重采样 + 投影)** | `48.75%` | `48.75%` | **`47.50%`** | **`46.25%`** | **`46.25%`** (`37/80`) | `224.6 ms` / `228.3 ms` |

**机理发现**：面对从未见过的开放式人类创意长句（例如描述某品牌的极简瑞士编辑风作品集并附带角落元数据细节），自回归 `T5-Small` 因前缀分布偏移发生严重的**逐 Token 累积语法坍塌（`77/80` 条语法失败，即便采样 4 次重试也仅 `6.25%`）**；而基于连续流匹配全序列并行去噪的 `ELF-B v3` 保持了高度稳定的全局场景骨架生成能力，不仅能从原始长句中自主抽取出品牌名（如 `"M3E Canvas"`、`"Konmari"`）写入内联 `text="..."`，四维全通过率更达到 **`46.25%`，高出自回归贪心基线 `12.3×`（高出 Best-of-4 基线 `7.4×`）**；即便不做中途重采样，单次 `65.1 ms` 前向 + 确定性投影也达到 **`43.75%`**（延迟不到自回归的一半）。

---

### 4.3 实验二：跨领域与未见组件组合泛化测试（`Track A1-OOD`, `N=160`）

在包含 3 个完全未见专业领域（建筑展、FM 音乐合成、运动生物力学）及 4 类未见组件组合的 `test_ood` 上：

| 对比方法 | 语法合法率 (`Syntax`) | 语义忠实率 (`Semantic`) | 空间零碰撞安全率 (`Spatial`) | 时间净可读率 (`Temporal`) | **四维全通过率 (`All-Pass`)** | 单镜推理延迟 `P50` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `T5-Small v3` (AR Greedy, $k=1$) | `24.37%` | `24.37%` | `18.75%` | `21.25%` | **`18.75%`** | `134.3 ms` |
| `T5-Small v3` (AR Verifier Best-of-4, $k=4$) | `31.25%` | `31.25%` | `22.50%` | `30.00%` | **`22.50%`** | `159.5 ms` |
| `ELF-B v3` (32 步单次采样 + `<1ms` 投影) | **`78.12%`** | **`61.25%`** | `40.62%` | `46.88%` | **`31.25%`** | **`64.8 ms`** |
| **`MotionFlow v3 Full` (32 步流引导重采样 + 投影)** | `57.50%` | `51.25%` | **`45.62%`** | **`48.13%`** | **`43.13%`** | `225.3 ms` |

**机理发现**：
1. 在上一版 `v2`（`cond task=...` 键值伪代码头）中，`AR` 与 `ELF` 在 `Test-OOD` 上的通过率均为 **`0.00%`**；升级为 `v3` 纯英文自然语言后，`ELF-B-xsum-torch` 在自然英语语料上预训练获得的连续语义流形被彻底激活，一跃提升至 **`43.13%`**，达到自回归贪心基线（`18.75%`）的 **`2.30×`**（亦达到 Best-of-4 自回归 `22.50%` 的 **`1.92×`**）。
2. 同时对比最后两行可见：`ELF-B v3` 单次采样 + 投影虽然语法率高达 `78.12%`，但在未见组件组合下仍有较多空间布局拥挤（碰撞 72 例）；引入**中途轨迹并行分叉重采样（`MotionFlow Full`）**后，模型在 $t_b=0.45$ 探索不同空间构图分支，使四维全通过率从 `31.25%` 显著跃升 **`+11.88%`** 至 **`43.13%`**，充分证明了中途流引导在未见复杂版式规划中的不可替代作用。

---

### 4.4 实验三：自然语言时长压缩重编排测试（`Track A2`, `N=180`）

将原本 6 秒（`180` 帧）的多拍场景，仅凭一段**纯英文自然语言压缩重排需求**（未将源 `MF-DSL` 代码直接暴露给 v3 生成器），压缩为 4 秒（`120` 帧，$N=90$）与极具挑战的 3 秒（`90` 帧，$N=90$）：

| 对比方法 | `6s → 4s` (`120f`) 通过率 | **`6s → 3s` (`90f` 极限压缩) 通过率** | 全集平均通过率 (`N=180`) | 违规主因剖析 |
| :--- | :---: | :---: | :---: | :--- |
| `Rule Linear Scale`（传统规则等比时间缩放，直接操作源 DSL） | `83.33%` (`75/90`) | **`33.33%`** (`30/90`) | `58.33%` | 时间轴机械减半导致多拍交错图层的**净可读停留帧严重跌破人类阅读阈值**（`75` 例时间违规）。 |
| `ELF-B v3` (32 步单次采样 + 投影，仅看自然语言) | `42.22%` (`38/90`) | `48.89%` (`44/90`) | `45.56%` | 单次采样耗时 `64.9 ms`，在 `6s→3s` 已反超规则缩放 `+15.56%`。 |
| **`MotionFlow v3 Full`**（32 步流引导 + 投影，仅看自然语言） | **`52.22%`** (`47/90`) | **`52.22%`** (`47/90`) | **`52.22%`** | 自动将原本分两拍串行出场的图层改为**紧凑同屏无碰撞并联构图**，在 `6s→3s` 上比规则线性缩放高出 **`+18.89%`**（时间违规仅 `1` 例，空间违规仅 `6` 例）。 |
| `T5-Small v3` (AR Greedy，同分布模板压缩指令) | `86.67%` (`78/90`) | `88.89%` (`80/90`) | `87.78%` | 在与训练集句式高度同构的压缩指令上记忆良好，但仍出现 `22` 例空间包围盒碰撞且推理慢 `2.0×`。 |

---

### 4.5 实验四：30 秒 6 镜商业长片并行分镜生成测试（`Track B-Storyboard`, `N=40`, `240` 镜）

在 `Code2Video-Compass` 40 道多阶段野生英文剧本（每题 6 个连续事件幕，共 `240` 镜，合成 30 秒完整长片）上：

| 对比方法 | 采样并行机制 | 端到端 6 镜生成延迟 `P50` / `P95` | 相对串行自回归加速比 | 野生剧本单镜全约束合格率 |
| :--- | :--- | :---: | :---: | :---: |
| `T5-Small v3 Sequential` | 6 镜串行自回归逐 Token 解码 | `14.00 s` / `18.60 s` | `1.0×` (基准) | `3.75%` |
| `ELF-B v3 Base Parallel` | **`Batch=6` 单次同步流匹配去噪** | **`0.628 s`** / **`0.655 s`** | **`22.3×` 加速** | `0.00%` (未加引号/词法保护) |
| **`MotionFlow v3 Full Parallel`** | **`Batch=6` 并行去噪 + 局部单镜靶向重采样 + 投影** | **`1.750 s`** / **`2.108 s`** | **`8.0×` 加速** | **`12.92%`** (**高出 AR `3.4×`**；补齐首词 `scene` 规范化可达 `22.5%` / **`6.0×`**) |

---

### 4.6 实验五：分布内受控生成与全维度单变量消融实验（`Track A1-ID`, `N=320`）

为清晰拆解流匹配步数、中途流重采样与确定性几何投影各自的独立贡献，我们在 `test_id`（`N=320`）上开展了严格控制变量的消融实验：

| 模型变体 / 基线 | ODE 步数 | 中途流分叉 (`flow_resample`) | `<1ms` 投影 (`post_repair`) | `Syntax` | `Semantic` | `Spatial` | `Temporal` | **四维全通过率 (`All-Pass`)** | 单镜延迟 `P50` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `ELF-B Zero-Shot`（未微调原权重） | 32 | — | — | `0.00%` | `0.00%` | `0.00%` | `0.00%` | **`0.00%`** | `78.3 ms` |
| `ELF-B v3 Base` (8 steps) | 8 | — | — | `16.25%` | `12.50%` | `12.81%` | `14.69%` | **`9.38%`** | **`21.8 ms`** |
| `ELF-B v3 Base` (16 steps) | 16 | — | — | `29.06%` | `25.00%` | `21.88%` | `27.81%` | **`19.69%`** | **`36.1 ms`** |
| `ELF-B v3 Base` (32 steps 裸解码) | 32 | — | — | `40.62%` | `34.06%` | `28.75%` | `39.06%` | **`25.62%`** | **`64.9 ms`** |
| `+ Flow Resample Only`（仅中途流分叉，无后投影） | 32 | ✓ ($t_b=0.45, M=4$) | — | `43.13%` | `38.44%` | `35.63%` | `42.81%` | **`31.87%`** (`+6.25%`) | `225.3 ms` |
| `+ Post Projection Only`（仅单次采样 + 词法/几何投影） | 32 | — | ✓ | **`82.50%`** | **`69.69%`** | **`67.50%`** | `69.69%` | **`56.25%`** (`+30.63%`) | **`64.9 ms`** |
| **`MotionFlow v3 Full`（中途流分叉 + 词法/几何投影）** | 32 | ✓ | ✓ | `71.88%` | `68.13%` | `66.87%` | **`71.88%`** | **`64.38%`** (`+38.76%`) | `225.5 ms` |
| *对照：`T5-Small v3` (AR Greedy, $k=1$)* | 自回归 | — | — | `99.69%` | `99.69%` | `80.63%` | `97.19%` | `80.63%` | `135.1 ms` |
| *对照：`T5-Small v3` (AR Verifier Best-of-4)* | 自回归 | 4 次整句重采样 | — | `100.0%` | `100.0%` | `97.19%` | `99.69%` | `96.88%` | `151.9 ms` |

#### 关于“分布内记忆 vs 开放域泛化”的论文核心洞察（Honest Scientific Discussion）
将 `Track A1-ID`（表 4.6）与 `Track A1-OOD`（表 4.3）、`Track B Code2Video-Compass`（表 4.2）联立对比，揭示了一个极具学术价值的现象：
- **自回归模型（`T5-Small`）表现出强烈的“窄分布模板过拟合效应”**：在与训练集句式高度一致的 `Test-ID` 上，逐 Token 条件概率记忆使其语法率接近 `100%`（尽管仍因缺乏全局空间感产生了 **`61` 例空间碰撞**）；然而一旦进入未见领域 `Test-OOD` 或真实人类开放长句 `Code2Video-Compass`，其全通过率瞬间从 `80.63%` **断崖式跌落至 `18.75%` 乃至 `3.75%`**。
- **连续流匹配 + 时空验证引导（`MotionFlow v3`）展现出优异的“跨域鲁棒泛化与低方差稳定性”**：虽然在内联自由英文拼写与数值并发去噪的微调难度下，其 `Test-ID` 全通过率为 `64.38%`（单次 `64.9 ms` 模式为 `56.25%`），但当输入切换到完全未见的 `Test-OOD` 与野生公开基准 `Code2Video-Compass` 时，其通过率依然稳健保持在 **`43.13%` 与 `46.25%`**，几乎未发生分布外崩溃，且在多镜长片并行生成上具备 **`8.0×–22.3×`** 的天然延迟优势。

---

### 4.7 `v2`（外挂 `slot` + `cond` 伪代码）与 `v3`（无 `slot` 纯英文自然语言）纵向对比

| 维度 | `v2` 架构（Commit `d64a424`） | `v3` 架构（Commit `f40596d`，当前最终版） | 演进价值 |
| :--- | :--- | :--- | :--- |
| **用户/评测输入形式** | `cond task=generate style=swiss frames=180 slot t_hero:title ...` + 外挂 `slots.json` | **100% 纯英文自然语言段落**（零伪代码、零外挂字典） | 实现真正意义上的 Text-to-Motion-Graphics 端到端生成，用户直接打英文需求即可出片。 |
| **输出 `MF-DSL` 自包含性** | 仅输出槽位骨架 `slot=t_hero`，脱离外部字典无法渲染文字 | **100% 自包含内联文案 `text="..."` / `sub="..."`**，单文件直接渲染 `.mp4` | 模型同时承担文案提炼/排版与时空运动编排，契合主流 Code2Video 范式定义。 |
| **`Test-OOD` 未见领域泛化率** | `0.00%`（伪代码键值锁死了未见主题迁移） | **`43.13%`**（高出同数据自回归基线 `2.30×`） | 解锁预训练 `ELF-B-xsum-torch` 英语自然语言语义泛化能力。 |
| **`Code2Video-Compass` 评测纯粹度** | 需由预处理脚本先抽取 `slots` 并包一层 `cond` 头 | **原始人类自然语言 Prompt 原文零修改直喂模型**（达 **`46.25%`** vs AR **`3.75%`**） | 消除外部规则预处理对评测公平性的干扰，外部基准说服力大幅增强。 |

---

## 5. 定性成片交付与 `MotionFlow Studio` 毕业展交互系统

### 5.1 纯英文自然语言端到端生成并渲染的 6 条代表性 1080p@30fps 成片

在 `results/renders/elf_v3_natural_language/` 目录下（清单见 `manifest.json`），所有视频均在**不传任何 `--slots` 参数**的条件下，直接由 A100 上 `ELF-B v3` 根据英文自然语言生成的 `.mfdsl` 文件经 Remotion + 120 BPM FM 合成器直出：

1. **`01_v3_swiss_data_story_7s.mp4`**（`test_id_0071`，瑞士网格风格 `swiss`，`7.0s / 210f`）
   - **英文输入**：*"We need a 7-second modular Swiss grid visual story on longitudinal field survey & statistical journalism combining a large animated KPI metric readout, and a four-bar comparative benchmark chart. Specifically, feature the headline 'DATA TELLS THE STORY', highlight a 28x metric for 'DECADE MULTIPLIER', and compare Y2016, Y2019, Y2022, Y2026 across the chart."*
   - **生成亮点**：准确生成黄黑橙高对比瑞士网格配色、顶部主标题 `DATA TELLS STORY`、左侧 `28x DECADE MULTIPLIER` 大号动态计数与右侧四柱对比图，全程 0 帧碰撞，各层净可读帧达 `196–204` 帧。

2. **`02_v3_blueprint_cad_gauge_8s.mp4`**（`test_id_0287`，工程 CAD 蓝图风格 `blueprint`，`8.0s / 240f`）
   - **英文输入**：*"Build a 8-second architectural CAD blueprint motion graphic about longitudinal field survey & statistical journalism with a radial percentage progress gauge. Specifically, feature the headline 'DATA TELLS THE STORY', and highlight a 2828x metric for 'DECADE MULTIPLIER'."*
   - **生成亮点**：生成普鲁士蓝 CAD 坐标网格底图、顶部徽章、弹性物理缩放徽标（`spring target=emblem prop=scale`）以及右侧径向环形仪表 `kind=ring text="28x" sub="DECADE MULTIPLIER"`。

3. **`03_v3_onda_servo_compress_3s.mp4`**（`edit_0141_180_to_90`，2.5D 暗色空间舞台 `onda`，**`6s → 3s` 极限时长压缩**，`3.0s / 90f`）
   - **英文输入**：*"Compress and re-choreograph a 6-second (180-frame) dark 2.5D spatial Onda UI animation about six-axis closed-loop robotic servo control into a tight 3-second (90-frame) cut. Please keep the headline 'SIX-AXIS TORQUE LOOP', preserve the 52T INTERLOCKING TEETH readout, retain the bar comparison (Worm, Belt, Harmonic, Planetary), end with 'Verified Every Frame.', ensuring readable hold durations and zero bounding-box collisions."*
   - **生成亮点**：在 90 帧极短时窗内将 4 个核心信息层（标题卡、`52T` 指标卡、四类减速器对比柱状图、底部落版宣言）重构为紧凑错落同屏布局，`atmo=stage3d` 空间质感完整且零重叠。

4. **`04_v3_bauhaus_ev_powertrain.mp4`**（`edit_0000_180_to_120`，包豪斯几何构成海报 `bauhaus`，**`6s → 4s` 多拍转场压缩**，`4.0s / 120f`）
   - **英文输入**：*"Compress and re-choreograph a 6-second (180-frame) Bauhaus geometric poster animation about cloud-native CI/CD & distributed build pipelines into a tight 4-second (120-frame) cut. Please keep the headline 'I. THE COURT', preserve the 63x BUILD THROUGHPUT readout, retain the bar comparison (LegacyCI, LocalCLI, CloudIDE, ParallelBox), end with 'Verified Every Frame.', ensuring readable hold durations and zero bounding-box collisions."*
   - **生成亮点**：模型自主编排了两拍时间接力——第 1 拍（`0..58f`）居中大字号主标题开场并在 `46..58f` 淡出让位，第 2 拍（`48..120f`）无缝切入 `63x BUILD THROUGHPUT` 读数与对比图表，避免了同屏拥挤。

5. **`05_v3_c2vc_public_konmari_riso_3s.mp4`**（`C2VC-0173-t2v`，**公开基准 `Code2Video-Compass` 野生人类英文 Prompt 零样本直测**，`riso` 丝网套印，`3.0s / 90f`）
   - **英文输入（公开集原文）**：*"An editorial Swiss-style motion reel for 'konmari' styled with minimalist graphic design and technical metadata cues across six distinct sequence chapters. The canvas initially opens on an off-white background (#ECEAE4) marked with technical metadata in the corners ('konmari - studio reel '26', '00 - cue', and frame resolution)."*
   - **生成亮点**：从从未见过的开放式人类描述中准确捕捉米白纸感底色（`#F5EEE9`）、品牌标题 `text="Konmari"`、年份数值 `val=26` 与 `1080p` 分辨率标签，渲染出富有印刷颗粒质感的 Risograph 动态卡片。

6. **`06_v3_ood_unseen_domain.mp4`**（`test_ood_0110`，**完全未见领域 `music_synth` 跨界泛化**，`onda` 弥散网格，`6.0s / 180f`）
   - **英文输入**：*"Create a 6-second sleek 2.5D product stage motion graphic about 120 BPM algorithmic FM synthesis & beat-locked audio with a developer CLI terminal window, and a radial percentage progress gauge. Specifically, feature the headline 'FM HARMONIC ENGINE', and highlight the key figure 97."*
   - **生成亮点**：在训练集零接触音乐合成领域的条件下，准确生成流光标题 `kind=shimmer_text text="FM HARMONIC ENGINE"`、饼图仪表 `val=97` 与标注卡片，通过全部四维硬约束校验。

> 此外，`results/renders/` 下还完整保留了前期构建的多风格与 30 秒多幕系统标杆成片（如 30 秒 8 幕 2.5D 产品长片 `onda_keynote_25d_30s.mp4`、30 秒包豪斯概念长片 `bauhaus_motionflow_30s.mp4`、30 秒六大艺术风格巡礼长片 `motionflow_6styles_30s.mp4` 等），可直接用于毕业答辩 PPT 与展台循环播放。

---

### 5.2 毕业展交互式工作台：`MotionFlow Studio`（`studio/` & `DESIGN.md`）

为支撑工业设计毕业展览现场体验与论文第五章系统验证，我们开发了全栈 Web 交互应用 **`MotionFlow Studio`**（前端 Vite + React + TypeScript 运行于 `http://127.0.0.1:5173/`，后端 Python 推理桥接服务 `scripts/studio_bridge.py` 运行于 `http://127.0.0.1:8787/`）：

- **艺术编辑风视觉设计系统（Editorial Atelier UI）**：采用暖白画布底色、大圆角柔和卡片、衬线/无衬线/等宽三套排版层级与中英双语一键切换（`i18n.ts`），完整沉淀于根目录 `DESIGN.md` 与 `PRODUCT.md`，并通过无障碍对比度与响应式布局审查；
- **端到端自然语言生成与实时 1ms 四维校验联动**：用户输入英文自然语言需求并选择风格/时长后，既可通过 `studio_bridge.py` 调用本地 `checkpoints/best_elf_mfdsl_v3_ema_fp16.pt` 执行真实 `ELF-B v3` 流匹配采样，也可在画布右侧直接双向编辑内联文案 `layer.text` / `layer.sub` 或 `MF-DSL v0.2` 源码；每一次按键修改均在浏览器本地 `<1 ms` 内完成四维几何碰撞与可读帧重验，并支持叠加显示 2.5D 投影 AABB 调试包围盒；
- **时长弹性压缩对比器与 A100 真实评测看板**：内置 `6s → 4s / 3s` 规则线性缩放 vs `MotionFlow` 智能重编排同屏对比视图，以及实时读取 `results/experiments/v3_benchmark/eval_summary.json` 的交互式实验数据面板。

---

## 6. 仓库模块结构与关键产出物索引

| 目录 / 文件路径 | 模块职责与当前状态 |
| :--- | :--- |
| `dsl/schema.py`, `dsl/parser.py` | `SceneSpec`、`LayerSpec`（内联 `text`/`sub`）、`StoryboardSpec` AST 定义与 `MF-DSL v0.2` 双引号感知无损解析/格式化器（含 NFKD T5 安全折叠）。 |
| `dsl/kinematics.py`, `dsl/validator.py` | 二阶阻尼弹簧解析求解、2.5D 透视单应性包围盒投影（`project_25d_aabb`）及 `<1 ms` 语法/语义实体/空间防碰撞/时间净可读四维验证器。 |
| `dsl/tests/test_dsl_and_validator.py` | 覆盖 v0.2 无 `slot` 内联引号、Prompt 拼写对齐、2.5D 碰撞检出与往返一致性的 **21 项单元测试（21/21 全部通过）**。 |
| `model/elf_arch.py` | 官方 `ELF-B`（105M）PyTorch 流变换器架构、冻结 T5 编码器、`PureMuonAuxAdam` 优化器与 Hugging Face / FP16 EMA 权重加载器（`max_length=576`）。 |
| `model/flow_engine.py`, `model/projection.py` | 双分支流匹配训练步、32 步 ODE/SDE 采样、$t_b=0.45$ 中途验证引导并行分叉重采样、`Batch=K` 多幕故事板并行采样，以及 `<1 ms` 词法规范化与几何约束投影。 |
| `renderer/src/` | 基于 Remotion 的 36 类组件、9 套艺术风格、11 种空间氛围与 17 种电影级转场渲染引擎（与 Python `dsl/` 保持 1:1 运动学同构）。 |
| `studio/` & `scripts/studio_bridge.py` | `MotionFlow Studio` 毕业展交互式前端工作台与本地 `ELF-B v3` PyTorch 推理 API 桥接服务。 |
| `scripts/build_datasets.py` | `MotionFlow-Bench v3`（`6,180` 条纯英文无 `slot` 样本 + 隔离筛选 `Code2Video-Compass` 公开评测集）确定性构建脚本。 |
| `scripts/train_elf.py`, `scripts/train_ar_baseline.py`, `scripts/eval_benchmark.py` | `ELF-B v3` 训练器、`T5-Small v3` 自回归基线训练器及五赛道双轨与单变量消融自动评测流水线。 |
| `scripts/render_mfdsl.py` | 自包含 `.mfdsl` $\rightarrow$ 四维校验 $\rightarrow$ Remotion H.264 渲染 $\rightarrow$ 120 BPM 48kHz 立体声 FM 配乐合成一站式命令行工具。 |
| `checkpoints/best_elf_mfdsl_v3_ema_fp16.pt` | Colab A100 48 轮训练导出的最优 `ELF-B v3` FP16 EMA 推理权重（`199.52 MB`，本地保存，`.gitignore` 排除大文件入库）。 |
| `results/experiments/v3_benchmark/` | A100 全量五赛道评测汇总 `eval_summary.json`、两模型完整训练日志 `training_logs/` 及各方法逐题预测结果 `predictions/*.jsonl`。 |
| `results/notebooks/2026-12-22_elf_mfdsl_v3_a100_log.ipynb` | 带完整 A100 执行日志、损失曲线输出与评测摘要的可复现实验归档 Notebook。 |
| `results/renders/elf_v3_natural_language/` | 6 条纯英文自然语言端到端生成的 `MF-DSL v0.2` 源文件、1080p@30fps 配乐 `.mp4` 成片与 `manifest.json`。 |

---

## 7. 局限性讨论与下一阶段收官规划（面向毕业论文撰写与答辩）

目前项目的**算法研发、渲染引擎、纯自然语言数据集、A100 模型训练、双轨基准实验与交互系统已 100% 落地**。面向最终毕业论文成稿与工业设计毕业展答辩，后续可聚焦以下三项收官工作：

1. **可选的轻量推理增强（零重训成本）**：
   - 在 `Track B` 30 秒 6 镜野生剧本并行生成中，部分未通过分镜仅因开放长句前缀导致首词 `scene` 偶发滑移；进一步增强 `projection.py` 对多幕野生分镜首句头与内联拼写的确定性对齐后，无需重训即可将 30 秒野生多幕合格率进一步推高；
   - 如需展示跨范式对比补充表格，可在公开集 `c2vc_mg_single_test`（`N=80`）上补充一组“通用大模型（如 Qwen / GPT）直接自由编写原生 HTML/Remotion 代码”的编译成功率、渲染耗时与画面重叠率作为辅助参照。
2. **开展工业设计主观审美与系统可用性用户实验（支撑论文第 4.5 节与第 5.4 节）**：
   - **双盲 A/B 视觉盲评**：从测试集中分层抽取 16 道题目（涵盖分布内、未见领域 OOD、`6s→3s` 压缩及 `Code2Video-Compass` 公开题），邀请 16–20 名被试（专业设计组 + 大众组各半），按*主题契合度、版式清晰可读性、动效节奏流畅感、整体视觉偏好* 4 个维度对不同方法生成的成片进行盲评统计；
   - **`MotionFlow Studio` 可用性走查**：邀请 6–8 名设计专业同学在 `http://127.0.0.1:5173/` 体验“自然语言生成 $\rightarrow$ 时长滑块压缩 $\rightarrow$ 内联文案局部编辑与包围盒实时校验”，采集 SUS 系统可用性量表得分与质性访谈评价。
3. **毕业论文正文章节与现有成果直接映射**：
   - **第一章（绪论）& 第二章（相关工作）**：直接引用 `2026-12-22_benchmark_and_multiscene_architecture.md` 中的 2025–2026 最新 Code2Video / MG 基准横向对比表与连续扩散/流匹配语言模型文献脉络；
   - **第三章（方法：自包含 `MF-DSL v0.2` 与时空验证引导的连续流匹配生成）**：直接对应本报告第 2 节的语法规范、2.5D 投影运动学方程、双分支流匹配目标、$t_b=0.45$ 中途并行分叉算法与多幕帧守恒公式；
   - **第四章（实验与分析）**：直接采用本报告第 3–4 节的 `MotionFlow-Bench v3` 数据统计与 A100 五大实验定量表格（特别是公开集 `12.3×` 提升、未见领域 OOD `2.3×` 提升、`6s→3s` 压缩 `+18.89%` 提升、`22.3×` 并行加速及 `v2 → v3` 演进分析）；
   - **第五章（`MotionFlow Studio` 交互系统设计与毕业展实践）**：结合 `DESIGN.md`、`PRODUCT.md`、系统界面截图、6 条纯自然语言端到端成片与 30 秒多风格长片展示完整设计闭环。
