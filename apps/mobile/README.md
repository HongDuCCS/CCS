# CCS 移动端（@ccs/mobile）

洪都共创空间的移动端前端：**同一套代码 = 手机浏览器打开的 H5 网页 + 打包成移动 App（Capacitor WebView 壳）**。

- 技术栈：Vue 3 + TypeScript + Vite + Vant 4 + Pinia + Vue Router
- 视觉：**论坛 · 极简黑白**——本质是社区 App：卡片帖子流、头像互动、Tab 浏览；中性纸墨配色 + 细线分隔，暗色为「暖墨夜色」。无衬线排版，与桌面版仅保留品牌血缘（站名 / 分类 / 内容体系）
- 后端：复用现有 Hono Worker（`/api`、`/images` 由同源代理转发）
- 部署：独立 Cloudflare Pages 项目（`ccs-m`），App 的 WebView 直接加载线上地址（页面更新无需重新发版）

## 目录

```
apps/mobile/
├── functions/          # Pages Functions 代理（/api、/images → Worker），与桌面版同款
├── public/_redirects   # SPA fallback
├── capacitor.config.ts # App 壳配置（appId / appName / webDir）
└── src/
    ├── style.css       # 主题 token（纸感/暖墨夜色）+ Vant 变量映射 + Markdown 排版
    ├── App.vue         # 外壳：路由出口 + 底部 TabBar（首页/文档/分类/消息/我的）
    ├── router.ts       # 路由（含登录守卫）
    ├── api.ts / types.ts / stores/  # 请求封装（错误带状态码）、类型、状态（auth 与桌面版同款，theme 支持跟随系统）
    ├── composables/useArticleFeed.ts  # 帖子流：下拉刷新 + 上拉加载（分类/关键词自动重置）
    ├── markdown/ utils/sanitize.ts    # Markdown 渲染管线（bytemd Viewer + KaTeX + 高亮 + 消毒）
    ├── utils/contact.ts               # 联系方式（与桌面同一份 [{platform,value}] JSON 形状）
    └── views/          # Home / DocsListView / DocView / DocFileView / Category / Article
                        # UserProfile / Messages / Profile / Settings / Login
```

## 内容功能（与桌面版对齐）

| 功能 | 入口 | 说明 |
| --- | --- | --- |
| 帖子流 | 首页 / 分类 | 下拉刷新 + 触底加载；卡片式帖子流 |
| 帖子详情 | 帖子卡片 | 作者行 → 个人主页；评论区支持**回复（树形）**、删除 |
| 文档中心 | 底部「文档」Tab | 全部 / 我的；点进某篇文档看它**自己的**文件与文件夹 |
| 文件阅读 | 文档内部文件 | Markdown 正文 + **目录抽屉** + 文档评论（支持回复） |
| 全局搜索 | 页眉搜索按钮 | 帖子 / 用户 / 文档 三个范围 |
| 个人主页 | 头像、昵称 | 资料 + 联系方式（点按复制）+ TA 的帖子 / TA 的文档 |
| 消息 | 底部「消息」Tab | 评论与回复通知，区分「评论了你的帖子」「评论了你的文档」等 |
| 我的 | 底部「我的」Tab | 我的帖子 / 我的文档 / 消息通知入口 |

> 说明：新建文档、撰写与编辑正文、后台管理仍在桌面网页版进行；移动端聚焦阅读、检索与互动。

## 本地开发

```bash
# 1. 启动后端（本地 D1）
pnpm dev:api          # http://127.0.0.1:8088

# 2. 启动移动端（Vite 已代理 /api、/images 到 8088）
pnpm dev:mobile       # http://127.0.0.1:5174
```

浏览器里用 DevTools 手机模拟（或真机访问局域网 IP）体验。`pnpm typecheck` / `pnpm --filter @ccs/mobile build` 校验与构建。

## 部署到 Cloudflare Pages

```bash
# 首次：创建 Pages 项目（构建输出目录 apps/mobile/dist）
pnpm --filter @ccs/mobile exec wrangler pages project create ccs-m --production-branch main

# 部署：构建 + 上传（apps/mobile/functions 代理自动带上，转发到 ccs-api Worker）
pnpm deploy:mobile
```

移动端部署为**独立 Pages 项目**（如 `ccs-m.pages.dev`，可绑 `m.你的域名` 子域），与桌面版互不影响。代理文件里 `WORKER_URL` 与桌面版指向同一个 Worker。

## 打包成移动 App（Capacitor）

App 采用「WebView 加载线上网页」模式：装好 App 后打开的是线上移动端站点，页面迭代无需重新发版，登录 Cookie 同源直接生效。

```bash
# 1. 生成原生工程（需要本机已装 Android Studio / Xcode）
pnpm --filter @ccs/mobile exec cap add android
pnpm --filter @ccs/mobile exec cap add ios

# 2. 打开原生工程（或直接 build 安装）
cd apps/mobile
npx cap open android

# 3. 上线前把线上地址写入 capacitor.config.ts 的 server.url
#    （或构建时传 CAP_SERVER_URL 环境变量）
```

> 说明：Capacitor 是纯壳工程，`android/`、`ios/` 目录建议加入 `.gitignore`（或用独立分支管理），仓库只维护网页代码。

## 主题说明（论坛 · 极简黑白）

- 定位：这是**论坛社区 App** 的皮肤——卡片帖子流（标题/摘要/作者头像/分类 tag）、下拉刷新、Tab 浏览，不是杂志刊物排版
- 配色：`src/style.css` 中定义——纸感底色 `--bg`、墨色 `--brand`、细线 `--border`，克制中性，内容图保留原色
- 明暗模式：默认**跟随系统**，可手动切换并记住（右上角图标快捷切换；「我的 → 外观」可选 跟随系统 / 纸张浅色 / 暖墨夜色）
- Vant 组件变量在 `style.css` 中统一映射到墨色 token，表单/弹层自动适配两种主题
- 图标使用内联 SVG（`components/Icon.vue`），不依赖图标字体

## 与桌面版（apps/web）的差异

| | apps/web | apps/mobile |
| --- | --- | --- |
| 定位 | 桌面官网（1280 固定视口） | 移动 App / 手机 H5 |
| 视觉 | 深蓝科技风 | 黑白论坛风（中性纸墨配色），仅站名/分类同源 |
| 首页 | 栏目卡片网格 | 搜索 + 最新帖子卡片流 |
| 导航 | 顶部报头 + 横向导航 | 页眉 + 底部 TabBar（5 个） |
| 内容 | 全部功能（含写作/后台管理） | 阅读与互动：帖子流 / 详情与评论回复 / 文档中心与文件阅读 / 个人主页 / 消息 / 我的 |
| 交互 | 鼠标悬停、Ctrl+K 搜索 | 下拉刷新、触底加载、按压反馈、安全区适配 |
