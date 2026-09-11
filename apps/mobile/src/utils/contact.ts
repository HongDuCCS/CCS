// 联系方式工具（与桌面版 apps/web/src/utils/contact.ts 同一数据形状）
// 存储格式：JSON 数组字符串 [{ platform, value }]；兼容历史纯文本
export interface ContactItem {
  platform: string
  value: string
}

function safeParse(raw?: string | null): unknown {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** 解析为条目列表（JSON 数组 / 纯文本都兼容） */
export function parseContacts(raw?: string | null): ContactItem[] {
  if (!raw) return []
  const parsed = safeParse(raw)
  if (Array.isArray(parsed)) {
    return parsed
      .map((c: any) => ({
        platform: String(c?.platform ?? '').trim(),
        value: String(c?.value ?? '').trim(),
      }))
      .filter((c) => c.platform || c.value)
  }
  return [{ platform: '', value: String(raw).trim() }].filter((c) => c.value)
}

/** 一条联系方式展示为「平台：内容」 */
export function formatContact(c: ContactItem): string {
  return c.platform ? `${c.platform}：${c.value}` : c.value
}

/** 序列化回存储格式（交给后端保存） */
export function serializeContacts(items: ContactItem[]): string {
  const cleaned = items
    .map((c) => ({ platform: c.platform.trim(), value: c.value.trim() }))
    .filter((c) => c.platform || c.value)
  return cleaned.length ? JSON.stringify(cleaned) : ''
}

/** 编辑用：条目列表 → 多行文本（每行「平台：内容」，不带平台就直接写内容） */
export function contactsToText(raw?: string | null): string {
  return parseContacts(raw)
    .map((c) => formatContact(c))
    .join('\n')
}

/** 编辑用：多行文本 → 条目列表；支持「平台：内容」与单独内容两种写法 */
export function textToContacts(text: string): ContactItem[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.search(/[:：]/)
      if (idx > 0) {
        return { platform: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() }
      }
      return { platform: '', value: line }
    })
}
