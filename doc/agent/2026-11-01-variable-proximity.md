# 接入 VariableProximity 字体接近效果（2026-11-01）

> 范围：`apps/web/src/components/VariableProximity.vue`（新建）、`apps/web/src/views/HomeView.vue`、`apps/web/src/style.css`、`apps/web/index.html`。
> 组件来源：Vue Bits 的 VariableProximity（TypeScript 版）。作用：鼠标靠近文字时，逐字改变可变字体的字重。

## 用在哪

- Hero 主标题：`'wght' 700 → 900`，半径 140
- Hero 摘要：`'wght' 400 → 700`，半径 120
- 右侧列表文章标题：`'wght' 700 → 900`，半径 100
- 三个组件共用同一个 `containerRef`（首页 `.container.home`），鼠标坐标与字形中心在同一坐标系内计算。

## 必要的两处改造

### 1. 字体

`font-variation-settings` 只对可变字体生效。项目原本只用系统字体（PingFang / 雅黑，没有 wght 轴），所以：

- `index.html` 引入 Fontsource 的 Noto Sans SC Variable（jsDelivr，`@5.3.1`），family 为 `'Noto Sans SC Variable'`。
- 组件根节点字体改为 `inherit`，由父级 `.hero-title / .hero-summary / .secondary-title` 设置可变字体栈。
- 实测 `getComputedStyle` 已解析到该字体，中文字形可随 `wght` 变化。

该 CSS 按 unicode-range 拆成 101 个分片，浏览器只下载页面实际用到的分片；若 jsDelivr 不可达会回退系统字体，文字正常但动效消失。

### 2. 中文换行

原始组件的 `label.split(' ')` + `white-space: nowrap` 会让一长串中文变成不可断行的单个词，标题会溢出。因此重写了分词与渲染：

- 中文 / 日文 / 全角标点：逐字渲染为相邻的行内块，允许任意字之间换行。
- 拉丁单词 / 数字：保持 `white-space: nowrap` 分组，避免单词从中间被拆开。
- 每个字仍单独持有 ref，动画逻辑不变。

另外把动画循环改成「先读完全部 rect，再统一写 `fontVariationSettings`」，避免逐字读写造成 layout thrash；并加了 `watch(label)` 清理旧 ref。

## 配套

- `style.css` 增加 `.sr-only`（组件用可视隐藏的完整的 label 供读屏）。
- `--font-sans` 等令牌不变，仅这三个标题元素使用可变字体。

## 验证

- `pnpm --filter @ccs/web typecheck` 通过。
- 浏览器实测：鼠标移动派发后，靠近光标的字重为 `'wght' 778 / 833 / 844 / 777 / 734`，远处回落为 `700`；字体解析为 `"Noto Sans SC Variable"`。
- 布局：Hero 标题 3 行未溢出，摘要仍为 2 行截断，右侧标题 2 行截断正常。

## 备注

- 静止字重是 700（此前 CSS 为 900），因为字重效果需要向上留出变化空间；想更强可把 `from` 调低、`to` 保持 900，改的是三个组件上的 props。
- 目前只应用于用户指定的三处（Hero 标题、Hero 摘要、右侧列表标题）。区块标题、卡片标题仍是系统字体。


## 后续移除（同日）

用户要求移除该效果，已完整回滚：

- `HomeView.vue` 三处恢复为纯文本，移除组件 import、`pageRef`、以及三元素上的可变字体 CSS。
- 删除 `apps/web/src/components/VariableProximity.vue`。
- 移除 `index.html` 里的 Noto Sans SC Variable 字体链接。
- 移除 `style.css` 的 `.sr-only`。
- `pnpm --filter @ccs/web typecheck` 与 `build` 均通过。
