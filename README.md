# 洪都共创空间（CCS）新闻网站

由高中生自发组织的计算机科学互助社区官网：新闻发布 + 成员登录 + 申请加入 + 后台管理。

## 官网
移动端：[co-create-m.pages.dev](https://co-create-m.pages.dev/) \
电脑端：[co-create.pages.dev](https://co-create.pages.dev/)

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
│   ├── mobile/       # 移动端 H5 / Android（Vue + Vant + Capacitor）→ Cloudflare Pages
│   ├── desktop/      # Windows 客户端（Tauri 远程壳）
│   └── api/          # Hono Workers 后端 → Cloudflare Workers + D1
├── functions/        # Pages Functions 代理（/api、/images → Worker）
├── scripts/          # 工具脚本（密码哈希生成）
├── doc/agent/        # AI 助手的交接记录（见下方「Agent 交接记录」）
└── package.json      # pnpm workspace 根
```

## Agent 交接记录

[`doc/agent/`](doc/agent/) 保存 AI 助手在本仓库工作时留下的记录，目的是让下一个接手的 Agent 或新成员不必从头读代码。

- 入口是 [`doc/agent/README.md`](doc/agent/README.md)：里面有写作约定和全部记录的索引
- 命名规则 `YYYY-MM-DD-简短主题.md`，一篇一任务，只追加不覆盖
- 每篇记录写明：范围、结论摘要、具体改动/发现（带 `文件:行号`）、遗留问题、验证方式
- 新增记录后记得在索引表格里补一行，否则等于没写

> 这里只放「代码实际长什么样」和「上一轮改了什么」；怎么跑、怎么部署仍以本 README 为准。

## 功能

- **公开**：首页分类平铺（各分类最新文章 + 更多入口）、独立分类页、文章详情（Markdown 渲染）、用户个人资料页（`/user/:用户名`，含联系方式与文章）、加入页面（邀请码 / 申请双通道）
- **认证**：登录/登出（用户框下拉菜单：个人资料 / 管理后台 / 退出）、账号设置（头像本地上传、昵称、用户名、签名、联系方式、修改密码，httpOnly Cookie 会话，PBKDF2-SHA256 密码哈希）
- **搜索**：`Ctrl+K` 或 `/` 唤起，可搜文章（标题/摘要/正文）与用户（用户名/昵称），结果直达详情页/个人资料页
- **内容**：文章正文使用 Markdown（类 Typora 编辑器：工具栏 + 编辑/分栏/预览模式，图片一键本地上传插入），封面支持本地上传，图片统一存 R2
- **加入方式**（双通道）：
  - 邀请码注册：管理员在后台生成邀请码（可设使用次数、可预置账号信息），被邀请人填码直接成为成员（默认 member），次数用完后失效（已用完且创建超过 30 天的记录由定时清理任务删除，管理员也可手动删除）
  - 自主申请：无邀请码时提交申请 → 管理员审核 → 通过后自动创建成员账号
- **后台管理**：
  - 管理员：仪表盘统计、申请审核、**邀请码管理**、成员管理（双击行弹出窗口，可修改头像/用户名/昵称/签名/角色/状态、重置密码、查看并删除该账号的全部文章）、文章发布/下架
  - 成员：写文章（Markdown 投稿为草稿，管理员审核后发布）、管理自己的文章
- **角色**：`admin`（管理员）/ `member`（成员），前端路由 + 后端接口双重鉴权

## 本地开发

### 新成员从零开始（新电脑 / 新克隆）

```bash
git clone git@github.com:HongDuCCS/CCS.git
cd CCS
pnpm install            # Node ≥ 22；Windows / Linux 不需要 Bun
pnpm db:migrate:local   # 本地库不在 Git 里，必须自己初始化
pnpm admin:create       # 首次创建管理员（先按下方「管理员初始化」设置 CCS_ADMIN_PASSWORD）
pnpm dev:api            # 终端 A → http://127.0.0.1:8088
pnpm dev:web            # 终端 B → http://localhost:5173
```

> 迁移只建表，**不会写入默认管理员账号或固定密码**。首次启动前请先创建管理员，详见下方「管理员初始化」。

前置：Node ≥ 22（见 `.nvmrc`）、pnpm ≥ 11；只有 macOS ≤ 13.4 / musl / 老 glibc 的机器才需要 Bun。
macOS 12 上 `pnpm install` 打印 workerd 校验失败是**预期现象**（本地已自动改用 lopata），
不影响安装，忽略即可。

### 常规命令

```bash
pnpm install

# 1. 启动后端（本地 D1 数据库）
pnpm db:migrate:local   # 初始化本地数据库（只建表，不创建管理员）
pnpm dev:api            # http://127.0.0.1:8088

# 2. 启动前端（/api 自动代理到 8088）
pnpm dev:web            # http://localhost:5173
```

### 管理员初始化

迁移只负责建表，**不会创建固定密码的默认管理员**。首次开发或需要重置管理员时执行：

```bash
# macOS / Linux / Git Bash：密码通过环境变量提供，不落盘、不进仓库
CCS_ADMIN_PASSWORD='<强密码>' pnpm admin:create

# Windows PowerShell
$env:CCS_ADMIN_PASSWORD='<强密码>'; pnpm admin:create
```

- 默认用户名是 `admin`，可用 `CCS_ADMIN_USERNAME` 或命令行参数指定；昵称用 `CCS_ADMIN_NICKNAME` 指定（默认“管理员”）。
- 线上初始化用 `pnpm admin:create:remote`；**已有管理员的环境不要重复执行**，除非确实要重置密码。
- 该命令会创建/重置管理员并清理该管理员的全部旧会话。
- 本地环境如果无法运行 workerd（例如 proot / 旧系统），在命令前加 `CCS_RUNNER=lopata`。
- 不要把真实密码写进 README、脚本、`.dev.vars` 或任何会被提交的文件。

### 旧版 macOS（无法运行 workerd）

`wrangler dev` 和 `wrangler d1 execute --local` 依赖 Cloudflare 官方运行时 **workerd**，
而 workerd 的 macOS 构建**要求 macOS 13.5+**。在 macOS 12（Monterey）等旧系统上，
`pnpm db:migrate:local` / `pnpm dev:api` 会直接失败：

```
Unsupported macOS version: ... minimum requirement is macOS 13.5.0+.
```

（本机 workerd 二进制甚至会在 dyld 阶段就报缺少 `__libcpp_verbose_abort` 符号，
换 Node / Bun 版本都无法绕过，因为问题出在系统 C++ 标准库版本。）

本仓库为此内置了 [**lopata**](https://github.com/contember/lopata)：它是基于 Bun 的
`wrangler dev` 替代实现（D1 / R2 / KV 等绑定自带本地模拟，不依赖 workerd）。
`db:migrate:local` 与 `dev:api` 会**自动检测系统版本并切换到 lopata**，输出类似：

```
运行时：lopata（Bun）· macOS 12.5.0 低于 workerd 要求的 macOS 13.5，已自动切换
```

注意事项：

- 前置：需要 [Bun](https://bun.sh) 1.1+（`curl -fsSL https://bun.sh/install | bash`，或 `npm i -g bun`）
- 本地数据位置：`apps/api/.lopata/`（已在 `.gitignore` 中；wrangler 模式则是 `apps/api/.wrangler/state/`）
- 也可手动指定运行时：`CCS_RUNNER=lopata pnpm dev:api` / `CCS_RUNNER=wrangler pnpm dev:api`
- **部署不受影响**：`pnpm deploy:api`、`pnpm db:migrate:remote`、`wrangler login` 走的是远程 API，
  旧 macOS 上照常可用（本地 API 与线上 D1 结构一致，二者互不影响）
- 若设备无法升级 macOS，也可以安装 Docker Desktop 用 **DevContainer（Linux）** 跑官方 wrangler，
  但本项目已提供 lopata 兜底，通常不必折腾
- 以后换机 / 升级到 macOS 13.5+ 时**无需改任何配置**，脚本会自动切回 wrangler

### 跨平台（Windows / Linux / macOS 团队协作）

本地开发对所有人是**同一套命令**，`db:migrate:local` 与 `dev:api` 会自动选择运行时，
并在启动时打印用的是哪一个：

| 系统 | 本地运行时 | 本地数据目录 | 需要装 Bun？ |
| --- | --- | --- | --- |
| Windows 10/11（x64） | wrangler（workerd） | `apps/api/.wrangler/state/v3/d1/` | 不需要 |
| macOS **≥ 13.5**（Intel / Apple Silicon，白苹果黑苹果都一样） | wrangler（workerd） | 同上 | 不需要 |
| macOS ≤ 13.4（Monterey 12.x、Ventura 13.0–13.4） | lopata（Bun） | `apps/api/.lopata/d1/ccs-db.sqlite` | 需要 |
| Linux：Ubuntu ≥ 22.04 / Fedora ≥ 36 / Arch（glibc ≥ 2.35） | wrangler（workerd） | 同上 | 不需要 |
| Linux：Ubuntu ≤ 20.04 / Alpine（musl） | lopata（Bun） | 同上 | 需要 |
| 任意系统手动覆盖 | `CCS_RUNNER=wrangler` / `CCS_RUNNER=lopata` | 同上 | 视选择 |

判定规则（只看软件版本，**与 CPU / 机型 / 是否黑苹果无关**）：

- Windows → 一律 wrangler
- macOS → `sw_vers -productVersion` ≥ **13.5** 用 wrangler，否则 lopata（注意分界线是 13.5，不是 13.0）
- Linux → glibc ≥ 2.35 且非 musl 用 wrangler，否则 lopata
- `db:migrate:remote`（线上迁移）强制 wrangler——lopata 只有本地模拟

团队约定：

- **依赖只用 pnpm**：不要 `bun install`，否则会多出 `bun.lock` 与 `pnpm-lock.yaml` 打架
  （已把 `bun.lock` 加入 `.gitignore`）。macOS 上的 Bun 只用于“运行” lopata，不参与装包。
- **Node ≥ 22**：wrangler 4 的硬性要求（仓库根 `engines` 与 `.nvmrc` 已标注）。
- 本地数据库目录（`.lopata/`、`.wrangler/`）都在 `.gitignore` 中，各机器自行初始化，不提交、不共享。
- Windows 队友零额外配置：`pnpm install` → `pnpm db:migrate:local` → `pnpm dev:api` / `pnpm dev:web`。
- ⚠️ **本地跑通 ≠ 线上跑通**：macOS 12 上用的是 lopata（绑定覆盖约 90–95%，不是 workerd）。
  所以 CI 必须用官方 runtime 兜底，例如：

```yaml
# .github/workflows/ci.yml（示例）
- run: pnpm install --frozen-lockfile
- run: pnpm typecheck
- run: pnpm --filter @ccs/api exec wrangler deploy --dry-run
```

### 日常开发流程

```bash
# 每天开工（lockfile 没变可跳过 install）
pnpm install
# 终端 A：后端 + 本地 D1（8088）
pnpm dev:api
# 终端 B：前端（5173，/api 与 /images 自动代理到 8088）
pnpm dev:web
```

浏览器打开 **http://localhost:5173**，用「管理员初始化」里设置的管理员账号密码登录；改前后端代码都会热重载，不用重启。
（注意用 `localhost`，本机 Vite 只监听 `::1`，`127.0.0.1:5173` 打不开。）

**改数据库结构（新增迁移）**

1. 在 `apps/api/migrations/` 新建 `00XX_描述.sql`，编号递增（脚本按文件名排序执行，会自动扫描该目录，无需改脚本）：
   - 建表 / 建索引尽量幂等：`CREATE TABLE IF NOT EXISTS`、`CREATE INDEX IF NOT EXISTS`；
   - 只能执行一次的非幂等语句（`ALTER TABLE ... ADD COLUMN`），把文件名加进
     [`apps/api/scripts/migrate.mjs`](apps/api/scripts/migrate.mjs) 的 `tolerant` 集合，
     重复执行时报 `duplicate column name` 会被当成“已应用”跳过；
     注意**只放行这一种错误**，同文件里出现语法错误、`no such table` 等其它问题仍会立即失败；
2. `pnpm db:migrate:local` 应用到本地库；
3. 提交 SQL 文件。队友拉取后跑同一条命令就同步；线上用 `pnpm db:migrate:remote`。

**提交前自检**

```bash
pnpm typecheck   # 三端类型检查
pnpm build       # 前端生产构建（vue-tsc + vite build）
```

**重建本地数据库（清空测试数据）**

```bash
rm -rf apps/api/.lopata      # macOS（lopata 运行时）
rm -rf apps/api/.wrangler    # Windows / Linux（wrangler 运行时）
pnpm db:migrate:local
```

> 预期输出：11 个迁移文件全部 `Executed N statement(s)`，最后 `全部迁移完成 ✅`，
> **一条报错都没有（退出码 0）**。全新库上出现任何报错都说明迁移文件本身有问题，不要忽略。
> 只有在**已有库上重复执行**时，才会看到 4 个 `已应用过（列已存在）`（ALTER 文件会逐条检查并跳过已存在的列）。

**常见问题**

| 现象 | 原因 / 处理 |
| --- | --- |
| `EADDRINUSE :8088` | 上次的 dev server 没退干净：`lsof -i :8088` 找到 PID 后 `kill <PID>` |
| 前端页面能开但接口 404 / 连不上 | 用 `http://localhost:5173` 打开；确认 `pnpm dev:api` 已在 8088 起来 |
| 迁移显示“已应用过（列已存在），跳过” | 正常：只会在已有库上重跑时出现（4 个非幂等 ALTER），脚本已静音处理 |
| 重建库后仍有报错 | **不正常**：全新库必须 0 报错；脚本只放行 `duplicate column name`，其它错误一律终止 |
| 想用官方 runtime 验证 | `CCS_RUNNER=wrangler pnpm dev:api`（macOS 12 上会报 workerd 不支持，属预期）；真正验证请用 Windows/Linux 或 CI |
| 不确定当前用的是哪个运行时 / 数据在哪 | 启动日志第一行会打印；见上方对照表 |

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
# 首次部署：创建管理员（密码来自环境变量，不写进仓库）
CCS_ADMIN_PASSWORD='<强密码>' pnpm admin:create:remote
```

（按文件名顺序执行全部迁移，仓库当前为 11 个迁移文件。`admin:create:remote` 会创建或重置管理员并清理其旧会话；**线上已有管理员时不要重复执行**，除非确实要重置密码。）

### 3. 创建 R2 图片存储桶

```bash
pnpm --filter @ccs/api exec wrangler r2 bucket create ccs-images
```

本地 dev 会自动使用本地模拟，无需真实 bucket。

### 4. 部署后端 Worker

> 目前 Pages 由 Git 提交自动构建上线，但 `apps/api` 的 Worker 不会随着前端提交自动更新；修改了 `apps/api` 后需要在仓库根目录执行本节命令部署 Worker，数据库变更另执行上面的远程迁移。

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

当前生产站点采用**方式 B（Git 集成，自动部署）**：提交到 Pages 项目绑定的分支后自动构建上线；`pnpm deploy:web` 仅作为备用命令行方式。

方式 A（备用，命令行；需从仓库根目录执行，才能带上根目录 `functions/` 代理）：

```bash
pnpm install
pnpm --filter @ccs/web build
pnpm exec wrangler pages deploy apps/web/dist --project-name <你的 Pages 项目名>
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
> 前端固定通过同源 `/api` 访问后端，当前不支持用 `VITE_API_BASE` 直连 Worker；请保留 Pages Functions 代理（生产环境 Worker 也不再为开发源开放 CORS）。

### 6. 验证

访问 Pages 域名 → 注册申请 → 用初始化的管理员账号登录后台审核 → 发布文章 → 首页可见。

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
pnpm admin:create        # 本地创建/重置管理员
pnpm admin:create:remote # 线上创建/重置管理员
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
- 管理员密码不写入迁移/仓库：部署后用 `pnpm admin:create:remote`（密码通过环境变量提供）初始化；改密会清理该管理员的旧会话
- 生产环境已为 HTML 页面配置 CSP、HSTS、X-Frame-Options 等安全响应头（见 `apps/web/public/_headers`、`apps/mobile/public/_headers`）
