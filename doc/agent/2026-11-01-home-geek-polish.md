# 首页第四步：极客先锋感视觉强化（2026-11-01）

> 范围：`apps/web/src/style.css` + `apps/web/src/views/HomeView.vue`。
> 承接 [第三步的网格秩序](2026-11-01-home-grid-layout.md)，布局骨架不动，只做质感与对比度强化。

## 强调色

- 全站强调色收回到克莱因蓝：亮色 `#002FA7`，暗色同样走蓝色系。
- 暗色模式下 `#002FA7` 压在 `#0A0F1D` 上对比度不足，因此把同一色相提亮为 `#4C6FFF`（仍是唯一的强调色相，不引入第二种颜色）。
- 新增 `--accent-bright`（亮 `#5F80FF` / 暗 `#6F8BFF`），只用于压在 **78% 黑色遮罩** 上的 `/// HEADLINE` 和分类标签——直接用 `#002FA7` 会几乎看不见。

## 视觉细节

- **灰度滤镜**：`.hero-cover`、`.secondary-cover`、`.mini-cover`、`.recent-doc-cover img` 默认 `filter: grayscale(100%) contrast(1.1)`，`transition: filter 0.2s`；悬停对应卡片时恢复 `grayscale(0%) contrast(1)`。
- **Hero**：遮罩由 0.65 加深到 0.78；标题 `clamp(2.25rem, 4vw, 3rem)`（最大 48px）、`line-height: 1`、`font-weight: 900`。
- **折叠线**：`--border` 改为半透明（亮 `rgba(26,26,26,.09)` / 暗 `rgba(226,232,240,.10)`），所有分隔线变得若隐若现；导航底部仍用不透明的 `--rule-strong`。
- **模块标题**：`font-weight: 800`，`::before` 加终端提示符 `>`，颜色为强调色。
- **元信息**：右侧列表的分类标签、作者/时间，以及文章卡片、最近文档的作者/时间，统一为等宽 `12px` + `text-transform: uppercase`。
- **间距**：文章卡片图片与文字之间改为 12px。
- **更多 ->**：箭头包进 `.more-arrow`，hover 时 `translateX(2px)`，0.15s。
- **最近文档占位块**：无封面时不再渲染灰色 4:3 占位（原先会显示成一张含 "qwer" 的空卡片），同时去掉该条目的顶部边框，纯文字融入页面。

## 验证

```bash
pnpm --filter @ccs/web typecheck   # 通过
pnpm --filter @ccs/web build       # 通过
```

浏览器 1280×1000 截图：亮色、暗色、向下滚动后的分类区。灰度滤镜、蓝色强调、`>` 标题、无占位块的 `qwer` 条目均正常。

## 备注

- 悬停恢复彩色 / 标题变蓝的动效没有截图留档（验证时浏览器标签被关闭），实现是直接切 `filter` 与 `color`，无额外状态。
- 暗色强调色与 `--accent-bright` 是出于可读性的两处同色相提亮；如果坚持所有场景都用 `#002FA7`，需要接受深底上小字对比度不足。
