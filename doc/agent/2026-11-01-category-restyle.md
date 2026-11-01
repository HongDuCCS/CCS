# 分类页对齐首页风格（2026-11-01）

> 范围：`apps/web/src/views/CategoryView.vue`。
> 背景：用户要求把公开页面逐页对齐首页，并选择「分类页优先」，做完先给效果确认。

## 改动

- 移除 `SpotlightCard`、`v-reveal`、所有卡片边框/圆角/阴影/缩放 hover。
- **页头**：`ALL POSTS / NEWS` 等宽 kicker + `>` 前缀的 44px/900 标题，右侧为篇数与 `+ 写文章` 纯文字入口；整行下方 1px 分隔线。
- **头条 Lead**：通栏 420px 大图，`grayscale(100%) contrast(1.1)` 默认、悬停恢复彩色；`linear-gradient(to top, rgba(0,0,0,.95), rgba(0,0,0,.7))` 遮罩；左上 `/// LEAD`（`--accent-bright` + 硬投影），左下 48px/900 标题、摘要、等宽大写 meta。
- **最新文章**：`repeat(2, minmax(0,1fr))` 网格，16:9 直角封面（灰度 + 悬停恢复），20px 粗标题、摘要、12px 等宽大写作者/时间；每条顶部 1px 线；区块标题 `> 最新文章` + 贯通整行的 1px 线。
- **分页**：改为等宽文字按钮 `<- 上一页 / 1 / N / 下一页 ->`，无按钮边框。
- **骨架屏**：同步为 420px Lead + 两列卡片结构。

## 验证

- `pnpm --filter @ccs/web typecheck` 通过。
- 浏览器 1280×1000 截图：亮色、暗色分类页均正常；Lead 铺满、灰度、悬停可恢复；两列流对齐。

## 待办（公开页剩余）

文章详情、个人主页、关于、文档中心、登录、加入。按约定先确认本页效果，再继续下一页。


## 补充：底部渐隐

分类页也挂载了与首页相同的 `GradualBlur`：`target="page"`、`position="bottom"`、`height="48px"`、6 层、bezier、指数衰减、`z-index 40`，与首页保持一致。
