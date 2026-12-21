# `renderer/` — Remotion 确定性组件渲染引擎

本模块将通过 `dsl/` 校验的合法场景结构确定性映射为 Remotion 组件（`Sequence`、`spring`、`interpolate`），支持：
- 固定帧率（默认 `30 fps`）与画幅（默认 `1920x1080`）的逐帧确定性渲染；
- 导出组件逐帧几何包围盒（AABB）供验证器与冲突帧可视化核对；
- 为 `studio/` 提供实时 `<Player />` 预览组件。
