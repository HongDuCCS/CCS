import type { CapacitorConfig } from '@capacitor/cli'

// Capacitor 配置：App 采用「WebView 加载线上网页」模式
// 优点：页面更新无需重新发版（App 只是壳），登录 Cookie 与线上站点同源
// 打包时用环境变量指定线上地址：CAP_SERVER_URL=https://ccs-m.pages.dev pnpm --filter @ccs/mobile cap:sync
const serverUrl = process.env.CAP_SERVER_URL?.trim()

const config: CapacitorConfig = {
  appId: 'com.hongdu.ccs',
  appName: '洪都共创空间',
  webDir: 'dist',
  server: {
    // 未设 CAP_SERVER_URL = 加载打包进 App 的静态资源（离线壳，注意此时没有 /api 同源代理）
    // 设了 https 地址 = WebView 直连线上网页（推荐：登录 Cookie 与线上同源）
    ...(serverUrl ? { url: serverUrl } : {}),
    cleartext: false,
    androidScheme: 'https',
  },
}

export default config
