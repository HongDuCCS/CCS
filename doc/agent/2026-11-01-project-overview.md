# 项目速览（2026-11-01）

> 范围：全仓只读探索，未改动业务代码。
> 用途：新 Agent 接手时的第一份材料。配合根目录 [`README.md`](../../README.md) 阅读——后者讲「怎么用」，本文讲「代码实际长什么样」。

## 一句话结论

洪都共创空间（CCS）是高中生计算机科学社区的官网，已经从「新闻站」长成内容社区（文章 + 文档库 + 评论 + 通知 + 成员体系）。pnpm monorepo，**四端共用一个 Hono/Workers 后端**，前端拆成桌面网页版、移动端、Windows 远程壳三套。

## 架构

| 目录 | 技术 | 形态 / 部署 |
| --- | --- | --- |
| `apps/web` | Vue 3 + TS + Pinia + Vue Router + Vite | Cloudflare Pages（主入口） |
| `apps/api` | Hono 4 + Cloudflare Workers + D1 | Worker `ccs-api` |
| `apps/mobile` | Vue 3 + Vant 4 + Capacitor 8 | 独立 Pages 项目 `ccs-m`，同时打 Android 包 |
| `apps/desktop` | Tauri 2「远程壳」 | Windows exe + NSIS，窗口直接加载线上站点 |

存储：文章/头像/插图走 R2，但 `apps/api/wrangler.toml` 里 R2 绑定**默认注释掉**，未启用时自动降级存 D1（代码无需改动）。

部署链路关键点：`functions/api/[[path]].js` 与 `functions/images/[[path]].js` 是 Pages Functions 代理，把 `/api`、`/images` 转发到 Worker。因为 `pages.dev` 子域绑不了 Worker 路由，这层代理是必须的；也正因为同源代理，登录 Cookie（`SameSite=Lax`）才能正常工作。

## 数据模型（`apps/api/migrations/`）

10 个迁移，按文件名顺序执行，脚本自动扫描目录：

| 迁移 | 内容 |
| --- | --- |
| `0001_init.sql` | `users` / `applications` / `sessions` / `articles`，含默认管理员 admin/admin123 |
| `0002_invite_codes.sql` | 邀请码 |
| `0003_user_profile.sql` | 头像、签名 |
| `0004_user_contact.sql` | 联系方式（`[{platform,value}]` JSON） |
| `0005_comments.sql` | 文章评论 |
| `0006_notifications.sql` | 消息通知 |
| `0007_images.sql` | 图片存 D1 的降级表 |
| `0008_comments_reply.sql` | 评论树形回复 |
| `0009_docs.sql` | 文档库：单表 `docs` 自引用树，`is_folder=1` 是目录节点 |
| `0010_doc_meta.sql` | 文档封面/概括 + `doc_comments` + 通知里加 `doc_id` |

要点：

- **文档模型是自引用的单表树**。顶层节点（`parent_id IS NULL AND is_folder=1`）= 一篇「文档」；其下才是文件（`is_folder=0`，带 `content`）和内部文件夹。所以「文档」不是一张表，「文档 + 文件」都叫 `docs`。
- 权限：管理员或创建者可编辑/删除；文档内新建内容也要求是创建者或管理员。
- 新增迁移时，非幂等的 `ALTER TABLE ... ADD COLUMN` 要把文件名加进 `apps/api/scripts/migrate.mjs` 的 `tolerant` 集合，否则重跑会报错。

## 后端（`apps/api/src/`）

只有两个文件：`index.ts`（**1722 行**，全站接口）和 `auth.ts`（74 行，PBKDF2-SHA256 10 万轮 + 随机 token 会话）。

鉴权：httpOnly Cookie `ccs_session` → `sessions` 表 → D1 查询；中间件 `requireUser` / `requireAdmin`（`index.ts:79` / `index.ts:88`）。前端路由守卫只是 UX，真正的权限校验都在 Worker 端。

路由分组（行号对应当前 `index.ts`）：

| 分组 | 起始行 | 说明 |
| --- | --- | --- |
| 公开 / 用户 | `99` | health、分类、用户列表与个人资料、上传、`/images/*` |
| 认证 | `255` | 邀请码校验、申请、登录/登出、`/me`、改密、改资料 |
| 文章 | `474` | 列表/详情/新建/改/删 |
| 后台 | `634` | 统计、申请审核、成员管理、邀请码、文章上下架、重置密码 |
| 文档 | `1090` | 树、feed 分页、搜索（`WITH RECURSIVE` 把内部文件命中映射回顶层文档）、CRUD、文档评论 |
| 文章评论 | `1518` | 列表/发表/删除（支持回复） |
| 通知 | `1628` | 未读数、列表、全部已读 |
| 定时清理 | `1706` | `POST /api/cron/cleanup`，`X-Cron-Secret` 保护 |

**已知结构问题**：所有业务逻辑堆在单个 1722 行文件里，没有按领域拆分（`routes/articles.ts` 之类）。改动前先读完整段相关路由，避免重复实现已有工具函数（比如 `checkDocTitle`、`nowIso`）。

## 前端

### `apps/web`（桌面网页版，主入口）

路由见 `apps/web/src/router.ts`：公开页（首页/分类/文章/文档/用户/加入/邀请）、登录后（消息、设置、文章管理）、`/admin/*`（仅管理员，非管理员会被重定向到 `/articles`）。

代码量最大的文件（`wc -l`）：

- `views/DocsView.vue` — **2112 行**，文档中心全部功能（卡片流 + 文件树 + Markdown 编辑/阅读 + 大纲 + 评论 + 封面/概括），是当前最复杂、最新的功能
- `views/ArticleView.vue` — 1806 行
- `App.vue` — 825 行，顶部导航 + 用户下拉菜单
- `views/HomeView.vue` — 776 行
- `views/admin/SettingsView.vue` — 689 行

Markdown 统一用 bytemd + GFM/高亮/数学插件，渲染后再过 `utils/sanitize.ts` 消毒。

### `apps/mobile`

Vant 4 组件按需自动引入（`unplugin-vue-components` + `VantResolver`）。功能已大体对齐桌面版（帖子流、文档阅读、树形评论、写文章、后台管理），但**新建文档/文件夹只能在桌面网页版做**。另外 `plugins/cookie-sync`（`ccs-cookie-sync`）是本地 file 依赖，用来解决 App 重开掉登录的问题。

### `apps/desktop`

Tauri 远程壳，窗口加载 `https://co-create.pages.dev`。页面**不调用任何 IPC**，外链拦截在 Rust 侧完成，所以不需要为远程域开放 Tauri 权限。网页改动不需要重新发版。

## 本地开发

```bash
pnpm install
pnpm db:migrate:local   # 本地库不入 Git，必须自己初始化
pnpm dev:api            # 8088
pnpm dev:web            # 5173（只监听 ::1，务必用 localhost 打开）
```

- `apps/api/scripts/dev.mjs` 会按系统版本自动选运行时：Windows / macOS ≥ 13.5 / glibc ≥ 2.35 用 wrangler（workerd），否则用 lopata（Bun）。启动日志第一行会打印用的是哪个。
- 本地数据目录：wrangler 模式 `apps/api/.wrangler/state/`，lopata 模式 `apps/api/.lopata/`，都已 gitignore。
- 前端 Vite 已代理 `/api`、`/images` 到 8088，移动端在 5174。

## 状态与风险（2026-11-01）

- **没有任何测试，也没有 CI**（`.github/workflows` 不存在，README 里的 CI 只是示例）。质量保障目前只有 `pnpm typecheck` 和手工验证。
- 后端单文件 1722 行；`DocsView.vue` 单文件 2112 行。两者都是后续改动的主要摩擦点。
- `apps/api/wrangler.toml` 的 `database_id` 一行注释仍写着「TODO: 替换为真实 ID」，但实际已填了具体值，注释与实际状态不符。
- 移动端文档创建能力缺失于桌面版，功能不对称。
- 当前工作区曾有一处无实际作用的空行改动（`apps/web/src/App.vue`）和 Android Gradle 锁文件变动，提交前注意别混进去。

## 验证命令

```bash
pnpm typecheck    # 三端类型检查（web / mobile / api）
pnpm build        # 前端生产构建（vue-tsc + vite build）
```

全新库迁移的预期：10 个迁移全部执行成功、退出码 0；只有在已有库上重跑才会出现 4 条「已应用过（列已存在），跳过」。
