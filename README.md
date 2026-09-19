# 洪都共创空间（CCS）新闻网站

由高中生自发组织的计算机科学互助社区官网：新闻发布 + 成员登录 + 申请加入 + 后台管理。

## 技术栈

| 层 | 技术 | 部署目标 |
| --- | --- | --- |
| 前端 | Vue 3 + TypeScript + Vite + Pinia + Vue Router | Cloudflare Pages（免费） |
| 后端 | Hono + Cloudflare Workers | Cloudflare Workers（免费） |
| 数据库 | Cloudflare D1（SQLite） | 免费 5GB |
| 图片存储 | Cloudflare R2（头像、文章插图、封面） | 免费 10GB/月 |
| Windows 客户端 | Tauri 2（Rust + WebView2） | 本地 exe / NSIS 安装包（远程壳，加载线上站点） |
| 包管理 | pnpm（monorepo） | — |

## 目录结构

```
CCS/
├── apps/
│   ├── web/          # Vue 前端 → Cloudflare Pages
│   ├── desktop/      # Windows 客户端（Tauri 远程壳）
│   └── api/          # Hono Workers 后端 → Cloudflare Workers + D1
├── scripts/          # 工具脚本（密码哈希生成）
└── package.json      # pnpm workspace 根
```

## 功能

- **公开**：首页分类平铺（各分类最新文章 + 更多入口）、独立分类页、文章详情（Markdown 渲染）、用户个人资料页（`/user/:用户名`，含联系方式与文章）、加入页面（邀请码 / 申请双通道）
- **认证**：登录/登出（用户框下拉菜单：个人资料 / 管理后台 / 退出）、账号设置（头像本地上传、昵称、用户名、签名、联系方式、修改密码，httpOnly Cookie 会话，PBKDF2-SHA256 密码哈希）
- **搜索**：`Ctrl+K` 或 `/` 唤起，可搜文章（标题/摘要/正文）与用户（用户名/昵称），结果直达详情页/个人资料页
- **内容**：文章正文使用 Markdown（类 Typora 编辑器：工具栏 + 编辑/分栏/预览模式，图片一键本地上传插入），封面支持本地上传，图片统一存 R2
- **加入方式**（双通道）：
  - 邀请码注册：管理员在后台生成邀请码（可设使用次数、可预置账号信息），被邀请人填码直接成为成员（默认 member），次数用完自动删除
  - 自主申请：无邀请码时提交申请 → 管理员审核 → 通过后自动创建成员账号
- **后台管理**：
  - 管理员：仪表盘统计、申请审核、**邀请码管理**、成员管理（双击行弹出窗口，可修改头像/用户名/昵称/签名/角色/状态、重置密码、查看并删除该账号的全部文章）、文章发布/下架
  - 成员：写文章（Markdown 投稿为草稿，管理员审核后发布）、管理自己的文章
- **角色**：`admin`（管理员）/ `member`（成员），前端路由 + 后端接口双重鉴权

## 本地开发

```bash
pnpm install

# 1. 启动后端（本地 D1 数据库）
pnpm db:migrate:local   # 初始化本地数据库（含默认管理员）
pnpm dev:api            # http://127.0.0.1:8787

# 2. 启动前端（/api 自动代理到 8787）
pnpm dev:web            # http://127.0.0.1:5173
```

默认管理员账号：**admin / admin123**（登录后请到「管理后台 → 账号设置」修改昵称和密码）。

## 部署到 Cloudflare

### 1. 创建 D1 数据库

```bash
pnpm --filter @ccs/api exec wrangler login
pnpm --filter @ccs/api exec wrangler d1 create ccs-db
```

将输出的 `database_id` 填入 `apps/api/wrangler.toml` 的 `[[d1_databases]]` 配置中。

### 2. 初始化线上数据库

```bash
pnpm db:migrate:remote
```

（脚本会依次执行 0001 初始化、0002 邀请码、0003 用户头像签名三个迁移文件。）

### 3. 创建 R2 图片存储桶

```bash
pnpm --filter @ccs/api exec wrangler r2 bucket create ccs-images
```

本地 dev 会自动使用本地模拟，无需真实 bucket。

### 4. 部署后端 Worker

```bash
pnpm deploy:api
```

部署后执行（启用 Secure Cookie）：

```bash
pnpm --filter @ccs/api exec wrangler secret put ENVIRONMENT
# 输入 production
pnpm --filter @ccs/api exec wrangler secret put CRON_SECRET
# 输入一个随机密钥（用于手动触发清理接口 X-Cron-Secret 头）
```

（也可以在 Cloudflare 控制台 → Worker `ccs-api` → 设置 → 变量和机密 中添加。）

## 自动清理垃圾数据

Worker 配置了 **Cron Trigger（每天 0 点）**，自动清理：

- 过期的登录会话
- 超过 30 天的被拒绝申请
- 昨天及以前的已读消息通知

同时提供受密钥保护的接口 `POST /api/cron/cleanup`（`X-Cron-Secret` 头）可随时手动触发。
草稿文章与上传图片属于用户资产，不在自动清理范围内。

### 4. 部署前端 Pages

方式 A（命令行，最简单）：

```bash
pnpm --filter @ccs/web exec wrangler pages project create ccs --production-branch main
pnpm deploy:web          # 构建 + 部署
```

方式 B（Git 集成，自动部署）：

在 Cloudflare 控制台 → Workers 和 Pages → 创建 → Pages → 连接 Git 仓库，配置：

- 构建命令：`pnpm install && pnpm --filter @ccs/web build`
- 输出目录：`apps/web/dist`
- 根目录：`/`（monorepo 根）

### 5. API 代理（关键步骤）

`pages.dev` 子域无法直接绑定 Worker 路由（不属于你的 zone），本仓库已内置 **Pages Functions 代理**（`functions/api/[[path]].js` 和 `functions/images/[[path]].js`），会将 `/api/*` 与 `/images/*` 自动转发到后端 Worker，**无需任何路由配置**。

唯一需要做的：把代理文件里的 Worker 地址改成你自己的：

```js
// functions/api/[[path]].js 和 functions/images/[[path]].js 顶部
const WORKER_URL = 'https://ccs-api.你的用户名.workers.dev'
```

改完推送，Pages 自动重新部署即生效。

> 如果你有自有域名并已接入 Cloudflare，也可以用 Worker 路由的方式：`你的域名/api/*` 和 `你的域名/images/*` 绑到 Worker（更直接，可省略代理层）。
（把 `ccs.pages.dev` 换成你实际的 Pages 域名，选择该 Worker 即可。）

> 域名未接入 Cloudflare 时，Pages 自带 `*.pages.dev` 域名即可，无需自有域名。
> 更简单的替代：不用路由，前端构建时把 `VITE_API_BASE` 设为 Worker 地址（如 `https://ccs-api.你的子域.workers.dev`），并在 API 的 CORS 中放行该 Pages 域名。

### 6. 验证

访问 Pages 域名 → 注册申请 → 用 admin 登录后台审核 → 发布文章 → 首页可见。

## Windows 桌面客户端（Tauri）

`apps/desktop` 是一个 Tauri 2 **「远程壳」**：窗口直接加载线上桌面站点
（`https://co-create.pages.dev`），与手机端 Capacitor 的 `server.url` 模式同一思路 ——
Cookie 同源、`/api` 与 `/images` 由 Pages Functions 正常代理，**前端与后端无需任何改动**。

```bash
pnpm install            # 根目录，会装上 @tauri-apps/cli
pnpm dev:desktop        # 开发运行
pnpm build:desktop      # 打包（exe + NSIS 安装包）
```

前置要求：**Rust**（stable-msvc）+ Visual Studio「**使用 C++ 的桌面开发**」工作负载 + WebView2。
产物：`apps/desktop/src-tauri/target/release/bundle/nsis/CCS_x.y.z_x64-setup.exe`。

网页改动**不需要**重新发版：推 Pages 部署后用户退出重进即最新。
完整说明见 `apps/desktop/README.md`。

## 常用命令

```bash
pnpm dev:web             # 前端开发
pnpm dev:api             # 后端开发
pnpm build               # 前端构建（vue-tsc 类型检查 + vite build）
pnpm typecheck           # 全仓类型检查
pnpm db:migrate:local    # 本地 D1 迁移
pnpm db:migrate:remote   # 线上 D1 迁移
pnpm deploy:api          # 部署 Worker
pnpm deploy:web          # 部署 Pages
pnpm dev:desktop         # Windows 客户端开发运行
pnpm build:desktop       # 打包 Windows 客户端（exe + NSIS 安装包）
```

## 安全说明

- 密码使用 PBKDF2-SHA256（10 万次迭代）加盐哈希，不使用明文
- 会话使用随机 token 存于 D1，httpOnly Cookie 传输
- 所有管理接口在 Worker 端校验角色，前端隐藏菜单仅为 UX 设计
- 生产环境务必通过 `wrangler secret put` 设置 `ENVIRONMENT=production`
- 首次部署后立即修改默认管理员密码
