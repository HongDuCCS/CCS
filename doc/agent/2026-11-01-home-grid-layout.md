# 首页第三步：CSS Grid 版面秩序（2026-11-01）

> 范围：`apps/web/src/views/HomeView.vue`（首页模板与 scoped CSS），未改动令牌与导航。
> 起因：第二步去卡片化后，元素靠内容自然流动，出现「大图不满、右栏不齐、分类区半行空洞」。本步改用 Grid/Flex 强制约束。

## 结论

首页现在由三套明确的网格骨架撑住：

- `headline-grid`：`minmax(0, 1.7fr) / minmax(0, 1fr)`，`align-items: stretch`
- `secondary-col`：`flex-direction: column`，每条 `flex: 1` 等分撑满左栏高度
- `card-grid`：`repeat(2, minmax(0, 1fr))`，一行两篇，排满整行
- 所有区块间距统一 64px

## 具体改动

### Hero

- `.hero-card` 成为 Flex 容器：`display: flex; flex-direction: column; justify-content: space-between; padding: 24px;`，`min-height: 460px`。
- 图片强制 `position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;`，铺满不变形。
- 新增 `.hero-shade` 全幅遮罩 `background: rgba(0, 0, 0, 0.65)`，去掉上一步的纯色文字块方案。
- `/// HEADLINE` 在顶部，标题/摘要/作者信息在底部的 `.hero-bottom`，形成上下张力；标题白色 + 轻微投影。

### 右侧列表

- `.secondary-col` 是纵向 Flex，条目 `flex: 1` 等分，因此与左栏严格同高（只有 1 篇时自动占满）。
- 条目内部 `align-items: center`，缩略图 `120×120` + `object-fit: cover`，标题/作者在右，垂直居中。
- 保留条目之间 1px `border-bottom`，最后一条无。

### 分类区

- `.card-grid` 改为 `grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px 24px;`，两篇一行排满。
- 每篇：16:9 直角封面（`aspect-ratio: 16/9` + 铺满）→ 20px 粗标题 → 摘要 → 底部极小等宽作者/时间。
- `.mini-body` 是纵向 Flex，`.mini-meta` 用 `margin-top: auto` 钉在底部，同一行两组元信息对齐。
- `.section-head` 加 `border-bottom: 1px solid var(--border)`（亮色即 `#E5E7EB`），线贯穿整行。

### 节奏

- `.headline-grid`、`.docs-entry`、`.recent-docs` 均为 `margin-bottom: 64px`；`.sections` 用 `gap: 64px`。
- 移动端断点下降为 48px，≤560px 时网格单列。

## 验证

```bash
pnpm --filter @ccs/web typecheck   # 通过
pnpm --filter @ccs/web build       # 通过
```

浏览器 1280×1000 截图：亮色、暗色、向下滚动后的分类区。临时文章已删除。

## 踩坑记录

- **文章 `cover` 有 500 字符上限**（`POST /api/articles` 里 `cover.slice(0, 500)`）。用 SVG data URI 造测试封面时，超过 500 字符会被截断，页面表现为裂图——不是布局问题。测试用封面请控制在 500 字符内。
- 本地库里已有用户自己创建的文章（新闻分类里两篇），清理测试数据时 `remaining=2` 是正常的，不要误删。
- 本机反复出现 `wrangler dev` / `vite` 父进程被中断后子进程残留占端口的情况，需要 `taskkill /PID <dev.mjs 或 vite 的 PID> /T /F` 杀整棵进程树。

## 后续修正（同日）

用户要求右侧列表「从上往下排列」，因此撤销了上面 `.secondary-item { flex: 1 }` 的等分撑满方案：

- `.secondary-col` 增加 `justify-content: flex-start`
- `.secondary-item` 去掉 `flex: 1`，按内容自然高度从顶部依次排列

结果：只有 1 条次头条时它停在顶部、下方留白（不再被拉伸到 460px 并把内容垂直居中）；3 条时总高度仍接近左栏。两栏的**容器**高度依旧由 Grid `align-items: stretch` 保证一致，但右栏内容不再强制等分。

