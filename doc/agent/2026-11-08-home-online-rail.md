# 首页右侧在线头像栏（2026-11-08）

> 范围：`apps/web`、`apps/api`、`apps/api/migrations/0011_presence.sql`。

## 结论摘要

首页右侧新增一条 64px 宽的在线头像栏：框外右侧竖排“在线列表”，框内固定 7 个头像槽位。
0 人时槽位区居中显示灰色“暂无人活跃”；1–6 人头像顶部排列、空槽留白；超过 7 人时框内可滚轮滚动（不显示滚动条），底部固定 `+N`（N = 总在线 − 7）。

整栏在内容右边缘与浏览器右边缘之间，sticky 停在导航栏下方 16px；< 1280px 隐藏，首页主内容宽度不变。

## 在线判定

- 登录用户任意 CCS 标签页每 30 秒心跳一次；后台标签页不停止心跳。
- 2 分钟内有任意标签页心跳即在线；关闭标签页时 `pagehide` 发离线信标，服务端只删对应 tab。
- 多标签页：关一个仍在线，全部关闭才离线；浏览器崩溃/强杀无信标，靠 2 分钟超时兜底。
- 排序按本次上线的 `online_since`，在线期间位置不动；新上线排最后；离线超过宽限期后重新上线重新排最后。
- 列表公开，所有访客可见；只统计登录用户。

## 后端

- 新迁移 [`0011_presence.sql`](../../apps/api/migrations/0011_presence.sql)：`presence_users`（用户级 `online_since` 锚点）+ `presence_tabs`（每标签页心跳）。
- [`apps/api/src/index.ts`](../../apps/api/src/index.ts)：
  - `GET /api/presence/online` 公开列表，按 `online_since ASC, id ASC`。
  - `POST /api/presence/heartbeat` 登录心跳，返回服务端 `ts`。
  - `POST /api/presence/offline` 关闭单个标签页，带 `ts` 防止刷新时误删新 tab。
  - `POST /api/presence/offline-all` 退出登录清理全部 tab 与锚点。
  - `cleanup()` 增加 7 天前的 presence 数据清理。

## 前端

- [`App.vue`](../../apps/web/src/App.vue)：全局心跳、`visibilitychange` 回前台补心跳、`pagehide` 发离线信标、退出登录清理。
- [`utils/presence.ts`](../../apps/web/src/utils/presence.ts)：标签页 id（sessionStorage）与 `sendBeacon` 离线信标。
- [`components/OnlineRail.vue`](../../apps/web/src/components/OnlineRail.vue)：7 槽位、竖排标签、`+N`、空状态、无滚动条滚动。
- [`views/HomeView.vue`](../../apps/web/src/views/HomeView.vue)：30 秒轮询、`.home-page` 绝对定位槽 + 内部 sticky；主内容宽度不变。
- [`types.ts`](../../apps/web/src/types.ts)：`OnlineUser`。

## 注意

- 生产环境必须先应用 `0011_presence.sql`，再部署 API / Web。
- < 1280px 不显示（Tauri 1024 窗口也没有）。
- 浏览器崩溃/强杀、标签页被系统冻结时无法发离线信标，只能等 2 分钟超时。
- 宽屏下在线栏离内容最多 32px，不会无限远离内容。

## 验证

```bash
pnpm --filter @ccs/api typecheck
pnpm --filter @ccs/web typecheck
pnpm --filter @ccs/web build
pnpm db:migrate:local
```

本地 curl 已验证：登录 → 心跳 → 在线列表；两个 tab 关一个仍在线；旧 `ts` 离线信标不误删新 tab；全部关闭后离线；上线早的排在前面、后上线者排在后面。
