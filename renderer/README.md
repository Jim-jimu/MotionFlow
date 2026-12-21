# `renderer/` — Remotion 4 确定性 MG 动画渲染器

与 `dsl/kinematics.py` 1:1 物理对齐的 TypeScript + Remotion 渲染引擎，集成 `@remotion/shapes` 与 `lucide-react` 矢量生态，确保 Python 验证器计算的每一帧包围盒与实际渲染像素严格一致。

## 已实现 10 类确定性组件（`src/components/`）

1. `SkylineLayer` (`kind=skyline`)：多景深几何城市天际线与高架轨道桥面
2. `TrainLayer` (`kind=train`)：流线型动车组与速度拖尾光效
3. `TextLayer` (`kind=text`)：槽位解耦绑定的高精度居中标题排版（支持中英文）
4. `BadgeLayer` (`kind=badge`)：支持可选前置 Lucide 图标的胶囊标签
5. `IconLayer` (`kind=icon`)：基于 `lucide-react`（24 类常用工业设计/科技图标）+ `@remotion/shapes`（`hex` 六边形、`circle`、`ring`、`rounded` 几何底座）的矢量图标层
6. `MetricLayer` (`kind=metric`)：发布会 Bento 风格核心指标大数字卡（主数字 `slot` + 单位说明 `sub_slot` + 图标 + 确定性动态容量条 `val`）
7. `ChartLayer` (`kind=chart`)：科普/汇报风错峰生长动态柱状图（支持 `data=v1,v2,...` 峰值高亮与标题/增量胶囊）
8. `ProgressRingLayer` (`kind=ring`)：基于 `@remotion/shapes` `makePie` 的环形进度仪表盘（支持 `val=0..100` 动态弧线）
9. `RectLayer` (`kind=rect`)：几何背景卡片
10. `LineLayer` (`kind=line`)：几何分割装饰线

## 标准模板与渲染示例

```bash
# 1. 城市通行模板（Urban Mobility MG）
python3 scripts/render_mfdsl.py data/samples/city_commute_draft.json \
  --out results/renders/city_commute_6s.mp4

# 2. 48h 电池续航产品发布模板（Product Keynote MG）
python3 scripts/render_mfdsl.py data/samples/battery_launch_6s.json \
  --out results/renders/battery_launch_6s.mp4

# 3. 数智未来数据可视化模板（中英双语槽位 + 动态图表 MG）
python3 scripts/render_mfdsl.py data/samples/ai_data_story_6s.json \
  --out results/renders/ai_data_story_6s.mp4
```
