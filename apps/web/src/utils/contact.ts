// 联系方式列表工具：每条 = { platform, value }，展示为「平台：内容」
// 兼容旧版纯文本 / 旧版 { value } 数组两种存储格式

export interface ContactItem {
  platform: string
  value: string
}

export function parseContacts(raw?: string | null): ContactItem[] {
  if (!raw || !raw.trim()) return []
  try {
    const arr = JSON.parse(raw)
    if (Array.isArray(arr)) {
      return arr
        .map((c) => ({
          platform: String(c?.platform ?? '').trim(),
          value: String(c?.value ?? c ?? '').trim(),
        }))
        .filter((c) => c.platform || c.value)
    }
  } catch {
    // 旧版纯文本，按单条处理
  }
  return [{ platform: '', value: raw.trim() }]
}

export function serializeContacts(list: ContactItem[]): string {
  const clean = list
    .map((c) => ({ platform: c.platform.trim(), value: c.value.trim() }))
    .filter((c) => c.value)
  return clean.length ? JSON.stringify(clean) : ''
}

/** 展示格式：平台：内容 */
export function formatContact(c: ContactItem): string {
  return c.platform ? `${c.platform}：${c.value}` : c.value
}
