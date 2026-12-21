# Colab 算力与 ELF 分词器排雷探针报告（2026-12-21）

- **探针脚本**：[probe_elf_and_tokenizer.py](../../remote/probes/probe_elf_and_tokenizer.py)
- **原始输出**：[2026-12-21_elf_tokenizer_probe.json](./2026-12-21_elf_tokenizer_probe.json)
- **执行方式**：`colab run --gpu T4`（用完即焚模式，总耗时 `33s`，实测消耗 `< 0.01` Compute Units，执行后实例已自动销毁归零）

---

## 1. Colab 运行时硬件实测

| 项目 | 实测值 | 结论 |
| :--- | :--- | :--- |
| GPU 型号 | `NVIDIA Tesla T4` (`14.56 GB` VRAM, Compute Capability `7.5`) | 单卡即可轻松容纳 `ELF-B` (105M) 微调与 `Qwen3.5-9B` 量化/半精度推理；更大批量或 `27B` 基线可切换 `--gpu L4` / `A100` |
| 软件栈 | Python `3.13.18`, PyTorch `2.14.1+cu130`, Transformers `5.24.1` | 开箱即用，无需重装底层 CUDA / PyTorch |
| 临时磁盘 | `/content` 可用 `235.57 GB` | 临时缓存空间充裕，但随实例销毁清零，产出须回传本地或 HuggingFace / Google Drive |

---

## 2. `lillian039/ELF` 官方仓库与可用权重核查

官方仓库共有 3 个核心分支，**PyTorch 预训练权重已全部开源在 Hugging Face `embedded-language-flows` 组织下**（支持 `--checkpoint_path` 自动拉取）：

| 分支 | Commit / 日期 | 核心内容 | 可直接复用的官方 PyTorch 权重 |
| :--- | :--- | :--- | :--- |
| `pytorch_elf` | `b29d883` (2026-05-18) | 官方 PyTorch 完整训练、无条件/条件采样与评测实现 | • `embedded-language-flows/ELF-B-owt-torch` (105M, 无条件)<br>• `embedded-language-flows/ELF-B-xsum-torch` (105M, 条件摘要)<br>• `embedded-language-flows/ELF-B-de-en-torch` (105M, 条件翻译)<br>• `ELF-M-owt-torch` (342M) / `ELF-L-owt-torch` (652M) |
| `distillation` | `346f00b` (2026-06-26) | PyTorch 渐进蒸馏（Progressive Distillation，4–8 步少步生成） | • `embedded-language-flows/ELF-B-PD-owt-torch` (105M, 少步蒸馏学生模型) |
| `main` | `5ad6bbb` (2026-11-04) | 官方 JAX/TPU 原版实现（11 月新增了 GSM8K 推理与 `code_utils.py`） | 同组织下 JAX 版本权重 |

- **确认分词器与编码器**：所有已发布权重均绑定冻结的 `google-t5/t5-small`（词表大小 `32100`，最大序列长度 `512`，`<unk>` ID 为 `2`）。
- **条件生成机制**：现成支持 Prefix Conditioning（条件前缀保持干净嵌入，目标区间从高斯噪声沿速度场演化并在末端离散解码，默认条件采样为 `64-step ODE, CFG=2, SC-CFG=1`）。

---

## 3. 候选 DSL 分词器往返测试（关键排雷结论）

使用 ELF 真实分词器 `google-t5/t5-small` 对同一“6 秒城市通行（3 图层）”场景及“复杂 7 图层含弹簧与关键帧”场景进行 `encode -> decode` 往返实测：

### 3.1 字符级暗坑表

| 测试项 | 输入示例 | `<unk>` 数量 | 精确还原 (`exact_match`) | 现象与原因 |
| :--- | :--- | :---: | :---: | :--- |
| 花括号 `{}` | `{"a": 1}` | **2** | ❌ | `{` 与 `}` 不在 T5 词表中，解码后直接消失变成 `"a": 1` |
| 尖括号 JSX | `<Text id="t1" size={72} />` | **3** | ❌ | `<`、`{`、`}` 全部丢失，变成 `Text id="t1" size=72 />` |
| 中文文案 | `数智未来 城市通行` | **2** | ❌ | 整段中文变成 `<unk>`，解码后仅剩空格 |
| 换行符 `\n` | `line1\nline2` | 0 | ❌ | SentencePiece 空白归一化将 `\n` 折叠为空格 `line1 line2` |
| 方括号 / 圆括号 | `show=[18, 180]` / `(show 18 180)` | **0** | ✅ | 100% 原样还原 |
| 分号 / 颜色 / 负浮点数 | `color=#081F47 move=-0.18,0.75:1.18,0.75;` | **0** | ✅ | 100% 原样还原 |
| 英文与数字单位 | `MOVE WITH THE CITY` / `48h BATTERY LIFE` | **0** | ✅ | 100% 原样还原 |

### 3.2 候选场景 DSL 对比表（3 图层“城市通行”基准）

| 候选表示方案 | 字符长度 | Token 数 | `<unk>` 数 | 往返精确还原 | 结论 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **JSON 压缩版** (`json_minified`) | 510 | 303 | **11** | ❌ 结构损毁 | 花括号全丢，无法解析，Token 偏长 |
| **JSON 格式化版** (`json_pretty`) | 1062 | 334 | **12** | ❌ 结构损毁 | 花括号与换行全丢 |
| **受限 JSX 版** (`jsx_restricted`，选题 PPT 方案) | 534 | 300 | **42** | ❌ 严重损毁 | `<` 与 `{}` 产生 42 个 `<unk>`，不可直接用于原生 ELF |
| **换行键值 DSL** (`mfdsl_newline_kv`) | 344 | 141 | 0 | ❌ 换行丢失 | 无 `<unk>`，但 `\n` 被折叠为空格导致语句粘连 |
| **分号键值 DSL (`mfdsl_semicolon_kv`)** | **350** | **147** | **0** | **✅ 100% 精确还原** | **最优方案：Token 压缩 51%，零未知符，天然免疫换行折叠** |
| **圆括号 S-表达式 (`sexpr_paren`)** | 374 | 158 | 0 | ✅ 100% 精确还原 | 备选方案：同样零损耗，可读性略逊于 `key=value` |

*(注：在包含 7 个图层 + 2 组 Spring + Keyframe + 4 对防遮挡规则的高复杂度压力场景下，`mfdsl_semicolon_kv` 为 `405` tokens，仍在 `t5-small` 的 `512` 上限之内；常规 3–5 图层单场景正好落在 `140–280` tokens 黄金区间。)*

---

## 4. 对项目架构与毕业论文的直接指导

1. **正式敲定 `MF-DSL v0.1` 采用“分号分隔键值语法（`mfdsl_semicolon_kv`）”**：
   - 仅使用 T5 100% 安全字符集（ASCII 字母数字、`=`、`;`、`,`、`.`、`:`、`-`、`#`、`[`、`]`）；
   - 本地解析器支持双向无损转换：`MF-DSL <-> 标准 Scene JSON AST <-> Remotion 组件树`（即模型生成紧凑 `MF-DSL`，本地解析成结构化 JSON 供验证器、Remotion 和前端工作台使用，兼顾模型零 `<unk>` 与前端开发便利性）。
2. **实证支撑“文案槽位解耦（Slot Binding）”的必要性**：
   - 探针证实 `t5-small` 会将中文直接编码为 `<unk>`；因此将中文/必选文案放在外部槽位字典（如 `slots: {"t1": "数智未来"}`），模型仅在 DSL 中生成 `slot=t1`，不仅防止篡改，而且是跨语言复用 ELF 英文预训练底座的必要设计（可直接写入毕业论文第三章作为实验依据）。
3. **条件微调底座优选 `ELF-B-xsum-torch` / `ELF-B-owt-torch` (`pytorch_elf` 分支)**：
   - 直接基于官方 PyTorch 105M 权重做条件适配，无需碰 JAX/TPU 环境；后期甚至可直接复用 `distillation` 分支讨论少步采样扩展。
