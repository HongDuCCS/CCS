# 全仓代码审查（2026-12-16）

> 范围：`apps/web`、`apps/mobile`、`apps/api`、`apps/desktop`、`functions/`、根配置与部署/迁移链路。只读审查，未修改业务代码。
>
> **2026-12-19 状态更新**：生产环境已验证 `admin/admin123` 登录失败，默认管理员项不再作为线上漏洞，仅作为全新环境/仓库初始化遗留；Pages 由 Git 提交自动部署，手动 `deploy` CLI 相关问题仅影响手动部署路径；`apps/api` Worker 与生产 D1 仍需单独部署/迁移。

## 结论摘要

架构与主要安全边界是自洽的：后端按领域集中在 Hono Worker，`requireUser`/`requireAdmin` 在服务端强制鉴权；前端 Markdown 确实经过 bytemd 的 sanitize 管线；Pages 代理只转发到固定 Worker，没有开放转发问题。`pnpm typecheck` 与 `pnpm build` 均通过。

但存在几类会在协作中持续放大的问题：上传允许 SVG 导致同源存储型 XSS；Markdown 白名单放行任意 `style`，成员内容可以做全屏 UI 伪装；移动端所有 `van-list` 触底加载因 `loading` 时序冲突失效；bytemd 图片上传返回值格式错误；部署项目名、线上域名、迁移脚本和 Web Functions 部署路径多处不一致；完全没有 CI/测试。建议先处理安全与部署链路，再继续加功能。

## 项目结构速览

| 目录 | 技术 | 说明 |
| --- | --- | --- |
| `apps/web` | Vue 3 + TS + Vite + Pinia | 桌面官网（Cloudflare Pages） |
| `apps/mobile` | Vue 3 + Vant 4 + Capacitor 8 | 移动 H5 + Android 壳（独立 Pages 项目） |
| `apps/api` | Hono 4 + Workers + D1 | 全部接口，核心逻辑集中在 `index.ts`（约 1.8k 行） |
| `apps/desktop` | Tauri 2 | Windows 远程壳，加载线上站点 |
| `functions/` | Pages Functions | `/api`、`/images` 同源代理到 Worker |
| `scripts/`、`apps/api/scripts` | Node | 密码哈希、迁移与本地运行时选择 |
| `doc/agent/` | Markdown | Agent 交接记录，已有项目速览与历史改动 |

数据模型共 11 个迁移：users / applications / sessions / articles / invite_codes / comments / notifications / images / docs（自引用树） / doc_comments / presence。

## 验证方式

- 环境：Node v24.22.3、pnpm 11.28.5；`pnpm install --frozen-lockfile` 成功（本机 workerd 无法启动，安装脚本给出的提示可忽略）。
- `pnpm typecheck`：通过（web / mobile / api）。
- `pnpm build`：通过（vite 构建 1333 个模块，仅有 chunk 体积警告）。
- 仓库内没有测试与 CI，因此以上只是编译基线；本次未运行本地 D1 迁移和 dev server，涉及并发/运行时行为的结论已在条目中标注。

## 高优先级发现

### 1. 上传只校验 `image/*`，SVG 造成同源存储型 XSS

- 位置：[apps/api/src/index.ts:271](../../apps/api/src/index.ts#L271)、[284-295](../../apps/api/src/index.ts#L284-L295)、[314-320](../../apps/api/src/index.ts#L314-L320)、[340-345](../../apps/api/src/index.ts#L340-L345)。
- 任意登录成员上传含脚本的 `image/svg+xml`，读取接口按用户提交的 MIME 内联返回，且没有 `nosniff` / CSP / `Content-Disposition`。打开 `/images/...svg` 时脚本在站点同源执行，可借受害者身份调用全部 API；httpOnly Cookie 不能被读取，但不足以阻止同源请求。
- 建议：上传改为栅格图片白名单并校验魔数；SVG 拒绝或转栅格；图片响应补 `X-Content-Type-Options: nosniff`、沙箱 CSP；清理已上传的可疑 SVG。

### 2. Markdown 消毒放行任意内联 `style`，可做全屏 UI 伪装

- 位置：[apps/web/src/utils/sanitize.ts:29-58](../../apps/web/src/utils/sanitize.ts#L29-L58)、[apps/mobile/src/utils/sanitize.ts:29-58](../../apps/mobile/src/utils/sanitize.ts#L29-L58)；`iframe` 的 `allow` 在 [web:7-28](../../apps/web/src/utils/sanitize.ts#L7-L28)。
- `style` 被加入大量标签的属性白名单且没有值校验，`position:fixed;inset:0;z-index:...` 可通过清洗。成员可创建公开文档，或写草稿让管理员在 `/article/:id` 预览时直接触发。属于存储型 CSS 注入/点击劫持，不是 JS 执行。
- 建议：移除 `style`，或按声明值白名单过滤并禁止 `position/inset/z-index/url()`；iframe 增加固定 `sandbox` 与最小化的 `allow`。

### 3. 默认管理员 `admin/admin123` 随迁移写入且无强制改密（线上未复现）

- 位置：[apps/api/migrations/0001_init.sql:62](../../apps/api/migrations/0001_init.sql#L62)、[README.md:90](../../README.md#L90)、[scripts/hash-password.mjs:5](../../scripts/hash-password.mjs#L5)。
- 任何新环境执行迁移都会创建固定密码的管理员；部署文档只提示“登录后修改”。
- 2026-12-19 复查：在生产站点使用 `admin/admin123` 登录失败，说明线上默认口令不可用（可能已改密、改名或删号）。**该风险在当前线上不成立，不需要重置生产管理员密码**；问题降级为仓库及全新环境/本地测试库的风险。
- 建议：仍移除迁移中的固定账号种子，更新 README 与脚本默认值，并为全新环境提供安全的初始化管理员方式。

### 4. 移动端所有 `van-list` 触底加载失效

- 位置：[apps/mobile/src/composables/useArticleFeed.ts:66-75](../../apps/mobile/src/composables/useArticleFeed.ts#L66-L75)；[HomeView.vue:44-49](../../apps/mobile/src/views/HomeView.vue#L44-L49)、[CategoryView.vue:136-141](../../apps/mobile/src/views/CategoryView.vue#L136-L141)、[DocFeedList.vue:118](../../apps/mobile/src/components/DocFeedList.vue#L118)、[DocsListView.vue:146](../../apps/mobile/src/views/DocsListView.vue#L146)。
- Vant 4.10.2 的 `List` 在触发 `load` 前会先发出 `update:loading=true`；页面用 `v-model:loading` 绑定，因此 `loadMore()` 第一行的 `if (loading.value) return` 永远命中，请求不会发出且 `loading` 永远卡在 true。首页、分类、文档中心均受影响。
- 建议：删除 `loadMore` 中的 `loading` 判断（交给 Vant 自身状态机），或取消双向绑定由 composable 独占 loading；加回归测试。

### 5. bytemd 图片上传返回值格式错误（Web + 移动端）

- 位置：[apps/web/src/components/MarkdownEditor.vue:287-301](../../apps/web/src/components/MarkdownEditor.vue#L287-L301)、[apps/mobile/src/components/MarkdownEditor.vue:189-203](../../apps/mobile/src/components/MarkdownEditor.vue#L189-L203)。
- bytemd 1.22 要求 `uploadImages` 返回 `{url, alt, title}[]`，这里返回 `string[]`。内置工具栏选图、拖拽、粘贴会生成 `![文件名](undefined)`。两端的自定义样式栏图片按钮走另一条路径，所以不易发现；Web 端还会吞掉上传失败且 `res.json()` 对非 JSON 响应直接抛错。
- 建议：返回 `urls.map((url, i) => ({ url, alt: files[i]?.name }))`，统一封装上传错误提示，并为 Editor props 补充正确类型。

### 6. 部署 / 迁移链路与线上状态不一致

- **部署方式说明（2026-12-19 用户确认）**：当前 Pages（网页/移动端）由 Git 提交自动构建上线，不需要手动 `pnpm deploy:web/mobile`；因此下面“项目名写错”和“Web CLI 漏掉 functions”只影响手动部署路径，不影响当前自动部署。但 `apps/api` Worker、生产 D1 迁移和 `CRON_SECRET` 等仍不在 Pages 自动更新范围内，需要单独部署/执行。
- **项目名写错**：[apps/web/package.json:11](../../apps/web/package.json#L11) 与 [apps/mobile/package.json:11](../../apps/mobile/package.json#L11) 分别部署到 `ccs` / `ccs-m`，而 README、APK 和实际线上使用的是 `co-create.pages.dev` / `co-create-m.pages.dev`。2026-12-16 实测：两个 `co-create*` 域名返回 200，`ccs.pages.dev` 返回 404，`ccs-m.pages.dev` DNS 不存在。
- **Web CLI 部署丢失 Functions**：`pnpm deploy:web` 在 `apps/web` 下执行 `wrangler pages deploy dist`，而 `functions/` 只在仓库根目录；Wrangler 从当前工作目录查找 `functions`，所以 CLI 部署不会带上 `/api`、`/images` 代理（叠加 SPA fallback 会返回 200 的 `index.html`）。
- **缺失迁移命令**：README 多处要求 `pnpm db:migrate:remote`（[118](../../README.md#L118)、[143](../../README.md#L143)、[231](../../README.md#L231)、[338](../../README.md#L338)），但根与 API 的 `package.json` 都没有这个脚本。
- 另：[apps/api/scripts/migrate.mjs:34-39](../../apps/api/scripts/migrate.mjs#L34-L39) 没有迁移记录表，且“遇到 duplicate column 就跳过整个文件”的假设对 `0010_doc_meta.sql` 这种多语句文件不可靠；参数只能是 `local|remote` 的校验也缺失。
- 建议：统一项目名与线上域名；将 Web 的 Functions 放到 `apps/web/functions/` 或在仓库根部署；补 `db:migrate:remote` 并改用可靠迁移记录；部署后加 `/api/health` 断言和 CI。

### 7. 文档移动接口缺少权限、成环与重名校验

- 位置：[apps/api/src/index.ts:1425-1440](../../apps/api/src/index.ts#L1425-L1440)。
- `PATCH /api/docs/:id` 的 `parent_id` 分支只检查目标存在且是文件夹，不检查目标作者是否属于当前用户/管理员，也不检查是否移动到自身或自己的后代，亦不调用 `checkDocTitle`。可把节点移进别人的文档、制造父子环（导致递归 CTE 查询/删除异常）或制造同级重名。当前 Web 页面没有调用 move，但接口已对外暴露。
- 建议：校验目标文件夹权限；禁止 parent 为自身或后代；移动后重新校验同级重名；必要时在事务内完成并刷新新祖先的 `updated_at`。

## 中优先级发现

### 8. 邀请码注册存在超发竞态

- [apps/api/src/index.ts:434-483](../../apps/api/src/index.ts#L434-L483)：邀请码读取、`used_count` 递增和删除不是条件更新/事务，两个并发请求都能通过 `used_count < max_uses` 检查，随后各自创建账号，导致 `max_uses=1` 的码被用两次。建议用 `UPDATE ... SET used_count = used_count + 1 WHERE code=? AND used_count < max_uses` 并检查 `changes`，或在同一事务中完成建号和扣减。

### 9. 成员可在发布后继续修改文章，绕过审核

- [apps/api/src/index.ts:677-708](../../apps/api/src/index.ts#L677-L708)：文章 `PATCH` 不区分管理员与成员，也不检查当前状态；成员审核通过后的已发布文章可被本人直接改正文并继续处于 published 状态，绕过重新审核。建议成员修改已发布文章时自动退回 draft 并清空 `published_at`，或禁止直接编辑。

### 10. 路由组件复用导致内容/保存对象错乱

- 桌面端文章页只在 `onMounted` 按 `route.params.id` 拉取（[ArticleView.vue:405-417](../../apps/web/src/views/ArticleView.vue#L405-L417)），而 `App.vue` 的 `<component :is="Component" />` 没有 key（[App.vue:451-455](../../apps/web/src/App.vue#L451-L455)）；在 `/article/1` 通过搜索跳到 `/article/2` 会复用组件，页面仍显示旧文章，但评论等写操作按当前 URL 发到新文章。
- 移动端 `/write` 与 `/write/:id` 共用 `ArticleEditView`，且 `router-view` 无 key（[App.vue:144](../../apps/mobile/src/App.vue#L144)）；从编辑旧文章切到“写文章”可能把旧内容当作新文章提交。`/docs?mine=1` 切回 `/docs` 也会因同一路由复用而不刷新（[DocsListView.vue:100-103](../../apps/mobile/src/views/DocsListView.vue#L100-L103)）。
- 建议：路由视图按 `route.fullPath` 或至少路径参数加 key，或统一 watch `route.params/query` 重新加载并清零状态。

### 11. 移动端认证状态机与返回键判断有缺陷

- [apps/mobile/src/stores/auth.ts:15-25](../../apps/mobile/src/stores/auth.ts#L15-L25)：冷启动弱网时 `fetchMe()` 保留 `user=null` 但 `finally` 无条件 `loaded=true`，之后路由守卫不再重试，网络恢复也无法恢复登录态；运行中 401 也不会清理全局用户态（[router.ts:136-142](../../apps/mobile/src/router.ts#L136-L142)）。
- [apps/mobile/src/App.vue:53-56](../../apps/mobile/src/App.vue#L53-L56)：用 `window.history.length > 1` 判断能否返回，包含前进记录；回首页后按物理返回键可能一直调用无效的 `router.back()`，永远到不了“再按一次退出”。

### 12. 文档中心 feed / 分类页码 / 搜索请求竞态与截断

- [apps/web/src/views/DocsView.vue:147-173](../../apps/web/src/views/DocsView.vue#L147-L173)：feed `feedPage` 从未递增也没有“加载更多”，只能看到前 12 篇；`feedLoading` 为真时切换“我的/全部”会直接丢弃新请求；`author` 分支在后端优先返回 `{items}`，前端读取 `total` 得到 `undefined`（[apps/api/src/index.ts:1189-1201](../../apps/api/src/index.ts#L1189-L1201)）。
- [apps/web/src/views/CategoryView.vue:27](../../apps/web/src/views/CategoryView.vue#L27)：页码只从 URL 初始化一次，分类切换或浏览器前进/后退时不同步；搜索与若干列表请求也没有请求序号/取消机制，旧响应可能覆盖新结果。

### 13. 依赖与构建、导航安全等次要问题

- 无 CI、无测试，README 自己也写明需要 CI 兜底；`functions/api/[[path]].js` 与移动端代理里 Worker 地址、Tauri/APK 站点地址均有多份硬编码。
- [apps/desktop/src-tauri/src/main.rs:53-67](../../apps/desktop/src-tauri/src/main.rs#L53-L67)：`on_navigation` 只比较 host，不校验 scheme/port，且非 http(s) 协议直接放行；`CCS_APP_URL` 在 release 也可覆盖。建议比较完整 origin，生产只允许 HTTPS，限制本地地址。
- [apps/mobile/scripts/build-apk.ps1:9-14](../../apps/mobile/scripts/build-apk.ps1#L9-L14)：写死个人的 Windows JDK/SDK 路径，干净克隆未先执行 `cap add android`，且依赖 PowerShell 7；仓库还跟踪了 [插件 Gradle 缓存与构建报告](../../apps/mobile/plugins/cookie-sync/android/.gradle)。
- 低优先级的 UI 问题还有：移动端文档文件目录首次加载为空（TOC 扫描早于 `loading=false` 的渲染）、消息页已读后铃铛未更新、设置页自动聚焦 ref 使用错误、编辑器上传失败无提示、Lenis 接线未完成等。

## 已核对、不是问题的点

- 后端没有发现仅在前端做鉴权的接口：管理接口均有 `requireAdmin`，文章草稿读取也会校验作者/管理员。
- Markdown Viewer/Editor 均使用同一 sanitize 扩展，未发现直接 `v-html`/`innerHTML` 输出用户内容。
- Pages 代理目标固定，没有把请求 host 拼进上游，不构成开放转发/SSRF；CORS 只返回固定的 localhost 来源，没有反射 Origin。
- 登录后的 `redirect` 参数未构成开放重定向（Vue Router 会把 `https://...` 解析为站内路径），但 `//...` 可能导致导航异常，仍建议限定为单斜杠开头的站内路径。

## 建议的修复顺序

1. 安全：封堵 SVG 上传、收紧 sanitize 的 `style`/iframe；补 CSP/nosniff/HSTS 等响应头。新环境的默认管理员初始化问题另行降级处理（线上已确认非默认密码）。
2. 部署与迁移：统一 Pages 项目名/域名，修 Web Functions 部署与 `db:migrate:remote`，以 `/api/health` 做冒烟检查。
3. 功能阻塞：移动端 `van-list` loading 时序、bytemd 上传返回值和两端编辑器上传错误处理。
4. 数据完整性：文档移动权限/成环/重名校验、邀请码并发、发布后编辑审核。
5. 路由与状态：组件复用重新加载、移动端认证状态机、列表/搜索竞态、编辑离开保护。
6. 工程保障：增加 CI（install/typecheck/build/迁移 smoke/`cargo check`）、补测试、清理构建产物与硬编码配置。

下一步可任选一条开分支修复；本轮未改动业务代码，也未进行线上写操作。
