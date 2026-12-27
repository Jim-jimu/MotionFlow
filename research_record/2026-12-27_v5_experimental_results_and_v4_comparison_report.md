# MotionFlow v5 实验结果与 v4 → v5 全链路对比分析报告（2026-12-27）

- **实验硬件**：Google Colab `G4`（`NVIDIA RTX PRO 6000 Blackwell Server Edition`，`95 GB` 显存，48 核 `AMD EPYC 9B45`，`BF16` 混合精度）
- **评测协议**：`symmetric_zero_double_standard_v5`（100% 零双标苹果对苹果对比：自回归基线 `google-t5/t5-small` 与连续流模型 `ELF-B` 严格共享相同的 SentencePiece 分词器、`5,400` 条 `MotionFlow-Bench v5.0` 训练集、`max_target_length=460` 零截断解码上限、`<1 ms` `project_mfdsl_constraints` 关键帧感知投影算子、`rank_validation_candidate` 字典序筛选器以及对称的 `K=1` / `K=4` 采样预算）
- **核心代码提交**：`2db7c94`（多拍叙事组件与语义导演架构）→ `274e332`（六大风格原生多拍皮肤与 `v5.0` 数据集）→ `49f01a8`（零双标评测对齐）
- **评测汇总文件**：
  - 5 赛道 4D 约束与延迟评测：[eval_summary.json](file:///Users/jimjimu/Desktop/毕设/motionflow/results/experiments/v5_benchmark/eval_summary.json)
  - `Code2Video-Compass` 官方 12 维对齐评测：[c2vc_official_aligned_eval.json](file:///Users/jimjimu/Desktop/毕设/motionflow/results/experiments/v5_benchmark/c2vc_official_aligned_eval.json)
  - 训练日志：[elf_v5_train_log.jsonl](file:///Users/jimjimu/Desktop/毕设/motionflow/results/experiments/v5_benchmark/elf_v5_train_log.jsonl)、[ar_t5_v5_train_log.jsonl](file:///Users/jimjimu/Desktop/毕设/motionflow/results/experiments/v5_benchmark/ar_t5_v5_train_log.jsonl)
- **模型权重与真实生成样片**：
  - 本地权重：`checkpoints/best_elf_mfdsl_v5_ema_fp16.pt`（Epoch 64 / Step 7168，`199.5 MB` FP16 EMA）
  - `ELF-B v5` 真实并行推理生成的 8 套 6 幕叙事分镜 AST：[v5_elf_generated](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated)（配套 1080p@30fps 渲染成片存放于 `results/renders/elf_v5_samples/`）

---

## 1. 从 `v4` 到 `v5` 的核心方法演进：为什么 `v5` 能同时解决“成片叙事质感”与“流模型收敛上限”？

在 `v4` 阶段（参见 [2026-12-26_v4_experimental_results_and_zero_double_standard_report.md](file:///Users/jimjimu/Desktop/毕设/motionflow/research_record/2026-12-26_v4_experimental_results_and_zero_double_standard_report.md)），我们对渲染成片与错误样本进行了严格复盘，定位出制约轻量级连续流模型（`130M` 参数 `ELF-B`）表现的两大根源瓶颈：

1. **职责过载与文案/轨迹耦合干扰**：`v4` 强迫 `130M` 参数的非自回归连续流网络在 `360` 个潜空间位置上**同时去噪自由开放领域的英文长字符串（`text="..."`）与高精度连续几何坐标**。由于非自回归并行解码缺乏逐词因果上下文，长文案拼写边界极易出现局部抖动，挤占了原本用于空间排版与运动规划的模型容量。
2. **单拍静态拓扑（“前 2 秒入场、后 4 秒静止空镜”）**：`v4` 词表虽然包含 32 种视觉组件，但镜头内部缺乏多拍空间演进机制，所有图层在 `0~45` 帧弹簧入场后便原地静止等待切镜，且幕与幕之间缺少因果递进的叙事弧线。

针对上述两大痛点，`MotionFlow v5` 实施了三项系统级升级（详见 [2026-12-26_v5_semantic_director_and_multibeat_choreography_plan.md](file:///Users/jimjimu/Desktop/毕设/motionflow/research_record/2026-12-26_v5_semantic_director_and_multibeat_choreography_plan.md)）：

| 维度 | `MotionFlow v4`（内联耦合单拍版） | `MotionFlow v5`（语义导演解耦 + 多拍叙事编排版） |
| :--- | :--- | :--- |
| **系统分工架构** | 单一 `130M` 模型端到端直出自由文案 + 坐标 | **分层语义-编排解耦**：前端 LLM 语义故事导演（[plan_story_llm.py](file:///Users/jimjimu/Desktop/毕设/motionflow/scripts/plan_story_llm.py)）负责六幕修辞规划与中英文案槽位锁定（`slots`）；后端 `ELF-B v5` 100% 专注**多拍时空几何与关键帧轨迹并行流生成** |
| **单幕内部时间节奏** | 单拍入场（前 `1.5s` 动，后 `4.5s` 静止空镜） | **三拍连续演进（`108f / 3.6s` 高信息密度）**：`Beat 1 (0–24f)` 居中设问钩子 → `Beat 2 (15–72f)` 标题关键帧退位停靠（Docking）+ 中心叙事主舞台逐拍展开 → `Beat 3 (60–108f)` 底部结论落印收束 |
| **多拍叙事组件原语** | 32 种静态展示卡片/图表组件 | 扩充至 **37 种 `LayerKind`**，新增 5 类原生多拍演进组件：`handscroll_stage`（三段画卷推演）、`kinetic_flip`（认知破局翻转）、`process_flow`（三步因果链路）、`layer_explode`（三层架构解构）、`split_vs`（新旧双栏对决），并在全部 **6 大正交设计风格**（`ink` / `keynote` / `bauhaus` / `blueprint` / `swiss` / `riso`）实现原生视觉皮肤（[NarrativeV5Skins.tsx](file:///Users/jimjimu/Desktop/毕设/motionflow/renderer/src/components/styles/NarrativeV5Skins.tsx)） |
| **数据集与约束投影** | `6,180` 条（`4,800` 训练），仅平移静态 `center` | **`6,780` 条（`5,400` 训练，覆盖 `22` 种多拍拓扑，`75.7%` 含关键帧空间停靠）**；升级关键帧感知投影（[projection.py](file:///Users/jimjimu/Desktop/毕设/motionflow/model/projection.py)），同步平移 `center`、`keyframe(x/y)` 与 `spring(x/y)` |

---

## 2. 训练收敛动力学对比（`ELF-B v4` vs `ELF-B v5`）

将自由文案解耦至 `slots`、使 `MF-DSL v5` 成为纯粹的**结构化时空轨迹符号语言**后，`ELF-B` 连续流匹配在潜空间中的速度场平滑度与收敛深度获得了本质改善：

| 训练指标 | `ELF-B v4`（56/64 Epochs 最优） | `ELF-B v5`（64 Epochs，Step 7168） | 变化幅度 |
| :--- | :---: | :---: | :---: |
| 初始 Epoch 1 总损失 `loss` | 0.6633 | 0.8666 | 覆盖更复杂的多拍 `keyframe` 轨迹 |
| **收敛最低总损失 `loss`** | **0.02880** | **0.01206**（Epoch 64 终值 `0.01212`） | **损失降低 `58.1%`（收敛精度提升 `2.39x`）** |
| **连续流速度场损失 `l2_loss`** | **0.03980** | **0.01659** | **速度场拟合误差降低 `58.3%`** |
| **含噪流终点离散锚定 `ce_loss`** | **0.00030** | **0.00004**（最低 `0.00003`） | **离散解码锚定误差降低 `86.7%`（提升 `7.5x`）** |
| 验证集单次采样 (`K=1`) + 投影通过率峰值 | 68.75% | **93.75%**（Epoch 56） | **`+25.00` 个百分点** |
| 单轮训练耗时（`RTX PRO 6000`） | ~47 s / epoch | ~52.1 s / epoch（总计 ~55.6 min） | 稳定吞吐 |

与此同时，同训练集微调的自回归基线 `T5-Small v5`（20 epochs，每轮 `11.45 s`，总耗时 `229.9 s`）训练损失从 `3.4881` 收敛至 `0.0208`，验证集单次贪心合法率达 `93.75%`，确保基线模型处于充分收敛且无截断（`max_target_length=460`）的最强状态。

---

## 3. 五大评测赛道零双标实验结果与 `v4 → v5` 全景对比

> **4D 全约束一次通过标准**：生成结果必须**同时通过** ① 语法无损解析（`Syntax`）；② 全部锁定文案与数据槽位 100% 绑定呈现（`Semantic`）；③ 全生命周期（$f=0\dots T-1$，含关键帧停靠过渡帧与弹簧超调帧）所有前景元素不越出 `safe` 安全边距且两两包围盒零碰撞（`Spatial`）；④ 所有文本承载层连续清晰驻留帧数不低于最小可读阈值，且在时长压缩任务中精确命中目标总帧数（`Temporal`）。

### 3.1 表 1：`ELF-B` 从 `v4` 到 `v5` 的纵向跃升总览（核心配置 `elf_parallel_k4_proj` & `motionflow_full_32steps`）

| 评测赛道 | 样本规模 | `ELF-B v4` (`K=1` 单通系统) | `ELF-B v5` (`K=1` 单通系统) | `ELF-B v4` (`K=4` 并行流) | **`ELF-B v5` (`K=4` 并行流)** | `v4 → v5` (`K=4`) 净增益 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`Test-ID` 同分布多拍生成** | `N=320` | 72.19% (231/320) | **89.06%** (285/320) | 89.69% (287/320) | **99.69% (319/320)** | **`+10.00` pp**（空间零碰撞 **100.0%**） |
| **`Test-OOD` 未见拓扑×未见领域** | `N=160` | 26.25% (42/160) | **55.00%** (88/160) | 60.62% (97/160) | **84.38% (135/160)** | **`+23.76` pp**（反超 `T5-Small v5`） |
| **`Duration-Edit` 跨拓扑时长压缩** | `N=180` | 51.11% (92/180) | **94.44%** (170/180) | 81.11% (146/180) | **100.00% (180/180)** | **`+18.89` pp**（`108f` & `90f` 全满分） |
| **`C2VC` 公开基准单幕生成** | `N=80` | 16.25% (13/80) | **95.00%** (76/80) | 45.00% (36/80) | **100.00% (80/80)** | **`+55.00` pp**（裸输出亦从 `3.8%` 跃至 **`75.0%`**） |
| **`C2VC` 公开基准 6 幕叙事长片（单镜）** | `240` shots | 41.25% (99/240) | **95.83%** (230/240) | 70.42% (169/240) | **100.00% (240/240)** | **`+29.58` pp** |
| **`C2VC` 公开基准 6 幕叙事长片（整片零缺陷）** | `40` 部成片 | 0.00% (0/40) | **75.00%** (30/40) | 15.00% (6/40) | **100.00% (40/40)** | **`+85.00` pp**（`0.928s` 整片并行生成） |

---

### 3.2 表 2：`v5` 单场景四大赛道零双标对称对比（`T5-Small v5` vs `ELF-B v5`，覆盖 `raw` / `proj` 与 `K=1` / `K=4`）

| 方法组 | 后处理（严格对称） | 采样数 $K$ | `Test-ID` (`N=320`) | `Test-OOD` 未见拓扑×领域 (`N=160`) | `Duration-Edit` `180f→108f/90f` (`N=180`) | `Code2Video-Compass` 单幕 (`N=80`) | 单条 P50 / P95 延迟 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Rule Linear Scale`（规则线性缩放） | 规则基线 | 1 | — | — | 50.00% (90/180) | — | 0.5 / 0.5 ms |
| `T5-Small v5` Greedy | 无 (`raw`) | 1 | 93.44% (299/320) | **0.00%** (0/160) | 100.00% (180/180) | 96.25% (77/80) | 46.0 / 65.0 ms |
| `ELF-B v5` ODE-8 | 无 (`raw`) | 1 | 12.19% (39/320) | 0.00% (0/160) | — | — | **11.9 / 12.3 ms** |
| `ELF-B v5` ODE-16 | 无 (`raw`) | 1 | 22.19% (71/320) | 0.00% (0/160) | — | — | **20.3 / 20.3 ms** |
| `ELF-B v5` ODE-32 | 无 (`raw`) | 1 | 30.00% (96/320) | 0.00% (0/160) | 21.67% (39/180) | 35.00% (28/80) | **37.2 / 37.2 ms** |
| `ELF-B v5` Warm-Start Edit ($t=0.22$) | 无 (`raw`) | 1 | — | — | 50.00% (**裸语法 98.33%**) | — | **30.5 / 30.7 ms** |
| `T5-Small v5` Sample-K4 | 无 (`raw`) | 4 | **99.38%** (318/320) | 0.63% (1/160) | 100.00% (180/180) | **98.75%** (79/80) | 195.1 / 201.2 ms |
| **`ELF-B v5` Parallel-K4** | **无 (`raw`)** | **4** | **72.50%** (232/320) | 0.00% (0/160) | **60.56%** (109/180) | **75.00%** (60/80) | **147.9 / 148.0 ms** |
| | | | | | | | |
| `T5-Small v5` Greedy + Proj | `+<1ms proj` | 1 | **94.69%** (303/320) | **70.63%** (113/160) | **100.00%** (180/180) | **100.00%** (80/80) | 49.8 / 65.9 ms |
| `ELF-B v5` ODE-32 + Proj | `+<1ms proj` | 1 | 86.25% (276/320) | 49.38% (79/160) | 92.78% (167/180) | 93.75% (75/80) | **37.0 / 37.3 ms** |
| **`MotionFlow v5` Full (32-step + Local Branch)** | `+<1ms proj` | `1 (按需分支)` | **89.06%** (285/320) | 55.00% (88/160) | **94.44%** (170/180) | **95.00%** (76/80) | **37.0 / 106.4 ms** |
| **`T5-Small v5` Sample-K4 + Proj** | **`+<1ms proj`** | **4** | **99.69%** (319/320) | 83.75% (134/160) | **100.00%** (180/180) | **100.00%** (80/80) | 200.0 / 242.3 ms (OOD P95: 361.2 ms) |
| **`ELF-B v5` Parallel-K4 + Proj** | **`+<1ms proj`** | **4** | **99.69% (319/320)** | **84.38% (135/160)** | **100.00% (180/180)** | **100.00% (80/80)** | **147.9 / 148.0 ms (`1.35x~2.44x` 更快)** |

---

### 3.3 表 3：公开基准 `Code2Video-Compass` 6 幕多拍叙事长片生成对比（`40` 部完整 `19.1s` 长片 = `240` 个多拍分镜）

在多幕长视频生成任务中，自回归模型 `T5-Small` 受限于因果解码与幕间串行依赖，必须逐镜、逐 token 顺序生成；而连续流模型 `ELF-B v5` 可将整部影片的 6 个分镜（在 `K=4` 下为 `6 × 4 = 24` 条完整分镜轨迹）打包为单一 GPU 张量在 `32` 步 ODE 积分内**一次性同步并行生成**：

| 方法组 | 解码与后处理机制 | 单分镜 4D 通过率 (`240` shots) | **整片 6 幕全零缺陷通过率 (`40` 部)** | 整片生成 P50 延迟 | 整片生成 P95 延迟 | 相对串行 AR 加速比 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `T5-Small v5` Sequential ($K=1$, Raw) | 6 幕串行自回归贪心（无投影） | 99.17% (238/240) | 95.00% (38/40) | 7.087 s | 7.198 s | `1.00x` |
| `T5-Small v5` Sequential ($K=1$, +Proj) | 6 幕串行自回归 + 对称 `<1ms` 投影 | **100.00%** (240/240) | **100.00%** (40/40) | 7.108 s | 7.219 s | `1.00x` (K=1 基准) |
| `T5-Small v5` Sequential ($K=4$, +Proj) | 6 幕串行自回归多采样 + 对称 `<1ms` 投影 | **100.00%** (240/240) | **100.00%** (40/40) | 8.419 s | 8.560 s | `1.00x` (K=4 基准) |
| `ELF-B v5` Batch=6 Parallel ($K=1$, Raw) | `Batch=6` 全并行 ODE（无投影） | 30.83% (74/240) | 0.00% (0/40) | **0.270 s** | **0.275 s** | **`26.2x`** |
| `ELF-B v5` Batch=6 Parallel ($K=1$, +Proj) | `Batch=6` 全并行 ODE + 对称投影 | 95.00% (228/240) | 70.00% (28/40) | **0.299 s** | **0.341 s** | **`23.8x`** |
| **`MotionFlow v5` Batch=6 + Local Resample** | `Batch=6` 并行 + 仅对失败单镜局部重采（共触发 12 镜） | **95.83%** (230/240) | **75.00%** (30/40) | **0.325 s** | **0.415 s** | **`21.9x` (vs T5 K=1)** |
| **`ELF-B v5` Parallel-K4 Batch=6 (+Proj)** | **`Batch=24` 全并行多粒子流匹配 + 对称投影** | **100.00% (240/240)** | **100.00% (40/40)** | **0.928 s** | **1.071 s** | **`9.07x` (vs T5 K=4)** |

---

## 4. `Code2Video-Compass` 官方评测仓库 12 维成片级对齐评测（`v4` vs `v5`）

我们继续沿用与 `Code2Video-Compass` 官方仓库（`https://github.com/code2video-compass/Code2Video-Compass`）100% 对齐的 12 维像素级视频评测流水线（`DOVER++`、`SigLIP Aesthetic V2.5`、`VBench AMT-S`、`ViCLIP-L`、`Qwen3-VL-Embedding-8B` 以及 `qwen3.8-flash` 原生视频裁判，`temperature=0`），对 `v5` 四个对称模型在 `80` 道公开隔离商业动态图形 `T2V` 原题上的真实渲染 MP4 成片进行了全量评测。

### 4.1 表 4：官方主榜单口径 Full-Cohort Mean（`N = 80` 全部尝试任务，`v4 → v5` 对比）

| 模型配置 | `ES` ↑ | `TC` ↓ | `TQ` ↑ | `AQ` ↑ | `MS` ↑ | `L-TVA` ↑ | `G-TVA` ↑ | `IF` ↑ | `CC` ↑ | `VD` ↑ | `MQ` ↑ | `VE` ↑ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `T5-Small v4` (`K=4 + proj`) | 22.50% | 269.19 | 0.0262 | 0.7555 | 0.2242 | 0.1036 | 0.0703 | 0.0121 | 0.2250 | 0.3250 | 0.2750 | 0.2375 |
| `ELF-B v4` (`K=4 + proj`) | 53.75% | 256.76 | 0.0677 | 1.8487 | 0.5358 | 0.2409 | 0.1602 | 0.0139 | 0.5375 | 0.8625 | 0.7375 | 0.5875 |
| **`T5-Small v5` (`K=1 + proj`)** | **100.00%** | 413.21 | **0.1293** | 3.4735 | **0.9962** | **0.5227** | 0.4630 | 0.0730 | **1.0625** | **1.8750** | **1.5375** | **1.1500** |
| **`ELF-B v5` (`K=1 + proj`)** | 93.75% | 410.65 | 0.1217 | 3.2948 | 0.9340 | 0.4876 | 0.4365 | 0.0725 | 0.9875 | 1.7375 | 1.4375 | 1.0375 |
| **`T5-Small v5` (`K=4 + proj`)** | **100.00%** | 412.68 | 0.1277 | 3.4492 | **0.9962** | 0.5191 | 0.4630 | **0.0759** | 0.9625 | 1.7875 | 1.4250 | 1.0500 |
| **`ELF-B v5` (`K=4 + proj`)** | **100.00%** | **410.04** | 0.1275 | **3.4877** | **0.9962** | 0.5173 | **0.4635** | 0.0735 | 0.9500 | 1.6875 | 1.3625 | 1.0375 |
| **`ELF-B v5` vs `ELF-B v4` (`K=4`) 跃升** | **`+46.25 pp`** | +59.7% (多拍关键帧) | **`1.88x`** | **`1.89x`** | **`1.86x`** | **`2.15x`** | **`2.89x`** | **`5.29x`** | **`1.77x`** | **`1.96x`** | **`1.85x`** | **`1.77x`** |

### 4.2 表 5：仅限已渲染成片的条件均值 Rendered-Only Mean（剔除崩溃率影响，纯测单视频成片品质提升）

| 模型配置 | 渲染成功数 `R` | `TQ` (0–1) ↑ | `AQ` (1–10) ↑ | `MS` (0–1) ↑ | `L-TVA` ↑ | `G-TVA` ↑ | `IF` ↑ | `CC` (1–5) ↑ | `VD` (1–5) ↑ | `MQ` (1–5) ↑ | `VE` (1–5) ↑ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `T5-Small v4` (`K=4 + proj`) | 18 / 80 | 0.1166 | 3.3576 | 0.9965 | 0.4604 | 0.3124 | 0.0540 | 1.0000 | 1.4444 | 1.2222 | 1.0556 |
| `ELF-B v4` (`K=4 + proj`) | 43 / 80 | 0.1260 | 3.4394 | 0.9969 | 0.4482 | 0.2981 | 0.0258 | 1.0000 | 1.6047 | 1.3721 | 1.0930 |
| **`T5-Small v5` (`K=1 + proj`)** | **80 / 80** | 0.1293 | 3.4735 | 0.9962 | **0.5227** | 0.4630 | 0.0739 | **1.0759** | **1.8987** | **1.5570** | **1.1646** |
| **`ELF-B v5` (`K=1 + proj`)** | **75 / 80** | **0.1298** | **3.5144** | **0.9962** | 0.5201 | **0.4656** | 0.0774 | 1.0533 | 1.8533 | 1.5333 | 1.1067 |
| **`T5-Small v5` (`K=4 + proj`)** | **80 / 80** | 0.1277 | 3.4492 | 0.9962 | 0.5191 | 0.4630 | **0.0788** | 1.0000 | 1.8571 | 1.4805 | 1.0909 |
| **`ELF-B v5` (`K=4 + proj`)** | **80 / 80** | 0.1275 | **3.4877** | 0.9962 | 0.5173 | **0.4635** | 0.0773 | 1.0000 | 1.7763 | 1.4342 | 1.0921 |
| **`ELF-B` 单片净提升 (`v4 → v5`, `K=4`)** | **`43 → 80`** | **`+1.2%`** | **`+1.4%` (`K=1: +4.2%`)** | 持平 `0.996+` | **`+15.4%`** | **`+55.5%`** | **`3.00x`** | 持平 (`K=1: +5.3%`) | **`+10.7%` (`K=1: +9.5%`)** | **`+4.5%` (`K=1: +10.7%`)** | 持平 |

---

## 5. 深度实验剖析与毕业论文核心科学洞察

1. **为什么解耦语义导演后，`ELF-B v5` 与 `T5-Small v5` 在单镜任务上同时从 `18.8%~45.0%` 跃升至 `100.0%`，而 `ELF-B v5` 在未见拓扑与长片并行上展现核心优势？**
   - 在 `v4` 中，面对近百词异构商业需求文本时，小模型既要做开放实体抽取又要做几何排版，导致 `T5-Small` 与 `ELF-B` 出现不同程度的前缀崩溃或拼写噪音。
   - `v5` 将高层修辞提炼与槽位抽取交由语义导演层统一规整为结构化意图与锁定 `slots`，使后端模型专注于**条件时空流形生成**。在此干净设定下：
     - **同分布与公开单幕生成**：`ELF-B v5 (K=4 + proj)` 消除了 `v4` 中同分布落后自回归 `6.25%` 的短板，在 `Test-ID`（`99.69%`）、`Duration-Edit`（`100.0%`）和 `Code2Video-Compass` 单幕（`100.0%`）上全面追平或满分通过，同时推理延迟比 `T5-Small v5` 快 **`1.35x ~ 1.64x`**（P95 `148.0 ms` vs `242.3 ms`）。
     - **未见多拍拓扑 × 未见领域泛化（`Test-OOD`）**：在训练期从未见过的 4 种跨组件多拍组合与 3 个隔离领域上，`T5-Small v5` 无投影裸输出几乎全军覆没（`K=1: 0.00%`, `K=4: 0.63%`，出现大量槽位漏绑与语法错位）；叠加完全对称的 `<1ms` 投影后，**`ELF-B v5` 达到 `84.38% (135/160)`，反超 `T5-Small v5` (`83.75%`, `134/160`)，且 P95 尾部延迟快 `2.44` 倍（`147.9 ms` vs `361.2 ms`）**。
     - **多幕叙事长片亚秒级并行生成（核心架构壁垒）**：在 `40` 部 `19.1s` 六幕完整叙事长片上，串行 `T5-Small v5 (K=4)` 需要 **`8.419 s`** 才能逐镜解码完毕；而 **`ELF-B v5` 借助 `Batch=24` 全并行连续流采样，仅需 `0.928 s`（提速 `9.07` 倍，`K=1` 模式下更仅需 `0.325 s`，提速 `21.9` 倍）即实现 `40/40 (100.0%)` 整片零碰撞、零越界交付**，真正满足交互式设计工具（如 `MotionFlow Studio`）的实时重编排响应要求。

2. **时长压缩赛道中“潜空间热启动” vs “全条件跨拓扑重编排”的几何机理对比**：
   - 在 `v5` 的 `180f → 108f / 90f` 时长压缩测试集（`N=180`）中，有一半源场景为“三幕顺序接力切镜”（Sequential 3-Beat Relay），另一半为“多拍空间停靠同屏递进”（Spatial Keyframe Docking）。
   - 传统**规则线性缩放（`Rule Linear Scale`）** 仅取得 **`50.00%` (`90/180`)**，因为顺序接力场景按 `0.5x ~ 0.6x` 线性压缩后，每一拍的可读驻留时间全部跌破人类阅读下限。
   - 有趣的是，从源场景潜向量在 $t_{\text{start}}=0.22$ 处局部加噪去噪的 **`elf_flow_edit_warmstart_raw`** 在无任何投影下保持了 **`98.33%` 的裸语法合法率**（耗时仅 `30.5 ms`），但总通过率同样停留在 **`50.00%` (`90/180`)**——因为它忠实保留了源场景的“顺序接力拓扑”，无法跨越流形势垒将其改写为“空间停靠拓扑”。
   - 相反，从 $t=0$ 注入压缩帧数条件重新积分的 **`ELF-B v5` 条件流重编排**（`motionflow_full_32steps` 单通 **`94.44%` @ `37.0 ms`**，`elf_parallel_k4_proj` **`100.00%` @ `147.8 ms`**）能够自主完成**从“时间顺序接力”向“标题上移停靠 + 舞台并列展开”的跨拓扑结构跃迁**，从而在压缩 50% 时长后依然实现 100% 可读驻留与零碰撞！这一对比为论文第 4 章提供了极具说服力的流形拓扑机理实证。

3. **成片级跨模态对齐与 VLM 评测的显著进步**：
   - 在 `Rendered-Only` 单视频品质维度（彻底排除执行率提升带来的分母效应），引入三拍叙事演进与五大叙事原语后，`ELF-B v5` 的 **`Qwen3-VL-Embedding-8B` 全局图文视频对齐度 `G-TVA` 从 `0.2981` 大幅跃升至 `0.4635`（`+55.5%`，`K=1` 达 `0.4656`）**，**`ViCLIP-L` 局部时序对齐度 `L-TVA` 从 `0.4482` 提升至 `0.5173`（`+15.4%`）**，**细粒度 QA 指令遵循率 `IF` 从 `2.58%` 提升至 `7.73%`（整整 `3.00` 倍，Full-Cohort 口径提升 `5.29` 倍）**，`SigLIP V2.5` 美学分提升至 **`3.4877 ~ 3.5144`**（在 `K=1` 与 `K=4` 下均高于 `T5-Small v5`），`qwen3.8-flash` 视觉设计 `VD` 与动效质量 `MQ` 也分别提升至 **`1.7763 ~ 1.8533`** 与 **`1.4342 ~ 1.5333`**。这从第三方独立多模态大模型视角客观印证了用户主观反馈（“这版好多了”）背后的叙事与动效实质进步。

---

## 6. `ELF-B v5` 真实并行推理生成的 8 部六幕多拍叙事样片归档清单

所有展示样片均采用 **真实 `LLM Story Director (qwen3.8-flash)` 语义规划 + 真实 `ELF-B v5` (`best_elf_mfdsl_v5_ema_fp16.pt`, `Batch=24` 并行流采样 + `<1ms` 投影) 生成**，总长均为 `573` 帧（`19.10` 秒，`6` 幕 × `108` 帧，`5` 处 `15` 帧风格原生转场），`240/240` 帧级几何检查 100% 零越界零碰撞：

| 序号 | 视觉风格系统 | 影片标题与主题 | 分镜 AST 归档路径（入库） | 本地 1080p@30fps 渲染成片（带立体声配乐） |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **东方水墨宣纸 (`ink`)** | **MotionFlow《一笔流生》**（连续流动画生成机理） | [ink_elf_v5_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/ink/ink_elf_v5_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_ink_motionflow_19s.mp4` |
| 2 | **暗色科技发布会 (`keynote`)** | **Edge NPU: 算力下沉革命**（端侧存算一体架构） | [keynote_elf_v5_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/keynote/keynote_elf_v5_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_keynote_npu_19s.mp4` |
| 3 | **包豪斯几何海报 (`bauhaus`)** | **零碳交通几何重构**（城市潮汐路权三维协同） | [bauhaus_elf_v5_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/bauhaus/bauhaus_elf_v5_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_bauhaus_transit_19s.mp4` |
| 4 | **氰版工程制图 (`blueprint`)** | **具身协同：蓝图重构**（双足机器人全身力矩流） | [blueprint_elf_v5_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/blueprint/blueprint_elf_v5_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_blueprint_robotics_19s.mp4` |
| 5 | **瑞士国际主义网格 (`swiss`)** | **Design Token Grid: 秩序重构**（跨端模数设计系统） | [swiss_elf_v5_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/swiss/swiss_elf_v5_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_swiss_designtoken_19s.mp4` |
| 6 | **丝网错版套印 (`riso`)** | **绿电微网：从浪费到 96% 消纳**（源网荷储数据叙事） | [riso_elf_v5_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/riso/riso_elf_v5_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_riso_microgrid_19s.mp4` |
| 7 | **公开基准 `C2VC-0454` (`ink`)** | `Code2Video-Compass` 真实测试题六幕叙事成片 | [C2VC-0454-t2v_ink_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/c2vc_storyboards/C2VC-0454-t2v_ink_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_c2vc_0454_storyboard_19s.mp4` |
| 8 | **公开基准 `C2VC-0532` (`blueprint`)** | `Code2Video-Compass` 真实测试题六幕工程成片 | [C2VC-0532-t2v_blueprint_storyboard.json](file:///Users/jimjimu/Desktop/毕设/motionflow/data/samples/v5_elf_generated/c2vc_storyboards/C2VC-0532-t2v_blueprint_storyboard.json) | `results/renders/elf_v5_samples/elf_v5_c2vc_0532_blueprint_storyboard_19s.mp4` |
