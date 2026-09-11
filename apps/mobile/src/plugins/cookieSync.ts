import { Capacitor, registerPlugin } from '@capacitor/core'

interface CookieSyncPlugin {
  /** 把 WebView 的 Cookie 落盘 */
  persist(): Promise<void>
}

const CookieSync = registerPlugin<CookieSyncPlugin>('CookieSync')

/**
 * 把会话 Cookie 写入磁盘（仅原生 App 有效，浏览器里是空操作）。
 * 登录成功、以及 App 退到后台时调用，避免被系统回收进程后丢掉登录态。
 */
export async function persistCookies(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    await CookieSync.persist()
  } catch {
    /* 插件不可用时静默（例如旧版本 App） */
  }
}
