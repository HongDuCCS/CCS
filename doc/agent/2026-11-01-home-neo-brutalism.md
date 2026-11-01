# 首页 Neo-Brutalism 重构（2026-11-01）

> 范围：`apps/web` 首页与全站顶部导航；只改首页布局，未动其他页面结构。
> 设计目标：「软硬兼施」——硬骨架（直角、1px 实线、极粗标题、等宽辅助字、无阴影）+ 软氛围（米白/深藏青底色、充足留白）。

## 结论

首页视觉已从「蓝色圆角卡片 + 阴影 + 科技网格」整体切换为新粗野主义：主色 #FF4500，直角（2px 上限），无阴影，标题 900 字重，标签/时间/作者统一 JetBrains Mono。亮暗两套主题都已用真实数据在浏览器中截图验证。

## 改了哪些文件

| 文件 | 内容 |
| --- | --- |
| `apps/web/src/style.css` | 全站设计令牌：品牌色、底色、文字、细线、`--radius: 2px`、`--shadow: none`、`--font-mono`；去掉 body 网格纹理；`.card/.btn/.input/.badge/.alert/.table-wrap/.skeleton` 圆角与阴影同步收敛 |
| `apps/web/src/App.vue` | 报头与导航：透明底 + 1px 底线；选中项改 3px 先锋色下划线；搜索框直角透明；用户菜单、消息铃铛、登录/加入按钮、阅读条、页脚全部改为直角硬边 |
| `apps/web/src/views/HomeView.vue` | 首页四个模块 + 同页其余卡片：Hero、右侧列表、文档中心横幅、最近文档、分类栏目 |

## 关键实现

- **Hero**：`.hero-card` 直角 + 1px 边框，`min-height: 400px`；标题 `clamp(2.5rem, 4.4vw, 3.5rem)` / `font-weight: 900` / `line-height: 1.06` + 硬黑 `text-shadow`；左上角 `[ 头版头条 ]` 等宽纯文本；分类、作者、日期收进底部等宽 meta 行（分类用先锋色，避免在封面亮部上对比度不足）。
- **右侧列表**：`SpotlightCard` 已从首页移除，改为一个整体带 1px 边框的 `.secondary-col`，三篇用 `border-bottom` 分隔；缩略图固定 84×84 直角正方形。
- **文档横幅**：仅上下 1px 实线、左右不封边，背景透明；`进入 ->` 为等宽先锋色描边块。
- **交互**：所有首页 hover 去掉 `transition: all`，改为瞬间 `translate(-2px, -2px)` 或边框/文字变先锋色。
- **响应式**：新增 860px / 560px 两档断点（头条单列、网格 4→2→1）。

## 验证

```bash
pnpm --filter @ccs/web typecheck   # 通过
pnpm --filter @ccs/web build       # 通过
```

浏览器实测（1280×1000）：亮色与暗色首页均正常；测试期间通过 API 临时创建 4 篇文章并已全部删除（`remaining=0`），本地库未被污染。

## 遗留 / 注意

- 全局令牌已变，**其他页面会跟着变色/变直角**（这是「全站去大圆角」的要求），但它们的布局仍是旧结构。下一步建议逐页重构：`CategoryView.vue`（仍用 `SpotlightCard` 与 navy 渐变占位）、`ArticleView.vue`、`DocsView.vue`。
- 其他页面里还有硬编码圆角（如 `999px` 胶囊、`12px`）和 `--navy` 渐变，重构时需要一并清理。
- 本地 `pnpm dev:api` 偶发假死（wrangler 父进程被中断后 workerd 子进程残留并占用 8088）。处理：`taskkill /PID <node scripts/dev.mjs 的 PID> /T /F` 杀整棵进程树后重启。
