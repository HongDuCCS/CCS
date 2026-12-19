# CCS 移动端（@ccs/mobile）

洪都共创空间的移动端前端：**同一套代码 = 手机浏览器打开的 H5 网页 + 打包成移动 App（Capacitor WebView 壳）**。

- 技术栈：Vue 3 + TypeScript + Vite + Vant 4 + Pinia + Vue Router
- 视觉：**论坛 · 极简黑白**——本质是社区 App：卡片帖子流、头像互动、Tab 浏览；中性纸墨配色 + 细线分隔，暗色为「暖墨夜色」。无衬线排版，与桌面版仅保留品牌血缘（站名 / 分类 / 内容体系）
- 后端：复用现有 Hono Worker（`/api`、`/images` 由同源代理转发）
- 部署：独立 Cloudflare Pages 项目（`co-create-m`），App 的 WebView 直接加载线上地址（页面更新无需重新发版）

## 目录

```
apps/mobile/
├── functions/          # Pages Functions 代理（/api、/images → Worker），与桌面版同款
├── public/_redirects   # SPA fallback
├── capacitor.config.ts # App 壳配置（appId / appName / webDir）
└── src/
    ├── style.css       # 主题 token（纸感/暖墨夜色）+ Vant 变量映射 + Markdown 排版
    ├── App.vue         # 外壳：路由出口 + 底部圆角毛玻璃 TabBar（首页/分类/消息/我的）
    ├── router.ts       # 路由（含登录守卫与管理员守卫）
    ├── api.ts / types.ts / stores/  # 请求封装（错误带状态码）、类型、状态（auth 与桌面版同款，theme 支持跟随系统）
    ├── composables/useArticleFeed.ts  # 帖子流：下拉刷新 + 上拉加载（分类/关键词自动重置）
    ├── markdown/ utils/sanitize.ts    # Markdown 渲染管线（bytemd Viewer/Editor + KaTeX + 高亮 + 消毒）
    ├── utils/contact.ts               # 联系方式（与桌面同一份 [{platform,value}] JSON 形状）
    └── views/          # Home / Category（含文档栏目）/ Article / ArticleEdit（写文章）/ MyArticles
                        # DocsListView / DocView / DocFileView / UserProfile / Messages / Profile / Settings / Login
                        # admin/ AdminHome / AdminArticles / AdminApplications / AdminUsers / AdminInvites
```

## 内容功能（与桌面版对齐）

| 功能 | 入口 | 说明 |
| --- | --- | --- |
| 帖子流 | 首页 / 分类 | 下拉刷新 + 触底加载；卡片式帖子流 |
| 帖子详情 | 帖子卡片 | 作者行 → 个人主页；评论区支持**回复（树形）**、删除 |
| 文档 | 分类 → 「文档」栏目 | 文档卡片流；点进某篇文档看它**自己的**文件与文件夹 |
| 文件阅读 | 文档内部文件 | Markdown 正文 + **目录抽屉** + 文档评论（支持回复） |
| 写文章 | 我的 → 写文章（`/write`） | Markdown 编辑器（bytemd）、分类/摘要/封面；管理员保存即发布，成员投稿待审 |
| 我的文章 | 我的 → 我的文章 | 自己写的全部文章（含待审核），可编辑 / 删除 / 查看 |
| 全局搜索 | 页眉搜索按钮 | 帖子 / 用户 / 文档 三个范围 |
| 个人主页 | 头像、昵称 | 资料 + 联系方式（点按复制）+ TA 的帖子 / TA 的文档 |
| 消息 | 底部「消息」Tab | 评论与回复通知，区分「评论了你的帖子」「评论了你的文档」等 |
| 我的 | 底部「我的」Tab | 写文章 / 我的文章 / 我的主页 / 我的文档 / 消息通知 |
| 管理后台 | 我的 → 管理后台（仅管理员） | 概览统计、文章管理与上下架、申请审核、成员管理、邀请码 |

> 说明：新建**文档**（往文档里放文件与文件夹）仍在桌面网页版进行；文章写作、阅读、检索、互动与后台管理都可以在移动端完成。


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
pnpm --filter @ccs/mobile exec wrangler pages project create co-create-m --production-branch main

# 部署：构建 + 上传（apps/mobile/functions 代理自动带上，转发到 ccs-api Worker）
pnpm deploy:mobile
```

移动端部署为**独立 Pages 项目**（线上为 `co-create-m.pages.dev`，可绑 `m.你的域名` 子域），与桌面版互不影响。生产环境通常通过 Pages 的 Git 集成自动构建，`pnpm deploy:mobile` 为备用 CLI 方式。代理文件里 `WORKER_URL` 与桌面版指向同一个 Worker。

## 打包成移动 App（Capacitor）

App 采用「WebView 加载线上网页」模式：装好 App 后打开的是线上移动端站点，**页面迭代无需重新发版**，登录 Cookie 同源直接生效。

```bash
# 一条命令出 debug APK（前端构建 → cap sync → Gradle 打包）
pnpm --filter @ccs/mobile apk
# 等价于：pwsh apps/mobile/scripts/build-apk.ps1 [-ServerUrl https://你的域名]
```

产物：`apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`（约 5.7 MB）

安装到手机：

```bash
# 数据线连接 + 开启 USB 调试后
adb install -r apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
# 或直接把 APK 传到手机点击安装
```

依赖与配置说明：

- 需要 **JDK 17–21**（Gradle 8.14 / AGP 8.13 不支持 JDK 25）与 **Android SDK**（platform-tools、platforms;android-36、build-tools）
- 需先通过环境变量 `JAVA_HOME`、`ANDROID_HOME`（或 `ANDROID_SDK_ROOT`）指定 JDK 17–21 与 Android SDK；脚本不再内置个人路径
- `android/` 不存在时脚本会自动执行 `cap add android`
- `android/` 下已在本地配好国内镜像（Gradle 发行版走腾讯云、依赖走阿里云 Maven），仅影响本机构建速度
- App 加载的地址由 `CAP_SERVER_URL` 决定，默认 `https://co-create-m.pages.dev`；改地址只需重新跑一次脚本
- 正式分发用 `assembleRelease` / `bundleRelease`，需要先配签名 keystore；iOS 需 macOS + Xcode（或 CI）

> 说明：Capacitor 是纯壳工程，`android/`、`ios/` 目录已加入 `.gitignore`（能用 `cap add android` 随时重建），仓库只维护网页代码。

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
