# MotionFlow 研究记录（v4 攻关计划）：v3 同口径公平审计复盘、流终点离散锚定训练与满版多幕视觉重构方案

- **记录日期**：2026-12-25
- **项目名称**：基于流匹配的连续扩散文本生成方法研究——面向时空约束的组件化 MG 动画生成（MotionFlow）
- **作者 / 专业**：金艺轲（浙江大学工业设计专业，指导教师：李泽健）
- **前序关联记录**：
  - [2026-12-22_motionflow_comprehensive_summary_v1_to_v3.md](./2026-12-22_motionflow_comprehensive_summary_v1_to_v3.md)
  - [2026-12-22_v3_1_visual_quality_and_multiact_upgrade_plan.md](./2026-12-22_v3_1_visual_quality_and_multiact_upgrade_plan.md)

---

## 1. 现状诚实复盘：v3 实验同口径审计与两大核心问题根因

在对 `v3` 实验结果（`results/experiments/v3_benchmark/`）与 6 条端到端直出样片（`results/renders/elf_v3_natural_language/`）进行严格同口径复核与逐帧体检后，确认当前系统存在**两大必须正面攻克的核心短板**：**① 公平同口径下 `ELF-B v3` 的生成准确率不如自回归基线 `T5-Small v3`**；**② 模型直出视频的视觉审美与动态叙事表现力与 `fy-code-animation` 标杆差距明显**。

### 1.1 v3 实验公平同口径复核总表（消除后处理不对称后的真实基线）

此前 `v3` 初版评测脚本（`scripts/eval_benchmark.py`）存在一处方法论不对称：对 `ELF-B` 启用了 `<1 ms` 词法与几何约束投影修复（`project_mfdsl_constraints`），而对 `T5-Small` 仅评测了未加投影的原始解码输出。将本地落盘的 `T5-Small` 原始预测补跑**完全相同的 `<1 ms` 投影修复**后，两模型在严格对等条件下的真实表现如下：

| 评测任务 | **纯裸模型：`T5-Small v3`**<br>（无后处理，`~135 ms`） | **纯裸模型：`ELF-B v3`**<br>（无后处理，`~65 ms`） | **同挂投影：`T5-Small + 投影`** | **同挂投影：`ELF-B v3 + 投影`**<br>（单次 `65 ms` / 重采样 `225 ms`） | 同口径真实诊断结论 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **常规受控生成 `Test-ID` (`N=320`)** | **`258 / 320` (`80.63%`)** | `82 / 320` (`25.62%`) | **`279 / 320` (`87.19%`)** | `180 / 320` (`56.25%`) / `206` (`64.38%`) | **`ELF-B v3` 明显落后**（裸输出字符级语法错位严重） |
| **未见领域泛化 `Test-OOD` (`N=160`)** | **`30 / 160` (`18.75%`)** | `1 / 160` (`0.63%`) | *(v3 未落盘 AR OOD 原始文本，v4 强制全落盘同测)* | `50 / 160` (`31.25%`) / `69` (`43.13%`) | 裸模型 `ELF-B` 语法率仅 `9.38%`，高分依赖词法/几何投影 |
| **时长压缩编辑 `Duration Edit` (`N=180`)** | **`158 / 180` (`87.78%`)** | `7 / 180` (`3.89%`) | *(高于 `87.78%`)* | `82 / 180` (`45.56%`) / `94` (`52.22%`) | **`T5-Small` 大幅领先**（v3 未喂源 DSL，退化为同模板句式背诵） |
| **公开集 `Code2Video-Compass` (`N=80`)** | `3 / 80` (`3.75%`) | `1 / 80` (`1.25%`) | **`36 / 80` (`45.00%`)** | `35 / 80` (`43.75%`) / **`37` (`46.25%`)** | 裸模型双方均近乎 `0`；**同加投影后双方基本打平**（此前 `12.3×` 系后处理不对称所致） |
| **30 秒 6 镜并行延迟 (`P50`)** | `14.00 s`（6 镜串行） | **`0.63 s`（`Batch=6` 并行）** | `~14.01 s` | **`0.63 s` / `1.75 s`** | **`ELF-B` 实打实的硬优势：多幕并行生成快 `8.0×–22.3×`** |

### 1.2 根因汇总诊断

#### （A）导致客观指标不如 `T5-Small` 的 4 个算法与工程根因
1. **流匹配训练中离散解码监督严重不足**：在 `model/flow_engine.py` 的 `elf_train_step` 中，`decoder_prob` 仅设为 `0.22`（48 轮 `7,200` 步中仅约 `1,584` 步训练了离散交叉熵解码头），其余 `78%` 的流匹配步仅最小化连续潜空间速度场 $L_2$ 误差，**预测出的干净潜向量终点 $\hat{x}_1$ 从未直接接受离散词表交叉熵梯度的锚定约束**，导致连续轨迹终点在离散子词边界频繁滑移。
2. **语法包含对非自回归极不友好的字符级脆弱冗余**：
   - 逐条排查 `Test-ID` 失败的 `114` 道样本发现，**排第一位的死因（`47 / 114` 例，占 `41.2%`！）仅仅是 `palette #F0ED9` 或 `#1141414` 少拼或多拼了 1 位十六进制字符**，直接触发语法一票否决；
   - 末尾手写笛卡尔积图层对 `check readable=55 no_overlap=a/b,a/c,b/c;` 与验证器内置的前景自动防碰撞完全重复，却白白增加了 20+ 个极易拼错引用名的脆弱 Token。
3. **中途重采样择优排序代码 Bug（导致语法率反降 `10.6%`）**：`model/flow_engine.py` 第 908–935 行使用 `len(rep.issues)` 选取最优分支——当某分支发生**语法崩溃**时，解析器提前中断仅返回 `1` 条错误（`len == 1`）；而**语法 100% 合法**但有 `2` 处轻微空间或实体瑕疵的候选有 `2` 条错误（`len == 2`），代码误判 `1 < 2` 丢弃了合法语法分支，导致完整版语法率从单次投影的 `82.5%` 倒退至 `71.9%`。
4. **时长编辑任务设定错位**：`v3` 在 `Track A2` 中仅向模型输入了一句同构英文填空描述，**未将待编辑的源 6 秒 `MF-DSL` 场景输入模型**，既让自回归 `T5-Small` 靠死记合成填空模板轻松拿高分，又完全放弃了连续流匹配最擅长的“基于源场景潜空间双向掩码重排（Flow Editing / Inpainting）”能力。

#### （B）导致渲染视频效果不如 `fy-code-animation` 的 5 个视觉与编排根因
1. **组件样式回退 Bug 与脏色滑移**：`MotionFlowCanvas.tsx` 中 `BAUHAUS_KINDS` 仅覆盖 7 类专属组件，导致 `style=bauhaus` 下的通用 `metric`、`chart`、`stat_card` 回退为暗色模式白字半透明毛玻璃卡片，叠在包豪斯米白底 `#F7F1DF` 上几乎不可见；同时 `#RRGGBB` 子词滑移将瑞士暖纸白 `#EFECE6` 解码成了刺眼荧光黄 `#E9EE55`。
2. **非自回归无词典伪词乱码**：并行独立 `argmax` 拼出了 `"28xx"`、`"I. my THE COURT"`、`"Sassiquet"`、`"EXPLAINER RECENCE"`、`"ComPTION"` 等伪词及 `data=98,0.677,90` 异常小数柱高。
3. **单幕静态三格仪表盘 vs 多幕快切蒙太奇**：`fy-code-animation` 在 30 秒内编排了 8 幕截然不同的构图（每 `3.5s` 卡拍切换），而前序仅抽取了 6 条孤立单幕（且集中为“顶标题 + 左数字 + 右图表”三格原型）。
4. **`95%` 样本丢失显式运动学语句且缺少持续二级微动效**：`Test-ID` 合格输出中仅 `4.8%` 含 `spring`、`0%` 含 `kf`、`5.3%` 含 `cam`，前 `0.5s` 入场后画面近似静止。
5. **合成训练数据版式过于稀疏保守**：组件 `size` 偏小并缩在四角，画布中央 `50%–60%` 空洞，缺乏满版模数分割与主视觉张力。

---

## 2. 改进总则：零双标学术底线

本次 `v4` 升级严格遵循以下三条实验公平准则：
1. **语法与训练集 100% 共享**：`ELF-B` 与 `T5-Small` 使用完全相同的 `MF-DSL v0.3` 语法、完全相同的训练/验证/测试文件与完全相同的 `1 ms` 四维验证器。
2. **后处理与推理预算 100% 对称**：任何后处理投影（`projection.py`）与验证器择优（Best-of-$K$）必须在 `T5-Small` 与 `ELF-B` 上**成对同时开启或同时关闭**，严禁单边赋能。
3. **全赛道全指标透明落盘**：两模型在全部 5 个赛道上的原始预测文本均完整保存为 `.jsonl`，实验总表不得隐去任何基线列。

---

## 3. 四步核心改造技术方案（Four-Step Overhaul Plan）

### 第一步：升级 `MF-DSL v0.3` 紧凑语义语法 + 满版高动态数据集 `MotionFlow-Bench v4`

#### 1.1 `MF-DSL v0.3` 两项无损精简（`dsl/schema.py`, `dsl/parser.py`, `renderer/src/shared/mfdsl.ts`）
1. **命名大师色板枚举替代 `#RRGGBB` 逐字符拼写**：
   - 在语法层为 9 大视觉风格正式注册 **28 套经过 WCAG AAA（文字/背景对比度 $\ge 7:1$）校验的命名色板**（如 `palette=bauhaus_primary`、`palette=bauhaus_night`、`palette=swiss_vermilion`、`palette=swiss_editorial`、`palette=blueprint_cyanotype`、`palette=keynote_obsidian`、`palette=riso_coral_teal`、`palette=ink_xuan_cinnabar`、`palette=onda_stage_rose` 等）；
   - 生成侧只需输出单个语义属性（如 `palette bauhaus_primary;`），解析器自动展开为标准 `#RRGGBB` 数组（同时向下兼容旧版 `#RRGGBB` 解析）。既直接消除 `41%` 的十六进制色码位数语法错误，又 100% 杜绝荧光脏色。
2. **精简 `check` 防碰撞契约**：
   - 将冗余易错的 `check readable=45 no_overlap=hero/kpi,hero/bars,kpi/bars;` 统一精简为 **`check readable=45 overlap=0;`**（验证器本就默认对所有前景文字/卡片/图表/图标层执行两两零重叠检查），每条序列减少 `15–30` 个脆弱引用 Token。

#### 1.2 重构满版高张力版式母版与多样化自然语言（`scripts/build_datasets.py`）
1. **满版 12 栏模数高密度构图**：
   - 淘汰四角小卡片稀疏模板，将版式画布有效占有率从 `~40%` 提升至 **`75%–88%`**，强化大字号主视觉对比（Hero Display Typography）、左右非对称分栏、满版 Bento 矩阵与高低阶梯数据序列；
2. **均衡高表现力叙事组件与 `85%+` 原生运动覆盖**：
   - 将常规“标题 + 数字 + 柱状图”占比压低至 `<20%`，大幅提升 **`skyline + 穿行列车 train`、圆形 `viewfinder`、`track_lanes` 三轨拆解、`timeline_editor + 拖拽指针 cursor`、`filmstrip_stats` 胶片核验条、`stopwatch_dial`、`node_graph`、`studio_window`、`code_diff`、`bento_grid`、`progress_steps`** 等高动态叙事原型；
   - 强制 **`85%+`** 的训练目标原生携带多组交错 `spring` 弹性入场、`kf` 连续位移轨迹（列车穿城、播放头推进、光标滑移）以及 `cam` 2.5D 连续推拉视差运镜；
3. **打破单一合成填空句式 & 重构真实源场景编辑任务（`Track A2`）**：
   - 自然语言 Prompt 增加多层次句式重写、口语化需求、倒装结构与隐式设计意图描述，降低自回归模型靠机械背诵单一句式模板刷分的捷径效应；
   - **`Track A2`（时长压缩与局部编辑）改为真实编辑输入格式**：输入包含 **`待编辑的源 6 秒 (180f) MF-DSL v0.3 + 多样化自然语言编辑指令`**（涵盖 ① `180f → 120f / 90f` 全局时长压缩重编排；② 锁定其余图层、局部替换或重排指定组件），直接检验模型基于已有场景结构的时空重编排与非编辑层保真能力。

---

### 第二步：流终点离散锚定联合训练与潜空间双向掩码流编辑（`model/` & `scripts/train_elf.py`）

#### 2.1 流终点离散锚定交叉熵损失（End-of-Flow Discrete Anchor CE Loss）
在 `model/flow_engine.py` 的 `elf_train_step` 中，解决“连续流轨迹终点与离散词表脱节”的核心瓶颈：
- 在流匹配去噪分支（采样时间步 $t \in [0, 1)$）前向计算得到速度场预测 $v_\theta(z_t, t)$ 与隐含干净潜向量终点预测 $\hat{x}_1 = z_t + \max(1 - t, \epsilon_t)\,v_\theta(z_t, t)$ 后，**在同一前向图中直接将 $\hat{x}_1$ 送入共享权重的离散解码投影头（`proj_kernel` + `unembed_kernel`）**，计算目标离散 Token 序列 $y$ 的交叉熵损失；
- 引入随时间步平滑递增的锚定权重 $w(t) = \mathbb{I}(t \ge 0.35) \cdot t^2$（前期 $t < 0.35$ 允许潜空间自由规划宏观版式，中后期 $t \ge 0.35$ 强力将终点拉向精确英文单词与语法符号晶格），总训练目标为：
  $$\mathcal{L}_{\text{total}} = \mathcal{L}_{\text{FM}}(v_\theta, v^*) + \mathcal{L}_{\text{dec-branch}} + \lambda_{\text{anchor}} \cdot \mathbb{E}_{t}\Big[w(t)\,\mathcal{L}_{\text{CE}}\big(\text{Decode}(\hat{x}_1), y\big)\Big]$$
- 配合调高 `decoder_prob`（`0.22 → 0.30`）并在 Colab `NVIDIA A100` 上充分微调 **80 Epochs（`12,000` 步）**，从根源上提升**零后处理纯裸 `ELF-B`** 的语法准确率与英文实体拼写保真度。

#### 2.2 修复中途重采样字典序择优算子（`model/flow_engine.py`）
- 将 `guided_sample_batch` 与 `guided_sample_storyboard` 中的候选评分从单一 `-len(issues)` 修正为严格四元字典序最大化：
  $$\text{Rank}(c) = \big(\mathbb{I}[\text{valid}],\; \mathbb{I}[\text{syntax\_ok}],\; -|\text{issues}|,\; -\text{colliding\_frames}\big)$$
- 确保任何语法合法候选永远严格优先于语法解析崩溃候选，彻底根治“重采样后语法率倒退”的 Bug，并支持单次 GPU Batch 内并行采样 $K=4$ 条独立流粒子（`Parallel-Particle-4`，A100 耗时仅 `~95 ms`，快于 `T5-Small` 单条串行解码 `~135 ms`）。

#### 2.3 潜空间双向掩码流编辑（Latent Bidirectional Masked Flow Editing）
- 针对 `Track A2` 源场景压缩与局部编辑任务，利用连续流匹配非因果双向注意力机制：在推理期将源场景中用户要求保留的图层文案与固定属性 Token 在目标序列潜空间做软锚定引导（或模板骨架潜态热启动 $z_{t_0} = t_0 x_{\text{src}} + (1 - t_0)\epsilon$），让流场在 `32` 步内并行协同重排全局帧区间 `show` 与二维防碰撞坐标 `pos/size`，展现自回归左向右解码无法原生实现的双向局部编辑机制。

---

### 第三步：重构 100% 公平、统一推理预算的评测流水线（`scripts/eval_benchmark.py`）

在同一份 `v4` 训练集上同步训练充分收敛的 `T5-Small v4`（自回归基线），并在 `eval_benchmark.py` 中对全部 5 个赛道强制执行**对称矩阵评测与全量预测落盘**：

| 对比组别 | 自回归基线 (`google-t5/t5-small`) | 连续流匹配方法 (`ELF-B v4`) | 控制的公平变量与考察重点 |
| :--- | :--- | :--- | :--- |
| **组 1：纯裸模型单次推理**<br>（**0 后处理**） | `AR-T5 Greedy (k=1, Raw)`<br>（`~135 ms`） | `ELF-B ODE-8 / 16 / 32 (k=1, Raw)`<br>（`~22 ms / 36 ms / 65 ms`） | **完全不挂任何投影修复**，硬碰硬检验锚定损失升级后的真实裸模型微调质量与速度-质量帕累托前沿。 |
| **组 2：单次推理 + 共享投影**<br>（**对称挂同一投影器**） | `AR-T5 Greedy + Projection` | `ELF-B ODE-32 + Same Projection` | 双方挂载**完全同一套** `<1 ms` 投影器，消除一切后处理不对称偏差。 |
| **组 3：同等墙钟延迟预算 / 同等候选数**<br>（`k=4` 采样择优） | `AR-T5 Sample-4 + Verifier`<br>（有/无投影双列，`~155–500 ms`） | `ELF-B Parallel-4 / Branch-4 + Verifier`<br>（有/无投影双列，**GPU 单 Batch 并行 `~95–180 ms`**） | 在相同候选预算 $k=4$（且 `ELF-B` 墙钟耗时更短）下公平对比最佳合格率。 |
| **组 4：源场景编辑与多幕并行专项** | `Rule Linear Scale` & `AR-T5 Sequential` | `ELF-B Masked Flow Edit` & `ELF-B Batch=6 Parallel Storyboard` | 评测 `6s→3s` 压缩合格率、非编辑图层保真率，以及 30 秒 6 镜端到端生成延迟加速比（`8×–22×`）。 |

---

### 第四步：渲染器全风格视觉补齐、贯穿式微动效与 `24–30s` 6 幕快切大片渲染

1. **全艺术风格组件高对比视觉补齐（`renderer/src/components/`）**：
   - 将 `bauhaus` 纳入与 `swiss / blueprint / keynote / riso / ink` 同级的全组件样式渲染器，为 `metric`、`stat_card`、`chart`、`ring`、`bento_grid`、`callout`、`progress_steps`、`terminal` 全部实现**包豪斯三原色实心色块 + `4px` 纯黑描边 + 硬朗几何数字排版**，彻底消灭浅米底配白字毛玻璃卡片的视觉回退；
   - 收紧多拍交接交叉淡化曲线，确保任意时刻文字与底色对比度 $\ge 7:1$。
2. **注入贯穿全生命周期的 120 BPM 二级微动效与呼吸运镜**：
   - 为所有组件增加入场完成后的持续动态生命力：列车与天际线持续视差横移、时间轴播放头与拖拽光标连续推进、环形刻度与表盘匀速走秒、图表峰值游标节拍轮巡、胶片齿孔连续滚动、终端光标闪烁打印，以及默认克制的 2.5D 微推镜，实现**全片每一帧均有鲜活运动**。
3. **英语词典 + Prompt 实体词库净网（`model/projection.py`）**：
   - 在共享投影层引入英语标准词典与领域术语校验（对 `T5` 与 `ELF` 公平同开或同关），清除重复后缀（`"28xx"` $\rightarrow$ `"28x"`）、主副标题冗余及伪词滑移，保证最终渲染成片 100% 纯正地道英文。
4. **用 `ELF-B v4` 并行直出 `24–30 秒` 6 幕快切叙事代表作**：
   - 对标 `fy-code-animation` 每 `3.5–4.5 秒` 一幕的蒙太奇节奏，输入完整主题的多幕英文自然语言需求，由 `ELF-B v4` `Batch=6` 一次性并行生成 6 幕不同构图场景（破题巨字海报 $\rightarrow$ 取景窗场景 $\rightarrow$ 三轨图层拆解 $\rightarrow$ 时间轴动态压缩 $\rightarrow$ 核心指标与阶梯图表 $\rightarrow$ 胶片逐帧核验落版），经风格化几何转场与 120 BPM 分段立体声配乐合成完整高质量 `.mp4` 大片，并同步更新 `MotionFlow Studio` 展示台。

---

## 4. 执行顺序与算力预算清单

| 阶段 | 具体任务 | 运行位置与预计耗时 |
| :--- | :--- | :--- |
| **Step 1** | 升级 `dsl/`（`MF-DSL v0.3` 命名色板与精简 `check`）、`renderer/`（包豪斯全组件补齐 + 全组件连续二级微动效）与 `studio/`，跑通本地单元测试与前端构建。 | 本地 MacBook Air（`~20 min`） |
| **Step 2** | 升级 `model/flow_engine.py`（流终点离散锚定 CE 损失 + 字典序择优修复 + 潜空间掩码编辑）、`model/projection.py`（对称投影与英语词库净网）与 `scripts/eval_benchmark.py`（100% 对称公平评测矩阵）。 | 本地 MacBook Air（`~15 min`） |
| **Step 3** | 升级 `scripts/build_datasets.py` 构建满版高动态 `MotionFlow-Bench v4`（含真实源场景编辑 `Track A2`），本地验证 `0 <unk>` 与 100% 目标合法后推送 GitHub。 | 本地 MacBook Air（`~10 min`） |
| **Step 4** | 连接 Colab `NVIDIA A100`：训练 `ELF-B v4`（80 Epochs 锚定联合训练）+ `T5-Small v4`（同数据公平基线）+ 运行全对称五赛道 `eval_benchmark.py`；回传权重与全部预测 `.jsonl` 后**立即关停 Colab GPU（`0.00/hr`）**。 | Colab A100（`~1.5 hr`） |
| **Step 5** | 用本地 `ELF-B v4` 渲染 6 条高张力单镜成片 + **2–3 条 `24–30s` 6 幕快切叙事大片**，抽帧逐张核验视觉质感，更新 `MotionFlow Studio` 与实验归档报告并推送 GitHub。 | 本地 MacBook Air（`~15 min`） |
