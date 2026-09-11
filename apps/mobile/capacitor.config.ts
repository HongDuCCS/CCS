import type { CapacitorConfig } from '@capacitor/cli'

// Capacitor 配置：App 采用「WebView 加载线上网页」模式
// 优点：页面更新无需重新发版（App 只是壳），登录 Cookie 与线上站点同源
// server.url 上线后改为移动端 Pages 域名（如 https://ccs-m.pages.dev 或绑定的子域）
const config: CapacitorConfig = {
  appId: 'com.hongdu.ccs',
  appName: '洪都共创空间',
  webDir: 'dist',
  server: {
    // 留空 = 加载打包进 App 的静态资源（开发/离线模式）
    // 填 https 地址 = WebView 直连线上网页（推荐的生产模式）
    url: process.env.CAP_SERVER_URL || '',
    cleartext: false,
    androidScheme: 'https',
  },
}

export default config
