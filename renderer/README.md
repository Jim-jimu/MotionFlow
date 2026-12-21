# `renderer/` — Remotion 4 确定性 MG 动画渲染器

与 `dsl/kinematics.py` 1:1 物理对齐的 TypeScript + Remotion 渲染引擎，确保 Python 验证器计算的每一帧包围盒与实际渲染像素严格一致。

## 已实现组件（`src/components/`）

- `SkylineLayer`：多景深几何城市天际线与高架轨道桥面
- `TrainLayer`：流线型动车组与速度拖尾光效
- `TextLayer`：槽位解耦绑定的高精度居中标题排版（支持中英文）
- `RectLayer` / `BadgeLayer` / `LineLayer`：卡片、胶囊标签与几何分割线
- `MotionFlowCanvas`：确定性主画布，内置可选 `showDebugOverlay`（5% 安全区虚线框、逐层实时 AABB 包围盒、碰撞帧高亮与 HUD 状态栏）

## 常用命令

```bash
# 启动交互预览 Studio
cd renderer && npm run studio

# 通过顶层端到端脚本从 MF-DSL 校验并渲染单帧或成片
python3 scripts/render_mfdsl.py data/samples/city_commute_6s.mfdsl \
  --slots '{"t1":"MOVE WITH THE CITY"}' \
  --still 90 --debug --out results/renders/city_f090_debug.png

python3 scripts/render_mfdsl.py data/samples/city_commute_draft.json \
  --out results/renders/city_commute_6s.mp4
```
