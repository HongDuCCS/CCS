# CCS Windows 客户端（@ccs/desktop）

洪都共创空间的 Windows 桌面客户端：**Tauri 2「远程壳」** —— 窗口直接加载线上桌面站点
（`https://co-create.pages.dev`），与手机端 Capacitor 的 `server.url` 模式是同一个思路。

## 为什么用「远程壳」而不是「打包本地 dist」

网页版靠**同源代理**工作：`/api`、`/images` 由 Cloudflare Pages Functions 转发到 Worker，
登录态是 httpOnly Cookie（`SameSite=Lax`，见 `apps/api/src/index.ts:433`）。

Tauri 打包后页面 origin 会变成 `http://tauri.localhost`。若改成「打包本地 dist + 远程 API」：

- `/api/xxx`、`/images/xxx` 会打到本地资产处理器 → 接口 404、图片全裂
- 跨站请求下 `SameSite=Lax` 的 Cookie 不会携带 → 登录态直接丢
- 还得给 Worker 加 CORS 白名单、把 Cookie 改成 `SameSite=None; Secure`，并改掉 ~40 处 `<img :src>`

所以本客户端采用远程壳：**窗口加载线上站点，前端与后端一行都不用改**。

原生能力（站外链接交给系统浏览器）全部在 Rust 侧完成，页面**不调用任何 IPC**，
因此不需要为远程域开放 Tauri 的 IPC 权限（那属于危险配置），安全边界与浏览器一致。

## 目录

```
apps/desktop/
├── package.json                # 只装 @tauri-apps/cli
├── placeholder/index.html      # frontendDist 占位页（Tauri 要求该目录存在；正常不会显示）
├── scripts/make-icons.ps1      # 生成图标（PNG + 多尺寸 ICO）
└── src-tauri/
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json         # 窗口留空（窗口在 Rust 里创建，才能挂外链拦截）
    ├── icons/                  # 由 scripts/make-icons.ps1 生成
    └── src/main.rs             # 唯一的源码：建窗 + 外链拦截
```

## 环境要求

| 依赖 | 说明 |
| --- | --- |
| Rust | `winget install --id Rustlang.Rustup -e`，然后 `rustup default stable-x86_64-pc-windows-msvc` |
| MSVC C++ 工具链 | Visual Studio 安装器 → 修改 → 勾选「**使用 C++ 的桌面开发**」（含 MSVC 生成工具与 Windows SDK）。只装 VS 本体、不勾这个工作负载会编译失败 |
| WebView2 Runtime | Windows 10 1803+ 通常已预装；安装包默认在缺失时联网下载 bootstrapper |
| Node / pnpm | 仓库根执行 `pnpm install`；workspace 已含 `apps/*`，会自动装上 `@tauri-apps/cli` |

官方前置说明：<https://tauri.app/start/prerequisites/>

## 命令

```powershell
pnpm install            # 仓库根目录
pnpm dev:desktop        # 开发运行（窗口同样加载线上站点）
pnpm build:desktop      # 出安装包（首次要编译整个 Rust 依赖树，比较慢）
pnpm icon:desktop       # 重新生成图标（只有换 logo 时才需要）

# 等价的 --filter 写法
pnpm --filter @ccs/desktop exec tauri build
```

联调本地前端（改 `apps/web` 时用）：

```powershell
pnpm dev:web                                        # 终端 1：Vite 起在 5173
$env:CCS_APP_URL = 'http://localhost:5173'          # 终端 2：让壳指向本地 Vite
pnpm dev:desktop
```

## 产物

| 产物 | 路径 |
| --- | --- |
| 裸 exe（可便携分发） | `apps/desktop/src-tauri/target/release/ccs-desktop.exe` |
| NSIS 安装包（中文界面） | `apps/desktop/src-tauri/target/release/bundle/nsis/CCS_1.0.0_x64-setup.exe` |

默认只出 `nsis`（安装到当前用户，不弹 UAC）。想要 MSI：把 `tauri.conf.json` 的
`bundle.targets` 改成 `["nsis", "msi"]`（提示：MSI 走 WiX，首次构建需联网下载工具链）。

## 配置点

| 想改什么 | 改哪里 |
| --- | --- |
| 站点地址 | `src-tauri/src/main.rs` 的 `DEFAULT_APP_URL`（仅 debug 构建可用环境变量 `CCS_APP_URL` 覆盖；release 固定使用 `DEFAULT_APP_URL`） |
| 窗口尺寸 / 标题 | 同文件的 `WINDOW_*` 常量与 `.title(...)` |
| 安装方式 / 安装界面语言 | `src-tauri/tauri.conf.json` → `bundle.windows.nsis` |
| 应用名 / 版本号 | `tauri.conf.json` 的 `productName` / `version`（与 `Cargo.toml` 的 `version` 保持一致） |
| 图标 | `src-tauri/icons/`；换正式 logo 用 `pnpm --filter @ccs/desktop exec tauri icon .\logo-1024.png` |
| 站外链接行为 | `main.rs` 里 `on_navigation` 的完整同源判断（scheme + host + port；外链交系统浏览器） |

## 什么情况需要重新发安装包

**只有「壳」变了才需要**：图标、应用名、窗口尺寸、站点地址、原生依赖（Rust / 插件）。

网页内容、样式、业务逻辑的改动**不需要发版**：改完推 Pages 部署，用户退出重进就是最新版
（与手机端 Capacitor 的行为一致）。

## 已知限制

- **断网 / 线上站点故障**：窗口会显示 WebView2 的错误页，远程壳没有离线兜底。
  需要的话可以后续改成「先加载本地占位页 → 探测可达后跳转线上」，本仓库的
  `placeholder/index.html` 就是为这个预留的。
- **`window.open(...)`**：`apps/web/src/views/admin/InviteCodesView.vue:107` 用它开邀请页预览，
  Tauri 默认不弹新窗口，**需要实测**；若点了没反应，把该处改成同页路由跳转即可。
- **SmartScreen**：未签名的 exe / 安装包首次运行会被拦一下（「更多信息 → 仍要运行」）。
  正式对外分发建议购买代码签名证书。
- **应用名**：`productName` 取 `CCS`（ASCII），窗口标题与安装包描述是中文。
  想改成中文应用名，把 `productName` 改成 `洪都共创空间` 并给 `Cargo.toml` 保持
  ASCII crate 名（必要时加 `mainBinaryName: "CCS"`）。
- **CSP**：`tauri.conf.json` 里 `app.security.csp` 为 `null`，因为窗口加载的是线上站点，
  内容安全策略由站点自身的响应头决定；本地占位页不承载业务，无风险。
