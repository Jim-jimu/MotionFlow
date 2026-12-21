# MotionFlow

**基于流匹配的连续扩散文本生成方法研究 —— 面向时空约束的组件化 MG 动画生成**

本仓库采用 **本地 MacBook Air（主控 / 验证 / 渲染 / 界面） + Google Colab（无状态 GPU 算力弹药库）** 的双端协作架构。所有代码、数据集与实验结果均以本地 Git 仓库（及云端权重仓库）为唯一真相源，Colab 实例随用随开、跑完即焚。

## 目录结构

```text
motionflow/
├── dsl/                # MotionFlow 紧凑场景 DSL 规范、解析器与逐帧时空约束验证器
├── renderer/           # 基于 Remotion 的确定性 MG 动画组件库与包围盒导轨
├── studio/             # MotionFlow Studio 交互原型工作台（支持双时间轴冲突对比）
├── remote/             # 投递至 Google Colab GPU 执行的无状态脚本
│   ├── colab_bootstrap.py   # 空白 Colab VM 环境自检与幂等初始化工具
│   └── probes/              # 算力、模型权重与分词器排雷探针
├── data/               # 场景样本、合成配对数据集（如 6s -> 4s 时长编辑对）
└── results/            # 从 Colab 拉回本地持久化的实验原始输出（JSON / JSONL / 报告）
```

## Mac + Colab 日常工作流速查

### 1. 纯本地开发（0 算力消耗）
DSL 解析、时空约束验证（语法 / 5% 安全区 / 逐帧防遮挡 / 最短可读时长）、Remotion 渲染预览与数据合成均在本地运行。

### 2. 单次用完即焚任务（推荐用于探针与批量评测）
自动申请 GPU → 上传并执行本地脚本 → 标准输出落盘回本地 `results/` → **无论成功或报错均自动销毁 VM 停止计费**：

```bash
colab run --gpu T4 remote/probes/probe_elf_and_tokenizer.py > results/probes/latest_probe.json
colab usage   # 确认 Active assignments: 0 且 Usage rate: 0.00/hr
```

### 3. 交互调参 / 多轮微调会话（驻留内核）
当需要多次复用已加载进显存的模型时使用命名会话，**收工务必执行 `colab stop`**：

```bash
# 1. 启动命名 GPU 会话并初始化环境
colab new -s mf --gpu L4
colab exec -s mf -f remote/colab_bootstrap.py

# 2. 本地修改脚本后直接投递执行（内核状态与已加载模型跨调用保持）
colab exec -s mf -f remote/<your_script>.py

# 3. 拉回产物并立即释放机器（严禁空转过夜）
colab download -s mf /content/outputs/metrics.jsonl results/
colab stop -s mf
colab usage
```
