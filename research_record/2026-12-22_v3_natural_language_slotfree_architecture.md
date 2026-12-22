# MotionFlow 研究记录（v3）：去 `slot` 纯英文端到端架构升级——从真实自然语言到自包含内联文本 `MF-DSL v0.2`

- **记录日期**：2026-12-22
- **项目名称**：基于流匹配的连续扩散文本生成方法研究——面向时空约束的组件化 MG 动画生成（MotionFlow）
- **作者 / 专业**：金艺轲（浙江大学工业设计专业，指导老师：李泽健）
- **前序记录**：[2026-12-22_benchmark_and_multiscene_architecture.md](./2026-12-22_benchmark_and_multiscene_architecture.md)

---

## 1. 背景反思：为什么从 v2（外挂 `slot` + 结构化条件序列）升级至 v3（无 `slot` 纯英文自然语言端到端）

在 `v2` 阶段的 `NVIDIA A100-SXM4-40GB` 完整实验（Commit `d64a424`）中，我们验证了 `ELF-B`（105M）连续流匹配相较同架构自回归 `T5-Small` 的两项关键机理优势：
1. **并行推理与多幕加速**：单镜 32 步 ODE 延迟 `58.0 ms`（快于自回归 `2.14×`），30 秒 6 幕并行（`Batch=6`）延迟 `0.64s–1.78s`（快于串行自回归 `14.70s` 达 `8.3×–23.1×`）；
2. **互补误差结构**：自回归逐 Token 因果解码虽有高局部语法率，但在分布内测试集上出现 `32.2%`（103/320）的全局二维包围盒重叠或越界；连续流匹配全序列并行去噪具备更优的全局空间视野，结合 `<0.3ms` 闭集词法规范化与 `<1ms` 逐帧几何投影后，在分布内（`85.6%` vs `67.8%`）与公开 `Code2Video-Compass`（`85.0%` vs `65.0%`）上均显著优于自回归贪心基线。

**然而，对 v2 输入输出链路的审视暴露出一项影响方法纯粹度的结构性短板**：
- 在 v2 中，最初为了规避冻结 `google-t5/t5-small` 分词器（32,100 词表）不支持中文汉字（`<unk>`）的问题，我们引入了外挂文本槽位字典 `slots`（`slot=t_hero`），并在输入侧构造了形如 `cond task=generate style=... frames=... slot t_hero:title zh w=11;` 的键值条件序列，甚至将自然语言 `brief` 截断到了 24 字符以内。
- 这导致 v2 模型在严格意义上被训练成了 **`结构化设计规格（Spec IR） → 槽位骨架 MF-DSL`** 的编舞模型，而非真正的 **`自然语言（Natural Language） → 自包含动画代码（Self-Contained DSL）`** 端到端生成模型。

由于本项目核心应用场景与公开基准（`Code2Video-Compass`、`MotionGraphicsBench`、`HeyGen Code2Video`）均为**英文动态图形（English Motion Graphics）**，而 `google-t5/t5-small` 对全量英文单词、数字与常规标点具备 **100% 原生零 `<unk>` 编码/解码能力**，外挂 `slot` 的历史包袱已无必要。因此，v3 正式确立 **彻底去除 `slot`、完全端到端的纯英文自然语言生成架构**：

$$\text{Pure English Natural Language Prompt} \xrightarrow{\text{ELF-B (Continuous Flow Matching)}} \text{Self-Contained Inline-Text MF-DSL v0.2} \xrightarrow{\text{Remotion}} \text{1080p@30fps Video}$$

---

## 2. `MF-DSL v0.2` 无 `slot` 内联文本语法与四维约束升级

### 2.1 自包含内联英文属性（`text="..."` / `sub="..."`）

- **移除外挂依赖**：在 v3 生成语法中全面移除 `slot=`、`sub_slot=` 及外部 `slots.json` 字典传递；单条 `MF-DSL v0.2` 字符串包含渲染一条商业级 MG 视频所需的全部视觉风格、调色板、组件类型、内联英文文案、空间坐标、阻尼弹簧与校验契约（底层解析器与渲染器仅保留对旧版展示 JSON 的只读兼容回退）。
- **语法规范**：
  - 在 `layer` 语句中新增双引号字符串属性 `text="..."`（主屏显文案或 `|` 分隔的多项标签列表/`::` 分隔的卡片结构化字段）与 `sub="..."`（副标题、指标说明、终端输出或代码块标题）；
  - 全语法仅使用 `T5` 100% 安全 ASCII 字符（禁用 `{`、`}`、`<`、`>`、`\`、`~`、`^`、`` ` `` 及换行符），双引号内支持自然空格与常用英文标点（`.,:-+/|%$@#&()'!?*`）。
- **标准范例**：
  ```text
  scene fps=30 frames=180 size=1920x1080 safe=0.06 style=bauhaus atmo=bauhaus;
  palette #F7F1DF #11141A #163FD2 #F3462B #FFCC18;
  layer hero kind=poster_title text="URBAN METRO EXPRESS" sub="HIGH-SPEED CORRIDOR" show=0..180 pos=0.34,0.32 size=0.46,0.24 px=68 color=1;
  layer kpi kind=metric text="%" sub="ON-TIME ARRIVAL" val=99 show=12..180 pos=0.74,0.52 size=0.34,0.36 px=112 color=2;
  layer bars kind=chart text="Express|Loop|Branch|Trunk" data=72,84,91,99 show=18..180 pos=0.34,0.72 size=0.46,0.32 color=3;
  spring target=hero prop=scale from=0.88 to=1 at=0 stiff=160 damp=18 mass=1;
  check readable=60 no_overlap=hero/kpi,hero/bars,kpi/bars;
  ```

### 2.2 1ms 四维确定性验证器（Python `dsl/` & TypeScript `renderer/` / `studio/`）重构

1. **语法维度（`syntax`）**：双引号感知词法切分器，验证语句头、闭集枚举（`kind` / `style` / `atmo` / `icon` / `shape` / `prop`）、调色板索引、图层唯一 ID 及运动绑定引用完整性。
2. **语义维度（`semantic`，面向纯自然语言输入重构）**：
   - **组件文案完整性**：所有文字型组件（`TEXT_BEARING_KINDS`）必须具备非空内联 `text`（或 `metric` 具备合法 `val` 与说明），且多元素组件（如 `chart`、`progress_steps`）的 `|` 分隔标签数与数据序列匹配；
   - **自然语言必选实体忠实度（Prompt Entity Fidelity）**：当输入自然语言 Prompt 显式指定了引号内目标短语或核心量化指标（如 `"99%"`、`"48h"`、`"800V"`）时，抽取出的必选语义锚点（`required_entities`）必须在生成 `MF-DSL` 的内联文案或 `val` 属性中忠实呈现，遗漏即记为 `MISSING_PROMPT_ENTITY`（`semantic` 违规）。
3. **空间维度（`spatial`）**：`kinematics` 直接读取图层内联 `text` 与 `sub` 的真实英文字符宽度与多行折行高度，结合每帧弹簧过冲与 2.5D 透视单应性变换计算归一化包围盒（AABB），严查安全区边距与禁止重叠对。
4. **时间维度（`temporal`）**：校验帧区间位于 `[0, frames]` 内，且各文字图层扣除入场/退场渐变与组件固有展开帧后的净可读停留帧数不低于 `readable` 阈值。

### 2.3 针对内联自由英文文本的非自回归词法保护（`<0.3ms`）

针对连续流匹配独立位置 `argmax` 解码在内联引号字符串上可能出现的局部边界抖动，`canonicalize_non_ar_mfdsl` 增加三项确定性保护：
1. **未闭合引号自动定界**：若 `text="...` 在遇到下一个已知属性键（如 `sub=`、`show=`、`pos=`、`size=`、`px=`、`color=`）或语句分号 `;` 前遗漏右引号 `"`，自动在边界处闭合双引号；
2. **引号内相邻重复词折叠**：自动折叠并行解码偶发的相邻重复英文词（如 `"METRO METRO EXPRESS"` $\rightarrow$ `"METRO EXPRESS"`）；
3. **Prompt 锚定拼写对齐（Prompt-Anchored Lexical Snapping）**：将内联文本中的英文实词与当前输入自然语言 Prompt 中出现的实词表进行编辑距离比对，若存在距离为 1 的非自回归子词拼写滑移（如 Prompt 中为 `"Servo"` 而解码为 `"Serov"`），自动对齐回 Prompt 原词。

---

## 3. `MotionFlow-Bench v3` 纯英文自然语言数据集与双轨基准设计

彻底废除 `cond task=...` 键值伪代码头，三类评测轨道全部以**地道、完整的英文自然语言**作为模型唯一输入：

### 3.1 序列长度窗口无截断设计
- `ELF-B` 采用旋转位置编码（RoPE），`FrozenT5Encoder` 采用 T5 相对位置偏置，二者均不受 512 固定绝对位置表限制；
- 将 `max_input_length` 设为 **`192` tokens**，总序列长度 `max_length` 设为 **`576` tokens**：
  - 完整英文自然语言 Prompt（2–5 句，40–130 词）占 **`55–175` tokens**；
  - 自包含内联英文 `MF-DSL v0.2`（3–6 图层 + 弹簧/关键帧 + 校验契约）占 **`220–355` tokens**；
  - 拼接总长严格控制在 `<= 550` tokens，实现**输入 Prompt 与输出 `MF-DSL` 双端零截断**。

### 3.2 三大任务与数据划分

1. **Track A1：纯自然语言多风格受控生成（`train=4,800 / val=360 / test_id=320 / test_ood=160`）**
   - 覆盖 7 种正交视觉风格（`bauhaus`, `swiss`, `blueprint`, `keynote`, `riso`, `ink`, `onda`）与 18 个英文专业领域（15 个训练/ID 领域 + 3 个严格留出未见领域 `architecture_expo`, `music_synth`, `sports_biomechanics` 及 4 类未见组件组合 `OOD1..OOD4`）。
   - 自然语言输入采用多样化句式模板与随机同义改写，同时覆盖：
     - **显式文案/指标型 Prompt（70%）**：自然语言句子中自然融入希望展示的标题、关键百分比/倍数值或对比维度；
     - **开放主题意图型 Prompt（30%）**：仅用自然语言描述行业主题、风格气质、时长与画面叙事重点，由模型自主生成贴切的专业英文屏显标题与版式动效（在训练时混入 15% 不指定固定风格词的自然语言句式，增强自由泛化能力）。

2. **Track A2：自然语言引导时长压缩重排（`test_duration_edit=180` + 训练集 20% 压缩样本）**
   - 输入为自然语言编辑指令接源 6 秒 `MF-DSL v0.2`：
     > *"Compress the following 6-second (180-frame) motion graphic scene to 3 seconds (90 frames) while preserving all headlines, metrics, safe margins, and zero layer overlap: scene fps=30 frames=180 ..."*
   - 对比 `规则线性时间缩放`、`T5-Small 自回归基线`、`ELF-B v3` 与 `确定性 1ms 几何投影上界` 在 `6s → 4s (120f)` 与 `6s → 3s (90f)` 下的四维达标率。

3. **Track B：外部公开基准 `Code2Video-Compass (MG-Core)`（单镜 `N=80` + 30 秒 6 幕长片 `N=40`）**
   - 与训练集保持 **`0` `sample_id` 重叠**；
   - **单镜评测（`N=80`）**：直接输入 `Code2Video-Compass` 官方原始英文自然语言 Prompt 段落（零伪代码包装）；
   - **30 秒 6 幕长片评测（`N=40`，共 `240` 幕）**：直接将每道题官方标注的 6 条英文自然语言 `events` 分镜描述（附一句统一视觉风格与时长引导，如 *"Scene 3 of 6 (5.5s, blueprint editorial infographic style): ..."*）组成 `Batch=6` 并行送入 `ELF-B v3`，经局部单镜重采样与 `<TransitionSeries>` 合成 30 秒 `1080p@30fps` 完整配乐长片。

---

## 4. Colab `NVIDIA A100` 重训、评测与成片交付步骤

1. **本地闭环验证与代码入库**：完成 `dsl/`、`model/`、`renderer/`、`studio/` 与 `scripts/build_datasets.py` 升级，构建 `MotionFlow-Bench v3`，通过全部 Python 单元测试与 Studio TypeScript 生产构建后推送至 GitHub。
2. **Colab `A100` 训练与公平对照**：
   - 从英文自然语言摘要预训练权重 `embedded-language-flows/ELF-B-xsum-torch` 初始化（天然契合完整英文自然语言输入），微调 **48 Epochs**（`batch=32`, `BF16`, `PureMuonAuxAdam`），实时备份至 Google Drive `/content/drive/MyDrive/MotionFlow/checkpoints/elf_mfdsl_v3/`；
   - 在同一份 v3 纯自然语言训练集上训练同架构自回归基线 **`T5-Small v3`（16 Epochs）**；
   - 运行 `scripts/eval_benchmark.py` 完成全套双轨与单变量消融评测（保存于 `results/experiments/v3_benchmark/`）。
3. **资源零残留回收与实测成片渲染**：
   - 回传 `checkpoints/best_elf_mfdsl_v3_ema_fp16.pt`（`~200 MB`）与 `v3_benchmark` 全部结果至本地，**立即停止所有 Colab 会话（确保 `0.00/hr`）**；
   - 生成带完整执行输出的归档 Notebook `results/notebooks/2026-12-22_elf_mfdsl_v3_a100_log.ipynb`；
   - 直接选取测试集中纯英文自然语言输入经 `ELF-B v3` 端到端生成的 `MF-DSL v0.2`，本地渲染出多条 `1920×1080@30fps` 带 120 BPM 配乐的 `.mp4` 成片，并同步刷新 `MotionFlow Studio` 网页实测数据。
