# 首页滑动惯性（Lenis）（2026-11-01）

> 范围：`apps/web/src/views/HomeView.vue`、`apps/web/src/components/SearchDialog.vue`、`apps/web/package.json`。

## 实现

- 新增依赖 `lenis@^1.3.27`。
- 只在 **HomeView** 内初始化，进入首页启用、离开自动销毁，避免影响编辑器、文档树等内部滚动区域：

```ts
lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1, autoRaf: false })
// 手动 RAF 驱动 lenis.raf(time)
```

- 尊重系统设置：`prefers-reduced-motion: reduce` 时直接跳过初始化。
- 卸载时 `cancelAnimationFrame` + `lenis.destroy()`，不会把 `html.lenis` 类残留到其他页面。
- 搜索弹层的结果区 `.search-body` 加了 `data-lenis-prevent`，在弹层内滚动结果不会带着页面一起滑。

## 验证

- `typecheck` / `build` 通过。
- 浏览器实测：`document.documentElement.className` 为 `lenis`；派发一次 `deltaY: 600` 的 wheel 后，`scrollY` 在 120ms 时为 356、820ms 时为 595，确认是插值惯性而不是瞬间跳转。

## 备注

- 目前惯性只在首页生效，其他页面保持原生滚动。若要全站启用，把初始化移到 `App.vue`，并给编辑器的 CodeMirror 滚动区、文档树等内部滚动容器补 `data-lenis-prevent`，否则滚轮会被页面惯性劫持。
- Lenis 走原生 `window.scrollTo`，所以现有的 `window` scroll 监听（阅读条、吸顶导航）仍然有效。


## 后续：全站启用

用户要求全部页面都加，已从 HomeView 移到 App.vue 全局初始化：

- `App.vue` 创建 / 销毁 Lenis，并注册到 `utils/scroll.ts` 的模块单例。
- 内部滚动区域补 `data-lenis-prevent`：`MarkdownEditor`（`.bytemd-wrap`）、`DocsView`（`.docs-side`、评论弹层、创建/设置弹层）、`ArticleView`（灯箱、评论弹层、删除弹层）、`UsersView`（成员弹层）、`ArticleEditView`（取消弹层）、`SearchDialog`（遮罩）。
- 程序化滚动接入 Lenis：`backToTop` 与文章/文档目录跳转改用 `scrollToTop()` / `scrollToElement()`，有 Lenis 时走 `lenis.scrollTo`，没有时回退原生 `window.scrollTo` / `scrollIntoView`。

验证：首页、文章页、文档页的 `html.lenis` 持续存在；文章页 wheel 后 `scrollY` 0→188→335；文档页可滚到上限 25.6；`.docs-side[data-lenis-prevent]` 存在；`typecheck` / `build` 通过。


## 修复：滚动卡死（同日）

现象：Lenis 的 `targetScroll` 已经在变，但 `actualScroll` 一直是 0，页面滚不动。

排查到三个原因：

1. **手动 rAF 循环会死**：App.vue 原来手动 `requestAnimationFrame` 驱动 `lenis.raf`，一旦循环中断（HMR / 页面切换）就再也不推进。已改用 Lenis 自带 `autoRaf: true`。
2. **内嵌浏览器会挂起 rAF**：实测 400ms 内一帧都没有，Lenis 只改目标值、不推进画面。已加 700ms 看门狗：检测不到帧就 `destroy()` Lenis 并退回原生滚动；正常浏览器 rAF 有帧时仍保留惯性。
3. **API 当时已挂**：8088 无响应，文章接口 500，页面只剩一屏高度、只有 26px 可滚。已重启 `pnpm dev:api`，接口恢复 200。

验证：rAF 挂起的环境下 Lenis 被销毁、`html.lenis` 类被移除，`window.scrollTo(0, 700)` 正常滚动；文章页恢复 9286px 高度。


## 最终处理：移除 Lenis

用户反馈「拖滚动条到后面、松手再滚一下就立刻跳回拖拽前的位置」——这是 Lenis 内部 `targetScroll` 与原生滚动位置不同步：拖动滚动条只改了浏览器滚动位置，Lenis 的 target 还停在旧值，下一次滚轮就把它拉回去。加上内嵌浏览器 rAF 经常挂起，任何依赖帧调度的平滑滚动都不稳定。

最终从 `App.vue` 完全移除 Lenis 的启用：

- 删除 Lenis 实例、`autoRaf`、watchdog 与 `registerLenis` 调用。
- `utils/scroll.ts` 的 `scrollToTop` / `scrollToElement` 在没有注册实例时自动回退原生 `scrollTo` / `scrollIntoView`。
- `lenis` 依赖与各组件的 `data-lenis-prevent` 属性暂时保留（现在不生效），方便以后换方案。

验证：文章页高度 9286px，`html` 无 `lenis` 类，`window.scrollTo(0, 900)` 正常；原生滚动条拖拽不会再被拉回。
