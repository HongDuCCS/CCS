// 洪都共创空间 · Windows 桌面客户端（Tauri 2「远程壳」）
//
// 设计要点（与移动端 Capacitor 的 server.url 模式同源）：
//   1. 窗口直接加载线上桌面站点，Cookie 与站点同源，`/api`、`/images` 由 Pages
//      Functions 同源代理正常工作 —— 前端与后端**一行都不用改**。
//   2. 原生能力全部放在 Rust 侧（站外链接交给系统浏览器），页面不调用任何 IPC，
//      因此**不需要**为远程域开放 Tauri 的 IPC 权限（dangerousRemoteDomain 类配置）。
//   3. 站点地址可用环境变量 CCS_APP_URL 覆盖，便于本地联调指向 Vite dev server。

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// 默认加载的线上桌面站点（线上站点改了地址，只改这一行后重新打包）
const DEFAULT_APP_URL: &str = "https://co-create.pages.dev";

/// 窗口初始尺寸：桌面版 index.html 是 `width=1280` 的固定视口，默认值不要给更窄
const WINDOW_WIDTH: f64 = 1280.0;
const WINDOW_HEIGHT: f64 = 860.0;
const MIN_WINDOW_WIDTH: f64 = 1024.0;
const MIN_WINDOW_HEIGHT: f64 = 700.0;

/// 视为「应用内」的本地 host（仅本地联调时会出现）
const LOCAL_HOSTS: [&str; 3] = ["localhost", "127.0.0.1", "::1"];

fn resolve_app_url() -> String {
    std::env::var("CCS_APP_URL")
        .ok()
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| DEFAULT_APP_URL.to_owned())
}

fn main() {
    let app_url = resolve_app_url();
    let app_origin = match Url::parse(&app_url) {
        Ok(url) => url,
        Err(err) => panic!("站点地址不是合法的 URL（{app_url}）：{err}"),
    };
    let app_host = app_origin.host_str().unwrap_or_default().to_owned();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            let handle = app.handle().clone();

            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(app_origin.clone()))
                .title("洪都共创空间 · CCS")
                .inner_size(WINDOW_WIDTH, WINDOW_HEIGHT)
                .min_inner_size(MIN_WINDOW_WIDTH, MIN_WINDOW_HEIGHT)
                .center()
                .on_navigation(move |url| {
                    // blob: / data: 等非 http(s) 导航交给 WebView 自己处理
                    if !matches!(url.scheme(), "http" | "https") {
                        return true;
                    }

                    let host = url.host_str().unwrap_or_default();
                    // 站内跳转（含同源的 /api、/images）留在窗口内
                    if host == app_host || LOCAL_HOSTS.contains(&host) {
                        return true;
                    }

                    // 站外链接（文章正文里的外链）交给系统默认浏览器，避免窗口被导航走
                    let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    false
                })
                .build()?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("CCS 桌面端启动失败");
}
