// 在线状态工具：每个浏览器标签页一个稳定 id，用于多标签页分别心跳/离线。

const TAB_ID_KEY = 'ccs-presence-tab'

/** 当前标签页的 id（sessionStorage 同标签页刷新保持不变） */
export function getTabId(): string {
  let id = ''
  try {
    id = sessionStorage.getItem(TAB_ID_KEY) ?? ''
  } catch {
    /* 隐私模式 / 存储被禁用时忽略 */
  }
  if (id) return id

  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      id = crypto.randomUUID()
    }
  } catch {
    /* 非安全上下文等情况下回退到手写 id */
  }
  if (!id) {
    id = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  }

  try {
    sessionStorage.setItem(TAB_ID_KEY, id)
  } catch {
    /* 忽略 */
  }
  return id
}

/**
 * 关闭标签页时发送离线信标。
 * ts 是最后一次心跳的服务端时间戳：如果刷新页面后新心跳已经发生，
 * 服务端会因 last_seen 更大而忽略这条旧信标，避免误删新标签页。
 */
export function sendOfflineBeacon(tabId: string, ts: number): void {
  if (!tabId || !ts) return
  const body = JSON.stringify({ tabId, ts })
  try {
    const blob = new Blob([body], { type: 'application/json' })
    if (navigator.sendBeacon?.('/api/presence/offline', blob)) return
  } catch {
    /* sendBeacon 不可用时走 fetch */
  }

  fetch('/api/presence/offline', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {
    /* 页面即将关闭，失败只能等超时兜底 */
  })
}
