# 导航头像与用户下拉菜单（2026-11-01）

> 范围：`apps/web/src/App.vue`。

## 改动

- 用户入口始终显示头像：优先上传的头像，没有则用 `generateAvatar(username)` 生成；头像改为圆形（28px）。
- 没有上传头像时仍保留 `[管理员]` 等宽标签；有上传头像时显示昵称。
- **扩大点击区域**：`.user-trigger` 改为 `min-height: 36px`、`padding: 4px 10px 4px 4px`、8px 间距，hover 时加 1px 边框（同时保留浅色底）。
- **下拉菜单加重层次**：
  - 宽度 `176px → 220px`
  - 顶部 2px 强调色边线
  - 增加 `0 18px 40px rgba(0,0,0,.14)` 阴影
  - 新增菜单头：36px 圆形头像 + 昵称 + `@username`
  - 菜单项保持 1px 分隔，退出登录保留 danger 色

## 验证

- `pnpm --filter @ccs/web typecheck` / `build` 通过。
- 922×800 截图：导航显示圆形生成头像 + `[管理员]`，点击后下拉菜单带头像信息、顶部强调线、阴影与分隔项。
