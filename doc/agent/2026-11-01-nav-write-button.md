# 导航栏新增「写文章」按钮（2026-11-01）

> 范围：`apps/web/src/App.vue`（顶部导航右侧操作区）。

## 改动

在消息铃铛和用户框之间加了一个 `写文章` 入口：

- 仅登录后显示（`v-if="auth.isLoggedIn"`），未登录不渲染
- `<router-link to="/articles/new">`，直达现有的文章编辑器
- 视觉延续当前风格：等宽小字、`pen` 图标、1px 描边、直角、无底色；hover 时边框与文字变强调色
- 顺带清掉了铃铛后面的多余空行

## 验证

- `pnpm --filter @ccs/web typecheck` 通过
- 浏览器实测：按钮位于 `[铃铛] [写文章] [管理员]` 之间，点击后 `location.pathname` 为 `/articles/new`

## 后续调整（同日）

用户要求「和通知按钮一样简单」，于是改为纯图标按钮：

- 删除文字与常驻 1px 描边，只保留 `pen` 图标
- `.write-btn` 与 `.bell-btn` 合并为同一组样式：34×34、透明底、1px 透明边框、hover 才显示边框与强调色、`transition: none`
- 仍带 `title` / `aria-label="写文章"`，跳转地址不变

现在导航右侧是 `[铃铛] [笔] [管理员]` 三个等高的简单图标/文字入口。

