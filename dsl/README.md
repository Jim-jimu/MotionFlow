# `dsl/` — `MF-DSL v0.1` 双向解析与时空约束验证器

依据 `google-t5/t5-small` 分词器实测报告定制的**内外双表示**核心层：
- **模型侧（`MF-DSL v0.1`）**：单行分号分隔键值语法，仅使用 T5 100% 安全 ASCII 字符集（零 `{}`、`<>`、`\n` 依赖，往返 `<unk> = 0`）。
- **工程侧（`SceneSpec` JSON AST）**：结构化对象，直接驱动验证器、Remotion 渲染器与前端工作台。

## 核心文件

- `schema.py`：`SceneSpec`、`LayerSpec`、`SpringSpec`、`KeyframeSpec`、`ChecksSpec` 标准 AST。
- `parser.py`：`format_mfdsl()` / `parse_mfdsl()` 双向无损转换与 `assert_t5_safe()` 词表安全断言。
- `kinematics.py`：解析式阻尼弹簧振子（含欠阻尼过冲计算）、分段线性关键帧、中英字宽自适应包围盒（AABB）逐帧求解，以及按比例缩放规则基线 `scale_scene_duration()`。
- `validator.py`：覆盖 `syntax`、`semantic`（必选文案槽位保留）、`temporal`（帧越界、最短稳定可读帧数）、`spatial`（安全区越界、逐帧禁止遮挡碰撞）四类硬约束检验。
- `cli.py`：命令行转换、校验与时长缩放工具。

## 常用命令

```bash
# 运行全部正反例与往返单元测试
python3 -m unittest discover -s dsl/tests -v

# Scene JSON -> MF-DSL v0.1
python3 -m dsl.cli to-dsl data/samples/city_commute_draft.json

# 校验场景硬约束
python3 -m dsl.cli validate data/samples/city_commute_draft.json

# 运行规则比例缩放基线（如 6s 180帧 -> 4s 120帧）并自动校验
python3 -m dsl.cli scale data/samples/city_commute_draft.json --frames 120
```
