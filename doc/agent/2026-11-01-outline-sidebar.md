# 大纲重构：LineSidebar × BranchedMenu 融合（2026-11-01）

> 范围：`apps/web/src/components/OutlineSidebar.vue`（新建）、`apps/web/src/views/ArticleView.vue`。

## 融合思路

用户给了 Vue Bits 的 LineSidebar 与 BranchedMenu，要求融合后重构文章右侧大纲。两者都依赖 Tailwind，BranchedMenu 还依赖 `@hugeicons/*`；本项目没有 Tailwind，大纲也不需要图标，因此没有直接安装依赖，而是把两者的核心视觉合成一个独立组件：

- **来自 LineSidebar**：零填充编号、左侧标记线、鼠标接近时的水平位移与颜色混合、平滑过渡。
- **来自 BranchedMenu**：左侧树干 + 每个条目的横向分支线，按标题层级缩进。
- **来自原大纲**：滚动时当前标题高亮、整体 translateY 让当前项居中、点击平滑滚动到标题。

## 组件接口

```ts
<OutlineSidebar
  :items="tocItems"        // { level, text, el }[]
  :active-index="activeToc"
  :proximity-radius="96"
  :max-shift="8"
  @select="onOutlineSelect"
/>
```

- 组件内部负责 pointermove 计算每个条目的接近度（smoothstep），通过 `--effect` 驱动 `color-mix` 与 `translateX`。
- 组件内部接管了原来 `updateTocShift` 的居中平移逻辑（监听 activeIndex / items 变化）。
- 点击只 emit 索引，父级 `onOutlineSelect` 调 `jumpToHeading`，滚动与高亮逻辑保持原样。

## ArticleView 改动

- 移除 `tocNavRef`、`tocShift`、`updateTocShift`、`watch(activeToc, ...)` 以及原来的 `<nav class="toc-nav">` 标记。
- 改为 `<OutlineSidebar ... />`，保留 `toc-panel` 与「本页大纲」标题。
- 原有的滚动高亮、MutationObserver 重新扫描标题、点击跳转均未改动。

## 验证

- `pnpm --filter @ccs/web typecheck` / `build` 通过。
- 浏览器截图：树干与分支线、编号、接近时变蓝并右移均生效；点击条目会触发滚动与 active 设置。
- 测试文章很短、当前滚动位置没有标题落在探针上方，因此截图里没有持续的高亮项；正常长文滚动时会显示强调色高亮。

## 备注

文档中心右侧的大纲仍是旧标记，后续可以直接复用 `OutlineSidebar`。


## 简化（同日）

按用户要求去掉视觉装饰：

- 移除所有横线标记（`.ol-marker`）与左侧树干/分支线（`.outline::before`）。
- 移除 01/02… 编号（`.ol-index` 与 `pad()`）。
- 保留：层级缩进、鼠标接近的颜色混合与水平位移、active 高亮、居中平移、点击跳转。
- 实测 DOM 中 `.ol-marker` 与 `.ol-index` 数量均为 0。
