import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Context, MiddlewareHandler } from 'hono'
import {
  SESSION_COOKIE,
  SESSION_TTL_DAYS,
  SessionUser,
  createSessionToken,
  hashPassword,
  randomHex,
  verifyPassword,
} from './auth'

export interface Env {
  DB: D1Database
  /** R2 可选：未配置（未激活）时图片存储自动降级到 D1 */
  IMAGES?: R2Bucket
  ENVIRONMENT?: string
  /** 手动触发清理接口的密钥（可选） */
  CRON_SECRET?: string
}

type AppEnv = {
  Bindings: Env
  Variables: { user: SessionUser }
}

const app = new Hono<AppEnv>()

const devCors = cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true,
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
})

// 生产环境同源经 Pages 代理访问，不需要给 localhost 开发源开放跨域
app.use('*', (c, next) => (c.env.ENVIRONMENT === 'production' ? next() : devCors(c, next)))

app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
})

// ─────────────────────────── 通用工具 ───────────────────────────

const CATEGORIES: Record<string, string> = {
  news: '社区新闻',
  project: '项目动态',
  knowledge: '知识分享',
  event: '活动通知',
}

function nowIso(): string {
  return new Date().toISOString()
}

function expiresIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

function jsonError(message: string, status: number = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const IMAGE_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
}

function matchesAscii(bytes: Uint8Array, start: number, text: string): boolean {
  if (bytes.length < start + text.length) return false
  for (let i = 0; i < text.length; i++) {
    if (bytes[start + i] !== text.charCodeAt(i)) return false
  }
  return true
}

/** 只接受可安全内联显示的栅格图片，按文件内容识别 MIME，不信任客户端声明。 */
function detectImageType(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    matchesAscii(bytes, 1, 'PNG') &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (matchesAscii(bytes, 0, 'GIF87a') || matchesAscii(bytes, 0, 'GIF89a')) return 'image/gif'
  if (matchesAscii(bytes, 0, 'RIFF') && matchesAscii(bytes, 8, 'WEBP')) return 'image/webp'
  if (matchesAscii(bytes, 4, 'ftyp')) {
    if (matchesAscii(bytes, 8, 'avif') || matchesAscii(bytes, 8, 'avis')) return 'image/avif'
    // 部分编码器的 major_brand 是 mif1，兼容品牌列表里才出现 avif/avis
    const boxSize =
      bytes.length >= 4 ? ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0 : 0
    const limit = Math.min(bytes.length, boxSize > 0 ? boxSize : bytes.length)
    for (let i = 16; i + 4 <= limit; i += 4) {
      if (matchesAscii(bytes, i, 'avif') || matchesAscii(bytes, i, 'avis')) return 'image/avif'
    }
  }
  return null
}

function imageHeaders(type: string): Record<string, string> {
  const safe = type in IMAGE_MIME_EXT
  return {
    // 历史上的非栅格图片（例如 SVG）一律降级为附件下载，避免脚本在站点同源执行
    'Content-Type': safe ? type : 'application/octet-stream',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    ...(safe
      ? {}
      : { 'Content-Disposition': 'attachment', 'Content-Security-Policy': "default-src 'none'; sandbox" }),
  }
}

async function getUserBySession(c: Context<AppEnv>): Promise<SessionUser | null> {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) return null
  const row = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.nickname, u.role, u.status, u.avatar, u.signature, u.contact
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
  )
    .bind(token, nowIso())
    .first<SessionUser>()
  return row ?? null
}

/** 登录校验中间件 */
const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = await getUserBySession(c)
  if (!user) return jsonError('未登录或会话已过期', 401)
  if (user.status !== 'active') return jsonError('账号已被禁用', 403)
  c.set('user', user)
  await next()
}

/** 管理员校验中间件 */
const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = await getUserBySession(c)
  if (!user) return jsonError('未登录或会话已过期', 401)
  if (user.status !== 'active') return jsonError('账号已被禁用', 403)
  if (user.role !== 'admin') return jsonError('需要管理员权限', 403)
  c.set('user', user)
  await next()
}

// ─────────────────────────── 公开：状态检查 ───────────────────────────

app.get('/api/health', (c) => c.json({ ok: true, time: nowIso() }))

app.get('/api/categories', (c) => c.json(CATEGORIES))

// ─────────────────────────── 在线状态 ───────────────────────────

/** 2 分钟内有任意标签页心跳即视为在线 */
const ONLINE_WINDOW_MS = 2 * 60 * 1000
/** 用户全部标签页关闭后，保留 online_since 的宽限期（刷新页面不改变排序） */
const PRESENCE_ANCHOR_GRACE_MS = 2 * 60 * 1000

function normalizeTabId(value: unknown): string {
  const tabId = String(value ?? '').trim()
  return /^[A-Za-z0-9_-]{8,64}$/.test(tabId) ? tabId : ''
}

/** 在线列表（公开）：仍有活跃标签页的正常账号，按本次上线时间正序 */
app.get('/api/presence/online', async (c) => {
  const cutoff = Date.now() - ONLINE_WINDOW_MS
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.nickname, u.avatar
     FROM presence_users pu
     JOIN users u ON u.id = pu.user_id
     WHERE u.status = 'active'
       AND EXISTS (
         SELECT 1 FROM presence_tabs pt
         WHERE pt.user_id = pu.user_id AND pt.last_seen >= ?
       )
     ORDER BY pu.online_since ASC, u.id ASC`,
  )
    .bind(cutoff)
    .all<any>()
  c.header('Cache-Control', 'no-store')
  return c.json({ items: results, total: results.length })
})

/** 心跳（登录用户）：每个标签页每 30 秒调用一次 */
app.post('/api/presence/heartbeat', requireUser, async (c) => {
  const user = c.get('user') as SessionUser
  const body = await c.req.json().catch(() => null)
  const tabId = normalizeTabId(body?.tabId)
  if (!tabId) return jsonError('标签页标识无效')

  const now = Date.now()
  const staleBefore = now - PRESENCE_ANCHOR_GRACE_MS

  await c.env.DB.batch([
    // 上一次在线已经超过宽限期：清掉旧锚点，这次心跳会重新记录 online_since（排到最后）
    c.env.DB.prepare(`DELETE FROM presence_users WHERE user_id = ? AND last_seen < ?`).bind(
      user.id,
      staleBefore,
    ),
    // 已有锚点则只刷新 last_seen，保留 online_since（在线期间位置不动）
    c.env.DB.prepare(
      `INSERT INTO presence_users (user_id, online_since, last_seen)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET last_seen = excluded.last_seen`,
    ).bind(user.id, now, now),
    // 当前标签页存活
    c.env.DB.prepare(
      `INSERT INTO presence_tabs (user_id, tab_id, last_seen)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, tab_id) DO UPDATE SET last_seen = excluded.last_seen`,
    ).bind(user.id, tabId, now),
  ])

  return c.json({ ok: true, ts: now })
})

/** 标签页关闭（登录用户）：只删自己的 tab 行，用户是否离线由“是否还有 tab”决定 */
app.post('/api/presence/offline', requireUser, async (c) => {
  const user = c.get('user') as SessionUser
  const body = await c.req.json().catch(() => null)
  const tabId = normalizeTabId(body?.tabId)
  if (!tabId) return jsonError('标签页标识无效')

  // 带上最后一次心跳的服务端时间戳：如果之后又发生了新心跳（例如刷新页面），
  // last_seen 会更大，这条离线信标就不会误删新标签页。
  const ts = Number(body?.ts ?? 0)
  if (!Number.isFinite(ts) || ts <= 0) return c.json({ ok: true })

  await c.env.DB.prepare(
    `DELETE FROM presence_tabs WHERE user_id = ? AND tab_id = ? AND last_seen <= ?`,
  )
    .bind(user.id, tabId, ts)
    .run()

  return c.json({ ok: true })
})

/** 退出登录：清掉该用户全部标签页与排序锚点 */
app.post('/api/presence/offline-all', requireUser, async (c) => {
  const user = c.get('user') as SessionUser
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM presence_tabs WHERE user_id = ?`).bind(user.id),
    c.env.DB.prepare(`DELETE FROM presence_users WHERE user_id = ?`).bind(user.id),
  ])
  return c.json({ ok: true })
})

// ─────────────────────────── 公开：用户 ───────────────────────────

/** 搜索用户（按用户名/昵称模糊匹配，仅正常账号） */
app.get('/api/users', async (c) => {
  const q = (c.req.query('q') ?? '').trim().slice(0, 50)
  if (!q) return c.json({ items: [] })
  const pageSize = Math.min(20, Math.max(1, parseInt(c.req.query('pageSize') ?? '10', 10) || 10))
  const { results } = await c.env.DB.prepare(
    `SELECT id, username, nickname, avatar, signature
     FROM users
     WHERE status = 'active' AND (username LIKE ? OR nickname LIKE ?)
     ORDER BY id ASC LIMIT ?`,
  )
    .bind(`%${q}%`, `%${q}%`, pageSize)
    .all<any>()
  return c.json({ items: results })
})

/** 用户个人资料（公开）：基本信息 + 已发布文章 */
app.get('/api/users/:username', async (c) => {
  const username = (c.req.param('username') ?? '').trim().toLowerCase()
  if (!username) return jsonError('用户不存在', 404)

  const user = await c.env.DB.prepare(
    `SELECT id, username, nickname, avatar, signature, contact, role, status, created_at
     FROM users WHERE username = ?`,
  )
    .bind(username)
    .first<any>()
  if (!user || user.status !== 'active') return jsonError('用户不存在', 404)

  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.title, a.summary, a.category, a.cover, a.status,
            a.published_at, a.created_at, a.updated_at,
            u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar
     FROM articles a JOIN users u ON u.id = a.author_id
     WHERE a.author_id = ? AND a.status = 'published'
     ORDER BY a.published_at DESC LIMIT 50`,
  )
    .bind(user.id)
    .all<any>()

  return c.json({
    user: {
      username: user.username,
      nickname: user.nickname,
      avatar: user.avatar ?? '',
      signature: user.signature ?? '',
      contact: user.contact ?? '',
      role: user.role,
      created_at: user.created_at,
    },
    articles: results,
  })
})

// ─────────────────────────── 图片上传与读取 ───────────────────────────

const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5MB

/** 本地上传图片（登录用户）：存 R2，返回可访问 URL */
app.post('/api/upload', requireUser, async (c: Context<AppEnv>) => {
  const form = await c.req.formData().catch(() => null)
  const raw = form?.get('file')
  if (!raw || typeof raw === 'string') return jsonError('请选择要上传的图片文件')
  const file = raw as unknown as {
    name: string
    type: string
    size: number
    arrayBuffer(): Promise<ArrayBuffer>
  }
  if (file.size > MAX_IMAGE_SIZE) return jsonError('图片不能超过 5MB')
  if (file.size === 0) return jsonError('图片文件为空')

  // 只接受栅格图片并校验文件魔数；SVG 等可执行脚本的格式一律拒绝
  const data = await file.arrayBuffer()
  const mime = detectImageType(new Uint8Array(data))
  if (!mime) return jsonError('只支持 PNG、JPEG、GIF、WebP、AVIF 图片')

  const ext = IMAGE_MIME_EXT[mime]
  const key = `uploads/${new Date().getFullYear()}/${new Date().getMonth() + 1}/${randomHex(16)}.${ext}`

  // 图片存储：优先 R2（需激活），失败或未配置时自动降级存 D1（免费 5GB，无需激活）
  let stored = false
  if (c.env.IMAGES) {
    try {
      await c.env.IMAGES.put(key, data, {
        httpMetadata: { contentType: mime },
      })
      stored = true
    } catch {
      // R2 未激活或不可用，走 D1
    }
  }
  if (!stored) {
    await c.env.DB.prepare(`INSERT INTO images (key, data, type) VALUES (?, ?, ?)`)
      .bind(key, data, mime)
      .run()
  }
  // 返回相对路径：图片跟随当前站点域名解析（线上 Pages / 本地 dev 均可用）
  return c.json({ ok: true, url: `/images/${key}` }, 201)
})

/** 读取图片（公开，R2 优先，D1 兜底） */
app.get('/images/*', async (c) => {
  const key = c.req.path.replace(/^\/images\//, '')
  if (!key || key.includes('..')) return jsonError('图片不存在', 404)

  let obj: R2ObjectBody | null = null
  if (c.env.IMAGES) {
    try {
      obj = await c.env.IMAGES.get(key)
    } catch {
      obj = null
    }
  }
  if (obj) {
    return new Response(obj.body, {
      headers: imageHeaders(obj.httpMetadata?.contentType ?? 'image/png'),
    })
  }

  // D1 兜底
  const row = await c.env.DB.prepare(`SELECT data, type FROM images WHERE key = ?`)
    .bind(key)
    .first<any>()
  if (!row) return jsonError('图片不存在', 404)

  // D1 返回的 BLOB 可能是 ArrayBuffer / Uint8Array / number[]，统一转回二进制
  let data: ArrayBuffer
  if (row.data instanceof ArrayBuffer) {
    data = row.data
  } else if (ArrayBuffer.isView(row.data)) {
    const view = row.data as ArrayBufferView
    data = view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer
  } else if (Array.isArray(row.data)) {
    data = new Uint8Array(row.data as number[]).buffer
  } else {
    return jsonError('图片数据异常', 500)
  }
  return new Response(data, {
    headers: imageHeaders(row.type ?? 'image/png'),
  })
})

// ─────────────────────────── 认证 ───────────────────────────

/** 邀请码预检：验证邀请码是否有效，并返回是否已预置账号信息 */
app.post('/api/auth/invite/check', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')
  const code = String(body.code ?? '').trim().toUpperCase()
  if (!code) return jsonError('请输入邀请码')

  const inv = await c.env.DB.prepare(
    `SELECT code, max_uses, used_count, preset_username, preset_nickname FROM invite_codes WHERE code = ?`,
  )
    .bind(code)
    .first<any>()
  if (!inv) return jsonError('邀请码无效，请检查后重试', 404)
  if (inv.used_count >= inv.max_uses) {
    // 读取/预检只返回已用完，不删除记录：可能还有并发中的注册请求尚未完成建号或退款
    return jsonError('邀请码已被用完，请联系管理员获取新的邀请码', 400)
  }

  return c.json({
    ok: true,
    code: inv.code,
    preset: !!inv.preset_username,
    username: inv.preset_username ?? null,
    nickname: inv.preset_nickname ?? null,
  })
})

/** 邀请函信息（公开）：供 /invite/:code 邀请函页展示，不含任何敏感字段 */
app.get('/api/invites/:code', async (c) => {
  const code = (c.req.param('code') ?? '').trim().toUpperCase()
  if (!code || !/^[A-Z0-9]{4,20}$/.test(code)) return jsonError('邀请链接无效', 404)

  const inv = await c.env.DB.prepare(
    `SELECT i.code, i.max_uses, i.used_count, i.preset_username, i.preset_nickname, i.created_at,
            u.nickname AS inviter_name, u.avatar AS inviter_avatar
     FROM invite_codes i
     LEFT JOIN users u ON u.id = i.created_by
     WHERE i.code = ?`,
  )
    .bind(code)
    .first<any>()
  if (!inv) return jsonError('邀请链接无效，请向发送人核对链接', 404)

  const remaining = inv.max_uses - inv.used_count
  if (remaining <= 0) {
    return jsonError('这份邀请已用完，请向发送人索取新的邀请', 410)
  }

  return c.json({
    ok: true,
    code: inv.code,
    preset: !!inv.preset_username,
    preset_username: inv.preset_username ?? null,
    preset_nickname: inv.preset_nickname ?? null,
    inviter_name: inv.inviter_name ?? 'CCS 管理员',
    inviter_avatar: inv.inviter_avatar ?? null,
    created_at: inv.created_at,
  })
})

/** 申请加入：填写邀请码 → 直接注册为成员；无邀请码 → 提交申请等待管理员审核 */
app.post('/api/auth/apply', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')
  const inviteCode = String(body.inviteCode ?? '').trim().toUpperCase()
  const username = String(body.username ?? '').trim().toLowerCase()
  const nickname = String(body.nickname ?? '').trim()
  const password = String(body.password ?? '')
  const contact = String(body.contact ?? '').trim()
  const intro = String(body.intro ?? '').trim()
  const fields = String(body.fields ?? '').trim()
  const reason = String(body.reason ?? '').trim()

  const usernameTaken = async (u: string) =>
    !!(await c.env.DB.prepare(
      `SELECT 1 FROM users WHERE username = ? UNION SELECT 1 FROM applications WHERE username = ?`,
    )
      .bind(u, u)
      .first())

  // ── 邀请码注册（免审核，默认成员） ──
  if (inviteCode) {
    const inv = await c.env.DB.prepare(`SELECT * FROM invite_codes WHERE code = ?`)
      .bind(inviteCode)
      .first<any>()
    if (!inv) return jsonError('邀请码无效', 400)
    if (inv.used_count >= inv.max_uses) {
      return jsonError('邀请码已被用完，请联系管理员获取新的邀请码', 400)
    }

    let finalUsername = username
    let finalNickname = nickname
    let finalHash = ''
    let finalSalt = ''

    if (inv.preset_username) {
      // 管理员预置账号：账号信息以预置为准，忽略表单中的用户名/昵称/密码
      finalUsername = inv.preset_username
      finalNickname = inv.preset_nickname
      finalHash = inv.preset_password_hash
      finalSalt = inv.preset_password_salt
    } else {
      if (!/^[a-z0-9_]{3,20}$/.test(finalUsername)) {
        return jsonError('用户名需为 3-20 位字母、数字或下划线')
      }
      if (!finalNickname || finalNickname.length > 30) {
        return jsonError('昵称不能为空且不超过 30 字')
      }
      if (password.length < 6 || password.length > 64) {
        return jsonError('密码长度需为 6-64 位')
      }
      const r = await hashPassword(password)
      finalHash = r.hash
      finalSalt = r.salt
    }

    if (await usernameTaken(finalUsername)) return jsonError('该用户名已被使用')

    // 原子占用一次额度，避免并发请求同时通过上面的 used_count 检查造成超发
    const claim = await c.env.DB.prepare(
      `UPDATE invite_codes SET used_count = used_count + 1 WHERE code = ? AND used_count < max_uses`,
    )
      .bind(inviteCode)
      .run()
    if (claim.meta.changes !== 1) {
      return jsonError('邀请码已被用完，请联系管理员获取新的邀请码', 400)
    }

    try {
      await c.env.DB.prepare(
        `INSERT INTO users (username, nickname, password_hash, password_salt, role, status)
         VALUES (?, ?, ?, ?, 'member', 'active')`,
      )
        .bind(finalUsername, finalNickname, finalHash, finalSalt)
        .run()
    } catch (err) {
      // 建号失败（例如并发下用户名唯一约束冲突）时退还额度
      await c.env.DB.prepare(
        `UPDATE invite_codes SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END WHERE code = ?`,
      )
        .bind(inviteCode)
        .run()
        .catch(() => {})
      if (err instanceof Error && /unique constraint/i.test(err.message)) {
        return jsonError('该用户名已被使用')
      }
      throw err
    }
    // 额度用完后保留该行，由定时清理任务删除已用完且创建超过 30 天的记录；
    // 不在注册/预检路径立即删除，避免与并发失败请求的额度退还交错而丢失额度。
    return c.json({ ok: true, invited: true, message: '邀请码注册成功，快去登录吧' }, 201)
  }

  // ── 自主申请（等待审核） ──
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return jsonError('用户名需为 3-20 位字母、数字或下划线')
  }
  if (!nickname || nickname.length > 30) return jsonError('昵称不能为空且不超过 30 字')
  if (password.length < 6 || password.length > 64) return jsonError('密码长度需为 6-64 位')
  if (reason.length > 1000) return jsonError('申请理由过长')
  if (await usernameTaken(username)) return jsonError('该用户名已被使用')

  const { salt, hash } = await hashPassword(password)
  try {
    await c.env.DB.prepare(
      `INSERT INTO applications (username, nickname, password_hash, password_salt, contact, intro, fields, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(username, nickname, hash, salt, contact, intro, fields, reason)
      .run()
  } catch (err) {
    if (err instanceof Error && /unique constraint/i.test(err.message)) {
      return jsonError('该用户名已被使用')
    }
    throw err
  }

  return c.json({ ok: true, message: '申请已提交，请等待管理员审核' }, 201)
})

/** 登录 */
app.post('/api/auth/login', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')
  const username = String(body.username ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')

  const user = await c.env.DB.prepare(
    `SELECT id, username, nickname, password_hash, password_salt, role, status, avatar, signature, contact FROM users WHERE username = ?`,
  )
    .bind(username)
    .first<any>()
  if (!user) return jsonError('用户名或密码错误', 401)
  const ok = await verifyPassword(password, user.password_salt, user.password_hash)
  if (!ok) return jsonError('用户名或密码错误', 401)
  if (user.status !== 'active') return jsonError('账号已被禁用', 403)

  const token = createSessionToken()
  await c.env.DB.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`)
    .bind(token, user.id, expiresIso(SESSION_TTL_DAYS))
    .run()

  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: c.env.ENVIRONMENT === 'production',
    path: '/',
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  })

  return c.json({
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      role: user.role,
      avatar: user.avatar ?? '',
      signature: user.signature ?? '',
      contact: user.contact ?? '',
    },
  })
})

/** 登出 */
app.post('/api/auth/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(token).run()
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
  return c.json({ ok: true })
})

/** 当前登录用户 */
app.get('/api/auth/me', async (c) => {
  const user = await getUserBySession(c)
  if (!user) return c.json({ user: null })
  return c.json({ user })
})

// ─────────────────────────── 公开：文章 ───────────────────────────

app.get('/api/articles', async (c) => {
  const category = c.req.query('category') ?? ''
  const q = (c.req.query('q') ?? '').trim().slice(0, 50)
  const page = Math.max(1, parseInt(c.req.query('page') ?? '1', 10) || 1)
  const pageSize = Math.min(20, Math.max(1, parseInt(c.req.query('pageSize') ?? '10', 10) || 10))
  const offset = (page - 1) * pageSize

  const where = [
    category && CATEGORIES[category] ? 'AND a.category = ?' : '',
    q ? 'AND (a.title LIKE ? OR a.summary LIKE ? OR a.content LIKE ?)' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const params: unknown[] = [
    ...(category && CATEGORIES[category] ? [category] : []),
    ...(q ? [`%${q}%`, `%${q}%`, `%${q}%`] : []),
  ]

  const list = await c.env.DB.prepare(
    `SELECT a.id, a.title, a.summary, a.category, a.cover, a.published_at, a.created_at,
            u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar
     FROM articles a JOIN users u ON u.id = a.author_id
     WHERE a.status = 'published' ${where}
     ORDER BY a.published_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, pageSize, offset)
    .all<any>()

  const countRow = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total FROM articles a WHERE a.status = 'published' ${where}`,
  )
    .bind(...params)
    .first<{ total: number }>()

  return c.json({
    items: list.results,
    total: countRow?.total ?? 0,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil((countRow?.total ?? 0) / pageSize)),
  })
})

app.get('/api/articles/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文章不存在', 404)
  const row = await c.env.DB.prepare(
    `SELECT a.id, a.title, a.summary, a.content, a.category, a.cover, a.status,
            a.published_at, a.created_at, a.updated_at,
            u.nickname AS author_name, u.username AS author_username,
            u.avatar AS author_avatar, u.signature AS author_signature,
            u.role AS author_role, u.contact AS author_contact, u.created_at AS author_created_at
     FROM articles a JOIN users u ON u.id = a.author_id
     WHERE a.id = ?`,
  )
    .bind(id)
    .first<any>()
  if (!row) return jsonError('文章不存在', 404)
  // 草稿仅作者本人或管理员可读
  if (row.status !== 'published') {
    const user = await getUserBySession(c)
    if (!user || (user.role !== 'admin' && user.id !== row.author_id)) {
      return jsonError('文章不存在', 404)
    }
  }
  return c.json({ article: row })
})

// ─────────────────────────── 登录用户：文章投稿 ───────────────────────────

/** 投稿（所有登录用户可写；成员投稿为草稿待审核，管理员直接发布；新闻分类仅管理员可写） */
app.post('/api/articles', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')
  const title = String(body.title ?? '').trim()
  const content = String(body.content ?? '').trim()
  if (!title || title.length > 120) return jsonError('标题不能为空且不超过 120 字')
  if (!content) return jsonError('正文不能为空')
  const summary = String(body.summary ?? '').trim().slice(0, 300)
  const category = CATEGORIES[String(body.category ?? 'news')] ? String(body.category) : 'news'
  const cover = String(body.cover ?? '').trim().slice(0, 500)
  const isAdmin = user.role === 'admin'
  if (!isAdmin && category === 'news') {
    return jsonError('新闻分类仅管理员可以发布', 403)
  }
  const status = isAdmin ? 'published' : 'draft'
  const publishedAt = isAdmin ? nowIso() : null

  const result = await c.env.DB.prepare(
    `INSERT INTO articles (title, summary, content, category, cover, author_id, status, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(title, summary, content, category, cover, user.id, status, publishedAt)
    .run()

  return c.json(
    {
      ok: true,
      id: result.meta.last_row_id,
      message: isAdmin ? '发布成功' : '投稿成功，等待管理员审核',
    },
    201,
  )
})

/** 编辑自己的文章（管理员可编辑任意文章） */
app.patch('/api/articles/:id', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文章不存在', 404)

  const article = await c.env.DB.prepare(`SELECT * FROM articles WHERE id = ?`).bind(id).first<any>()
  if (!article) return jsonError('文章不存在', 404)
  if (user.role !== 'admin' && article.author_id !== user.id) return jsonError('没有权限', 403)

  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')
  const title = String(body.title ?? article.title).trim()
  const content = String(body.content ?? article.content).trim()
  if (!title || title.length > 120) return jsonError('标题不能为空且不超过 120 字')
  if (!content) return jsonError('正文不能为空')
  const summary = String(body.summary ?? article.summary).trim().slice(0, 300)
  const category = CATEGORIES[String(body.category ?? article.category)]
    ? String(body.category)
    : article.category
  // 成员不能把文章分类改为新闻（新闻仅管理员可发布）
  if (user.role !== 'admin' && category === 'news' && article.category !== 'news') {
    return jsonError('新闻分类仅管理员可以发布', 403)
  }
  const cover = String(body.cover ?? article.cover).trim().slice(0, 500)

  // 成员修改文章时，如果数据库当前状态是已发布，必须在同一条 UPDATE 里原子退回草稿，
  // 不能依赖之前 SELECT 到的 article.status（管理员可能在两者之间发布）。
  if (user.role !== 'admin') {
    await c.env.DB.prepare(
      `UPDATE articles SET title = ?, summary = ?, content = ?, category = ?, cover = ?,
              status = CASE WHEN status = 'published' THEN 'draft' ELSE status END,
              published_at = CASE WHEN status = 'published' THEN NULL ELSE published_at END,
              updated_at = ? WHERE id = ?`,
    )
      .bind(title, summary, content, category, cover, nowIso(), id)
      .run()
  } else {
    await c.env.DB.prepare(
      `UPDATE articles SET title = ?, summary = ?, content = ?, category = ?, cover = ?, updated_at = ? WHERE id = ?`,
    )
      .bind(title, summary, content, category, cover, nowIso(), id)
      .run()
  }

  return c.json({ ok: true })
})

/** 删除自己的文章（管理员可删除任意文章） */
app.delete('/api/articles/:id', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文章不存在', 404)

  const article = await c.env.DB.prepare(`SELECT id, author_id FROM articles WHERE id = ?`)
    .bind(id)
    .first<any>()
  if (!article) return jsonError('文章不存在', 404)
  if (user.role !== 'admin' && article.author_id !== user.id) return jsonError('没有权限', 403)

  await c.env.DB.prepare(`DELETE FROM articles WHERE id = ?`).bind(id).run()
  return c.json({ ok: true })
})

// ─────────────────────────── 管理后台 ───────────────────────────

/** 统计信息（管理员） */
app.get('/api/admin/stats', requireAdmin, async (c: Context<AppEnv>) => {
  const row = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins,
       (SELECT COUNT(*) FROM applications WHERE status = 'pending') AS pending_applications,
       (SELECT COUNT(*) FROM articles) AS articles,
       (SELECT COUNT(*) FROM articles WHERE status = 'draft') AS pending_articles,
       (SELECT COUNT(*) FROM articles WHERE status = 'published') AS published_articles`,
  )
    .first<any>()
  return c.json({ stats: row })
})

/** 申请列表（管理员） */
app.get('/api/admin/applications', requireAdmin, async (c: Context<AppEnv>) => {
  const status = c.req.query('status') ?? ''
  const where = ['pending', 'approved', 'rejected'].includes(status) ? 'WHERE status = ?' : ''
  const params = ['pending', 'approved', 'rejected'].includes(status) ? [status] : []
  const { results } = await c.env.DB.prepare(
    `SELECT id, username, nickname, contact, intro, fields, reason, status, created_at, reviewed_at
     FROM applications ${where} ORDER BY created_at DESC`,
  )
    .bind(...params)
    .all<any>()
  return c.json({ items: results })
})

/** 通过申请（管理员）：事务性创建用户 */
app.post('/api/admin/applications/:id/approve', requireAdmin, async (c: Context<AppEnv>) => {
  const admin = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  const app_ = await c.env.DB.prepare(
    `SELECT * FROM applications WHERE id = ? AND status = 'pending'`,
  )
    .bind(id)
    .first<any>()
  if (!app_) return jsonError('申请不存在或已处理', 404)

  const existing = await c.env.DB.prepare(`SELECT 1 FROM users WHERE username = ?`)
    .bind(app_.username)
    .first()
  if (existing) {
    await c.env.DB.prepare(
      `UPDATE applications SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ?`,
    )
      .bind(admin.id, nowIso(), id)
      .run()
    return jsonError('用户名已被占用，申请已自动拒绝', 409)
  }

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO users (username, nickname, password_hash, password_salt, role)
         VALUES (?, ?, ?, ?, 'member')`,
      ).bind(app_.username, app_.nickname, app_.password_hash, app_.password_salt),
      c.env.DB.prepare(
        `UPDATE applications SET status = 'approved', reviewed_by = ?, reviewed_at = ? WHERE id = ?`,
      ).bind(admin.id, nowIso(), id),
    ])
  } catch (err) {
    // 并发下用户名被占用：与上述检查到已占用时保持一致，自动拒绝申请
    if (err instanceof Error && /unique constraint/i.test(err.message)) {
      await c.env.DB.prepare(
        `UPDATE applications SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ? AND status = 'pending'`,
      )
        .bind(admin.id, nowIso(), id)
        .run()
      return jsonError('用户名已被占用，申请已自动拒绝', 409)
    }
    throw err
  }

  return c.json({ ok: true, message: `已通过 ${app_.nickname} 的申请` })
})

/** 拒绝申请（管理员） */
app.post('/api/admin/applications/:id/reject', requireAdmin, async (c: Context<AppEnv>) => {
  const admin = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  const result = await c.env.DB.prepare(
    `UPDATE applications SET status = 'rejected', reviewed_by = ?, reviewed_at = ?
     WHERE id = ? AND status = 'pending'`,
  )
    .bind(admin.id, nowIso(), id)
    .run()
  if (result.meta.changes === 0) return jsonError('申请不存在或已处理', 404)
  return c.json({ ok: true })
})

/** 成员列表（管理员） */
app.get('/api/admin/users', requireAdmin, async (c: Context<AppEnv>) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, username, nickname, role, status, avatar, signature, contact, created_at FROM users ORDER BY id ASC`,
  ).all<any>()
  return c.json({ items: results })
})

/** 修改账号信息：昵称 / 用户名 / 角色 / 状态（管理员） */
app.patch('/api/admin/users/:id', requireAdmin, async (c: Context<AppEnv>) => {
  const admin = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (id === admin.id) return jsonError('不能修改自己的账号信息，请到账号设置中修改')
  const body = await c.req.json().catch(() => null)
  const user = await c.env.DB.prepare(`SELECT id FROM users WHERE id = ?`).bind(id).first<any>()
  if (!user) return jsonError('用户不存在', 404)

  if (body?.nickname !== undefined) {
    const nickname = String(body.nickname).trim()
    if (!nickname || nickname.length > 30) return jsonError('昵称不能为空且不超过 30 字')
    await c.env.DB.prepare(`UPDATE users SET nickname = ? WHERE id = ?`).bind(nickname, id).run()
  }
  if (body?.username !== undefined) {
    const username = String(body.username).trim().toLowerCase()
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return jsonError('用户名需为 3-20 位字母、数字或下划线')
    }
    const dup = await c.env.DB.prepare(
      `SELECT 1 FROM users WHERE username = ? AND id != ?`,
    )
      .bind(username, id)
      .first()
    if (dup) return jsonError('该用户名已被其他账号使用')
    await c.env.DB.prepare(`UPDATE users SET username = ? WHERE id = ?`).bind(username, id).run()
  }
  if (body?.role !== undefined) {
    if (!['admin', 'member'].includes(body.role)) return jsonError('角色不合法')
    await c.env.DB.prepare(`UPDATE users SET role = ? WHERE id = ?`).bind(body.role, id).run()
  }
  if (body?.status !== undefined) {
    if (!['active', 'banned'].includes(body.status)) return jsonError('状态不合法')
    await c.env.DB.prepare(`UPDATE users SET status = ? WHERE id = ?`).bind(body.status, id).run()
    if (body.status === 'banned') {
      await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(id).run()
    }
  }
  if (body?.avatar !== undefined) {
    const avatar = String(body.avatar).trim().slice(0, 500)
    await c.env.DB.prepare(`UPDATE users SET avatar = ? WHERE id = ?`).bind(avatar, id).run()
  }
  if (body?.signature !== undefined) {
    const signature = String(body.signature).trim().slice(0, 200)
    await c.env.DB.prepare(`UPDATE users SET signature = ? WHERE id = ?`).bind(signature, id).run()
  }
  if (body?.contact !== undefined) {
    let contact = ''
    if (Array.isArray(body.contact)) {
      contact = JSON.stringify(body.contact).slice(0, 1000)
    } else {
      contact = String(body.contact).trim().slice(0, 1000)
    }
    await c.env.DB.prepare(`UPDATE users SET contact = ? WHERE id = ?`).bind(contact, id).run()
  }
  return c.json({ ok: true, message: '账号信息已更新' })
})

/** 某成员的全部文章（管理员） */
app.get('/api/admin/users/:id/articles', requireAdmin, async (c: Context<AppEnv>) => {
  const id = Number(c.req.param('id'))
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.title, a.category, a.status, a.created_at, a.updated_at,
            u.nickname AS author_name
     FROM articles a JOIN users u ON u.id = a.author_id
     WHERE a.author_id = ? ORDER BY a.updated_at DESC`,
  )
    .bind(id)
    .all<any>()
  return c.json({ items: results })
})

/** 删除成员（管理员，不能删除自己） */
app.delete('/api/admin/users/:id', requireAdmin, async (c: Context<AppEnv>) => {
  const admin = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (id === admin.id) return jsonError('不能删除自己')
  const result = await c.env.DB.prepare(`DELETE FROM users WHERE id = ?`).bind(id).run()
  if (result.meta.changes === 0) return jsonError('用户不存在', 404)
  return c.json({ ok: true })
})

// ─────────────────────────── 邀请码管理（管理员） ───────────────────────────

/** 邀请码列表（管理员） */
app.get('/api/admin/invite-codes', requireAdmin, async (c: Context<AppEnv>) => {
  const { results } = await c.env.DB.prepare(
    `SELECT code, max_uses, used_count, preset_username, preset_nickname, created_by, created_at
     FROM invite_codes ORDER BY created_at DESC`,
  ).all<any>()
  return c.json({ items: results })
})

/** 生成邀请码（管理员）：可设使用次数；可选预置账号（用户名/昵称/密码） */
app.post('/api/admin/invite-codes', requireAdmin, async (c: Context<AppEnv>) => {
  const admin = c.get('user') as SessionUser
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')

  const maxUses = Math.floor(Number(body.maxUses ?? 1))
  if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 100) {
    return jsonError('使用次数需为 1-100 的整数')
  }

  const presetUsername = String(body.presetUsername ?? '').trim().toLowerCase()
  const presetNickname = String(body.presetNickname ?? '').trim()
  const presetPassword = String(body.presetPassword ?? '')
  const hasPreset = !!(presetUsername || presetNickname || presetPassword)
  if (hasPreset && maxUses !== 1) {
    return jsonError('预置账号仅限使用次数为 1 的邀请码', 400)
  }
  if (hasPreset) {
    if (!/^[a-z0-9_]{3,20}$/.test(presetUsername)) {
      return jsonError('预置用户名需为 3-20 位字母、数字或下划线')
    }
    if (!presetNickname || presetNickname.length > 30) {
      return jsonError('预置昵称不能为空且不超过 30 字')
    }
    if (presetPassword.length < 6 || presetPassword.length > 64) {
      return jsonError('预置密码长度需为 6-64 位')
    }
    const taken = await c.env.DB.prepare(
      `SELECT 1 FROM users WHERE username = ? UNION SELECT 1 FROM applications WHERE username = ?`,
    )
      .bind(presetUsername, presetUsername)
      .first()
    if (taken) return jsonError('预置用户名已被占用')
  }

  // 邀请码：自定义或自动生成（去除易混淆字符）
  let code = String(body.code ?? '').trim().toUpperCase()
  if (code) {
    if (!/^[A-Z0-9]{4,20}$/.test(code)) return jsonError('邀请码需为 4-20 位大写字母或数字')
    const dup = await c.env.DB.prepare(`SELECT 1 FROM invite_codes WHERE code = ?`)
      .bind(code)
      .first()
    if (dup) return jsonError('该邀请码已存在')
  } else {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    for (let i = 0; i < 5; i++) {
      code = Array.from(crypto.getRandomValues(new Uint8Array(8)))
        .map((b) => chars[b % chars.length])
        .join('')
      const dup = await c.env.DB.prepare(`SELECT 1 FROM invite_codes WHERE code = ?`)
        .bind(code)
        .first()
      if (!dup) break
    }
  }

  let hash = ''
  let salt = ''
  if (hasPreset) {
    const r = await hashPassword(presetPassword)
    hash = r.hash
    salt = r.salt
  }

  await c.env.DB.prepare(
    `INSERT INTO invite_codes (code, max_uses, preset_username, preset_nickname, preset_password_hash, preset_password_salt, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      code,
      maxUses,
      presetUsername || null,
      presetNickname || null,
      hash || null,
      salt || null,
      admin.id,
    )
    .run()

  return c.json(
    { ok: true, code, message: hasPreset ? '邀请码已生成（已绑定账号）' : '邀请码已生成' },
    201,
  )
})

/** 删除邀请码（管理员） */
app.delete('/api/admin/invite-codes/:code', requireAdmin, async (c: Context<AppEnv>) => {
  const code = (c.req.param('code') ?? '').toUpperCase()
  const result = await c.env.DB.prepare(`DELETE FROM invite_codes WHERE code = ?`).bind(code).run()
  if (result.meta.changes === 0) return jsonError('邀请码不存在', 404)
  return c.json({ ok: true })
})

/** 后台文章列表（管理员看全部；成员看自己的） */
app.get('/api/admin/articles', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const where = user.role === 'admin' ? '' : 'WHERE a.author_id = ?'
  const params = user.role === 'admin' ? [] : [user.id]
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.title, a.category, a.status, a.created_at, a.updated_at,
            u.nickname AS author_name, u.avatar AS author_avatar
     FROM articles a JOIN users u ON u.id = a.author_id
     ${where} ORDER BY a.updated_at DESC`,
  )
    .bind(...params)
    .all<any>()
  return c.json({ items: results })
})

/** 发布 / 下架文章（管理员） */
app.patch('/api/admin/articles/:id/publish', requireAdmin, async (c: Context<AppEnv>) => {
  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const publish = body?.publish === true
  const article = await c.env.DB.prepare(`SELECT id, status FROM articles WHERE id = ?`)
    .bind(id)
    .first<any>()
  if (!article) return jsonError('文章不存在', 404)

  if (publish && article.status !== 'published') {
    await c.env.DB.prepare(
      `UPDATE articles SET status = 'published', published_at = ?, updated_at = ? WHERE id = ?`,
    )
      .bind(nowIso(), nowIso(), id)
      .run()
  } else if (!publish && article.status === 'published') {
    await c.env.DB.prepare(
      `UPDATE articles SET status = 'draft', updated_at = ? WHERE id = ?`,
    )
      .bind(nowIso(), id)
      .run()
  }
  return c.json({ ok: true, message: publish ? '已发布' : '已下架' })
})

/** 重置密码（管理员，为成员生成随机密码返回一次） */
app.post('/api/admin/users/:id/reset-password', requireAdmin, async (c: Context<AppEnv>) => {
  const admin = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (id === admin.id) return jsonError('不能重置自己的密码')
  const user = await c.env.DB.prepare(`SELECT id FROM users WHERE id = ?`).bind(id).first<any>()
  if (!user) return jsonError('用户不存在', 404)

  const newPassword = randomHex(12)
  const { salt, hash } = await hashPassword(newPassword)
  await c.env.DB.prepare(
    `UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?`,
  )
    .bind(hash, salt, id)
    .run()
  await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(id).run()
  return c.json({ ok: true, newPassword })
})

/** 修改自己的密码 */
app.post('/api/auth/change-password', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')
  const oldPassword = String(body.oldPassword ?? '')
  const newPassword = String(body.newPassword ?? '')
  if (newPassword.length < 6 || newPassword.length > 64) return jsonError('新密码长度需为 6-64 位')

  const row = await c.env.DB.prepare(
    `SELECT password_hash, password_salt FROM users WHERE id = ?`,
  )
    .bind(user.id)
    .first<any>()
  if (!row) return jsonError('用户不存在', 404)
  const ok = await verifyPassword(oldPassword, row.password_salt, row.password_hash)
  if (!ok) return jsonError('原密码错误', 401)

  const { salt, hash } = await hashPassword(newPassword)
  const currentToken = getCookie(c, SESSION_COOKIE)
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?`)
      .bind(hash, salt, user.id),
    // 改密后让其他设备的旧会话失效，保留当前会话
    currentToken
      ? c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ? AND token != ?`).bind(
          user.id,
          currentToken,
        )
      : c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id),
  ])
  return c.json({ ok: true, message: '密码已修改' })
})

/** 修改自己的账号信息：昵称、用户名（校验唯一性，排除自己） */
app.patch('/api/auth/profile', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')

  const nickname = String(body.nickname ?? user.nickname).trim()
  if (!nickname || nickname.length > 30) return jsonError('昵称不能为空且不超过 30 字')

  const avatar = String(body.avatar ?? user.avatar ?? '').trim().slice(0, 500)
  const signature = String(body.signature ?? user.signature ?? '').trim().slice(0, 200)
  // 联系方式：支持数组（序列化为 JSON 列表）或纯文本
  let contact = ''
  const rawContact = body.contact ?? user.contact ?? ''
  if (Array.isArray(rawContact)) {
    contact = JSON.stringify(rawContact).slice(0, 1000)
  } else {
    contact = String(rawContact).trim().slice(0, 1000)
  }

  let username = user.username
  if (body.username !== undefined && String(body.username).trim() !== user.username) {
    username = String(body.username).trim().toLowerCase()
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return jsonError('用户名需为 3-20 位字母、数字或下划线')
    }
    const dup = await c.env.DB.prepare(
      `SELECT 1 FROM users WHERE username = ? AND id != ?`,
    )
      .bind(username, user.id)
      .first()
    if (dup) return jsonError('该用户名已被其他账号使用')
  }

  try {
    await c.env.DB.prepare(
      `UPDATE users SET nickname = ?, username = ?, avatar = ?, signature = ?, contact = ? WHERE id = ?`,
    )
      .bind(nickname, username, avatar, signature, contact, user.id)
      .run()
  } catch (err) {
    if (err instanceof Error && /unique constraint/i.test(err.message)) {
      return jsonError('该用户名已被其他账号使用')
    }
    throw err
  }
  return c.json({
    ok: true,
    message: '账号信息已更新',
    user: { ...user, nickname, username, avatar, signature, contact },
  })
})

// ─────────────────────────── 文档库 ───────────────────────────

interface DocRow {
  id: number
  parent_id: number | null
  title: string
  content?: string
  is_folder: number
  author_id: number
  created_at: string
  updated_at: string
}

/** 取整棵文档树（不含正文）。文件夹与文件统一由前端按 parent_id 组装 */
async function queryDocTree(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT d.id, d.parent_id, d.title, d.is_folder, d.author_id, d.updated_at,
              d.cover, d.summary,
              u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar
       FROM docs d LEFT JOIN users u ON u.id = d.author_id
       ORDER BY d.is_folder DESC, d.title COLLATE NOCASE ASC, d.id ASC`,
    )
    .all<any>()
  return results
}

/** 校验标题合法（同级不重名） */
async function checkDocTitle(
  db: D1Database,
  title: string,
  parentId: number | null,
  excludeId?: number,
): Promise<string | null> {
  if (!title || title.length > 60) return '名称不能为空且不超过 60 字'
  const q = excludeId
    ? `SELECT 1 FROM docs WHERE parent_id IS ? AND title = ? AND id != ?`
    : `SELECT 1 FROM docs WHERE parent_id IS ? AND title = ?`
  const dup = await db
    .prepare(q)
    .bind(parentId ?? null, title, ...(excludeId ? [excludeId] : []))
    .first()
  if (dup) return '同级下已存在同名文件或文件夹'
  return null
}

/** 文档列表（公开）
 * - 默认：整棵树（前端按 parent_id 组装；顶层=文档容器 is_folder=1 AND parent_id IS NULL）
 * - ?author=用户名：该用户创建的顶层「文档」（容器，不分页）
 * - ?feed=1：按更新时间列出顶层「文档」（容器，分页）；可与 ?author= 组合过滤作者；?q= 命中标题/概括或内部文件也返回所属文档
 */
app.get('/api/docs', async (c) => {
  const author = (c.req.query('author') ?? '').trim()
  const feed = c.req.query('feed') === '1'
  if (author && !feed) {
    // 某个作者的全部顶层文档（容器）
    const { results } = await c.env.DB.prepare(
      `SELECT d.id, d.parent_id, d.title, d.is_folder, d.author_id, d.created_at, d.updated_at,
              d.cover, d.summary,
              u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar
       FROM docs d JOIN users u ON u.id = d.author_id
       WHERE u.username = ? AND d.is_folder = 1 AND d.parent_id IS NULL
       ORDER BY d.updated_at DESC`,
    )
      .bind(author)
      .all<any>()
    return c.json({ items: results })
  }
  if (feed) {
    const pageSize = Math.min(50, Math.max(1, parseInt(c.req.query('pageSize') ?? '20', 10) || 20))
    const page = Math.max(1, parseInt(c.req.query('page') ?? '1', 10) || 1)
    const q = (c.req.query('q') ?? '').trim().slice(0, 60)
    const like = `%${q}%`
    let where = `d.is_folder = 1 AND d.parent_id IS NULL`
    const bindTail: unknown[] = []
    if (author) {
      where += ` AND u.username = ?`
      bindTail.push(author)
    }
    if (q) {
      // 命中的顶层文档：标题/概括命中自身，或正文命中其内部文件
      const hits = await c.env.DB.prepare(
        `WITH RECURSIVE doc_map(id, doc_id) AS (
           SELECT id, id FROM docs WHERE is_folder = 1 AND parent_id IS NULL
           UNION
           SELECT cc.id, doc_map.doc_id FROM docs cc JOIN doc_map ON cc.parent_id = doc_map.id
         )
         SELECT DISTINCT doc_map.doc_id
         FROM docs d JOIN doc_map ON doc_map.id = d.id
         WHERE d.title LIKE ? OR d.summary LIKE ? OR (d.is_folder = 0 AND d.content LIKE ?)`,
      )
        .bind(like, like, like)
        .all<any>()
      const ids = hits.results.map((r) => Number(r.doc_id))
      if (!ids.length) return c.json({ items: [], total: 0, page, pageSize })
      where += ` AND d.id IN (${ids.map(() => '?').join(',')})`
      bindTail.push(...ids)
    }
    const { results } = await c.env.DB.prepare(
      `SELECT d.id, d.parent_id, d.title, d.is_folder, d.author_id, d.created_at, d.updated_at,
              d.cover, d.summary,
              u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar
       FROM docs d JOIN users u ON u.id = d.author_id
       WHERE ${where}
       ORDER BY d.updated_at DESC
       LIMIT ? OFFSET ?`,
    )
      .bind(...bindTail, pageSize, (page - 1) * pageSize)
      .all<any>()
    const total = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM docs d JOIN users u ON u.id = d.author_id WHERE ${where}`,
    )
      .bind(...bindTail)
      .first<{ n: number }>()
    return c.json({ items: results, total: total?.n ?? 0, page, pageSize })
  }
  const items = await queryDocTree(c.env.DB)
  return c.json({ items })
})

/** 文档搜索（公开）：按「文档（顶层容器）」返回。
 *  文档标题/概括命中，或正文命中其内部任意文件，均返回该文档；
 *  matched_file 字段记录命中的文件标题（自身命中时为 null）。 */
app.get('/api/docs/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim().slice(0, 60)
  if (!q) return c.json({ items: [] })
  const limit = Math.min(20, Math.max(1, parseInt(c.req.query('limit') ?? '10', 10) || 10))
  const like = `%${q}%`

  // 直接命中：文档自身标题/概括
  const direct = await c.env.DB.prepare(
    `SELECT d.id, d.title, d.summary, d.cover, d.updated_at,
            u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar,
            NULL AS matched_file
     FROM docs d JOIN users u ON u.id = d.author_id
     WHERE d.is_folder = 1 AND d.parent_id IS NULL AND (d.title LIKE ? OR d.summary LIKE ?)`,
  )
    .bind(like, like)
    .all<any>()

  // 间接命中：内部文件标题/概括/正文命中 → 所属文档（一文档一条，附首命中文件标题）
  const viaFile = await c.env.DB.prepare(
    `WITH RECURSIVE doc_map(id, doc_id) AS (
       SELECT id, id FROM docs WHERE is_folder = 1 AND parent_id IS NULL
       UNION
       SELECT cc.id, doc_map.doc_id FROM docs cc JOIN doc_map ON cc.parent_id = doc_map.id
     )
     SELECT c.id, c.title, c.summary, c.cover, c.updated_at,
            u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar,
            MIN(f.title) AS matched_file
     FROM docs c
     JOIN users u ON u.id = c.author_id
     JOIN (
       SELECT d.id AS hit_id, d.title, doc_map.doc_id
       FROM docs d JOIN doc_map ON doc_map.id = d.id
       WHERE d.is_folder = 0 AND (d.title LIKE ? OR d.summary LIKE ? OR d.content LIKE ?)
     ) f ON f.doc_id = c.id
     WHERE c.is_folder = 1 AND c.parent_id IS NULL
     GROUP BY c.id, c.title, c.summary, c.cover, c.updated_at, u.nickname, u.username, u.avatar`,
  )
    .bind(like, like, like)
    .all<any>()

  // 合并去重（同一文档同时自身+文件命中时保留 matched_file 线索）
  const map = new Map<number, any>()
  for (const r of direct.results) map.set(Number(r.id), { ...r })
  for (const r of viaFile.results) {
    const id = Number(r.id)
    const prev = map.get(id)
    if (prev && !prev.matched_file) prev.matched_file = r.matched_file
    else if (!prev) map.set(id, { ...r })
  }
  const items = [...map.values()]
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
    .slice(0, limit)
  return c.json({ items })
})

/** 单个文档详情（公开；文件夹返回空正文） */
app.get('/api/docs/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文档不存在', 404)
  const doc = await c.env.DB.prepare(
    `SELECT d.id, d.parent_id, d.title, d.content, d.is_folder, d.author_id, d.created_at, d.updated_at,
            d.cover, d.summary,
            u.nickname AS author_name, u.username AS author_username, u.avatar AS author_avatar,
            u.signature AS author_signature, u.role AS author_role
     FROM docs d LEFT JOIN users u ON u.id = d.author_id
     WHERE d.id = ?`,
  )
    .bind(id)
    .first<any>()
  if (!doc) return jsonError('文档不存在', 404)
  return c.json({ doc })
})

/** 新建（登录用户）：
 * - parent_id = null：创建顶层「文档」（容器，必须有 is_folder=1），可带封面/概括
 * - parent_id = 文档或内部文件夹 id：在其中新建文件（is_folder=0）或文件夹（is_folder=1）
 */
app.post('/api/docs', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')

  const parentId = body.parent_id == null ? null : Number(body.parent_id)
  const title = String(body.title ?? '').trim()
  const isFolder = body.is_folder ? 1 : 0

  if (parentId == null && isFolder === 0) {
    return jsonError('顶层只能创建文档；文件请创建在文档内部')
  }
  if (parentId != null && (!Number.isInteger(parentId) || parentId <= 0)) {
    return jsonError('目标文件夹不存在')
  }
  if (parentId != null) {
    const parent = await c.env.DB.prepare(
      `SELECT id, is_folder, author_id FROM docs WHERE id = ?`,
    )
      .bind(parentId)
      .first<any>()
    if (!parent || parent.is_folder !== 1) return jsonError('只能在文档或文件夹内新建')
    if (user.role !== 'admin' && parent.author_id !== user.id) {
      return jsonError('只有文档创建者或管理员能在这篇文档里新建内容', 403)
    }
  }

  const dup = await checkDocTitle(c.env.DB, title, parentId)
  if (dup) return jsonError(dup)

  const content = isFolder ? '' : String(body.content ?? '')
  if (content.length > 200_000) return jsonError('文档内容过大')
  const cover = String(body.cover ?? '').trim().slice(0, 500)
  const summary = String(body.summary ?? '').trim().slice(0, 300)
  const r = await c.env.DB.prepare(
    `INSERT INTO docs (parent_id, title, content, is_folder, author_id, cover, summary) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(parentId ?? null, title, content, isFolder, user.id, cover, summary)
    .run()

  return c.json({ ok: true, id: r.meta.last_row_id }, 201)
})

/** 更新文档：改名 / 改正文（管理员或创建者） */
app.patch('/api/docs/:id', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文档不存在', 404)

  const doc = await c.env.DB.prepare(
    `SELECT id, parent_id, title, is_folder, author_id FROM docs WHERE id = ?`,
  )
    .bind(id)
    .first<any>()
  if (!doc) return jsonError('文档不存在', 404)
  if (user.role !== 'admin' && doc.author_id !== user.id) {
    return jsonError('只有创建者或管理员可以编辑该文档', 403)
  }

  const body = await c.req.json().catch(() => null)
  if (!body) return jsonError('请求格式错误')

  const updates: string[] = []
  const params: unknown[] = []
  let newParentId: number | null | undefined

  // 移动位置：目标为文档/文件夹；文件不可移到最外层；顶层文档不可被移入其他文档
  if (body.parent_id !== undefined) {
    if (doc.is_folder === 1 && doc.parent_id === null && body.parent_id != null) {
      return jsonError('顶层文档是独立的，不能移入其他文档')
    }
    if (body.parent_id == null) {
      if (doc.is_folder === 0) return jsonError('文件需要放在文档或文件夹内')
      newParentId = null
    } else {
      const targetId = Number(body.parent_id)
      if (!Number.isInteger(targetId) || targetId <= 0) return jsonError('目标文件夹不存在')
      if (targetId === id) return jsonError('不能移动到自身')
      const target = await c.env.DB.prepare(
        `SELECT id, is_folder, author_id FROM docs WHERE id = ?`,
      )
        .bind(targetId)
        .first<any>()
      if (!target || target.is_folder !== 1) return jsonError('目标文件夹不存在')
      if (user.role !== 'admin' && target.author_id !== user.id) {
        return jsonError('只有目标文档创建者或管理员能移入内容', 403)
      }
      const descendant = await c.env.DB.prepare(
        `WITH RECURSIVE sub(id) AS (
           SELECT id FROM docs WHERE parent_id = ?
           UNION
           SELECT d.id FROM docs d JOIN sub s ON d.parent_id = s.id
         )
         SELECT 1 FROM sub WHERE id = ? LIMIT 1`,
      )
        .bind(id, targetId)
        .first()
      if (descendant) return jsonError('不能把节点移动到自己的子节点中')
      newParentId = targetId
    }
  }

  // 改名（若同时移动，按新父节点检查同级重名；只移动时用当前标题重查）
  if (body.title !== undefined) {
    const title = String(body.title ?? '').trim()
    const dup = await checkDocTitle(
      c.env.DB,
      title,
      newParentId !== undefined ? newParentId : doc.parent_id,
      doc.id,
    )
    if (dup) return jsonError(dup)
    updates.push('title = ?')
    params.push(title)
  } else if (newParentId !== undefined) {
    const dup = await checkDocTitle(c.env.DB, doc.title, newParentId, doc.id)
    if (dup) return jsonError(dup)
  }
  // 改正文（仅文件/内容页；文件夹与顶层文档容器没有正文）
  if (body.content !== undefined && doc.is_folder !== 1) {
    const content = String(body.content ?? '')
    if (content.length > 200_000) return jsonError('文档内容过大')
    updates.push('content = ?')
    params.push(content)
  }
  // 封面（可空字符串 = 无封面；顶层文档卡片与文件共用）
  if (body.cover !== undefined) {
    const cover = String(body.cover ?? '').trim()
    if (cover.length > 500) return jsonError('封面地址过长')
    updates.push('cover = ?')
    params.push(cover)
  }
  // 概括（可空；顶层文档卡片展示）
  if (body.summary !== undefined) {
    const summary = String(body.summary ?? '').trim()
    if (summary.length > 300) return jsonError('概括不能超过 300 字')
    updates.push('summary = ?')
    params.push(summary)
  }
  if (newParentId !== undefined) {
    updates.push('parent_id = ?')
    params.push(newParentId)
  }

  if (!updates.length) return jsonError('没有需要更新的内容')
  const updatedAt = nowIso()
  updates.push('updated_at = ?')
  params.push(updatedAt)
  // 成环检查与父节点修改必须原子完成：并发移动 A→B 与 B→A 时，
  // 不能只用前面 SELECT 得到的树状态判断（两条 UPDATE 可能交错执行）。
  const updateSql =
    newParentId != null
      ? `WITH RECURSIVE sub(id) AS (
           SELECT id FROM docs WHERE id = ?
           UNION
           SELECT d.id FROM docs d JOIN sub s ON d.parent_id = s.id
         )
         UPDATE docs SET ${updates.join(', ')}
         WHERE id = ? AND NOT EXISTS (SELECT 1 FROM sub WHERE id = ?)`
      : `UPDATE docs SET ${updates.join(', ')} WHERE id = ?`
  const updateBind =
    newParentId != null ? [id, ...params, id, newParentId] : [...params, id]
  const updateResult = await c.env.DB.prepare(updateSql).bind(...updateBind).run()
  if (newParentId != null && updateResult.meta.changes === 0) {
    return jsonError('不能把节点移动到自己的子节点中')
  }

  // 内容/位置变化时联动刷新旧父节点与新父节点链上的所有祖先更新时间
  const parentIds = [doc.parent_id, newParentId].filter((p): p is number => p != null)
  if (parentIds.length) {
    await c.env.DB.prepare(
      `WITH RECURSIVE up(id) AS (
         SELECT id FROM docs WHERE id IN (${parentIds.map(() => '?').join(',')})
         UNION
         SELECT d.parent_id FROM docs d JOIN up u ON d.id = u.id WHERE d.parent_id IS NOT NULL
       )
       UPDATE docs SET updated_at = ? WHERE id IN (SELECT id FROM up)`,
    )
      .bind(...parentIds, updatedAt)
      .run()
  }
  return c.json({ ok: true })
})

/** 删除文档（管理员或创建者）；文件夹会连同子节点一起删除 */
app.delete('/api/docs/:id', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文档不存在', 404)

  const doc = await c.env.DB.prepare(`SELECT id, author_id, is_folder FROM docs WHERE id = ?`)
    .bind(id)
    .first<any>()
  if (!doc) return jsonError('文档不存在', 404)
  if (user.role !== 'admin' && doc.author_id !== user.id) {
    return jsonError('只有创建者或管理员可以删除该文档', 403)
  }

  // 递归收集子节点（文件夹/文档容器）
  const tree = await c.env.DB.prepare(
    `WITH RECURSIVE tree(id) AS (
       SELECT ?
       UNION
       SELECT d.id FROM docs d JOIN tree t ON d.parent_id = t.id
     )
     SELECT id FROM tree`,
  )
    .bind(id)
    .all<{ id: number }>()
  const ids = tree.results.map((r) => Number(r.id))
  if (!ids.length) return jsonError('文档不存在', 404)
  const ph = ids.map(() => '?').join(',')

  // 递归删除文档节点
  await c.env.DB.prepare(
    `WITH RECURSIVE tree(id) AS (
       SELECT ?
       UNION
       SELECT d.id FROM docs d JOIN tree t ON d.parent_id = t.id
     )
     DELETE FROM docs WHERE id IN (SELECT id FROM tree)`,
  )
    .bind(id)
    .run()
  // 级联清理文档评论与相关通知
  await c.env.DB.prepare(`DELETE FROM doc_comments WHERE doc_id IN (${ph})`).bind(...ids).run()
  await c.env.DB.prepare(`DELETE FROM notifications WHERE doc_id IN (${ph})`).bind(...ids).run()
  return c.json({ ok: true })
})

// ── 文档评论 ──

/** 文档评论列表（公开）。含 parent_id：null=顶层，非 null=回复 */
app.get('/api/docs/:id/comments', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文档不存在', 404)
  const doc = await c.env.DB.prepare(`SELECT id, is_folder FROM docs WHERE id = ?`)
    .bind(id)
    .first<any>()
  if (!doc || doc.is_folder === 1) return jsonError('文档不存在', 404)
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.parent_id, c.content, c.created_at,
            u.username, u.nickname, u.avatar
     FROM doc_comments c JOIN users u ON u.id = c.user_id
     WHERE c.doc_id = ? ORDER BY c.created_at ASC`,
  )
    .bind(id)
    .all<any>()
  return c.json({ items: results })
})

/** 发表文档评论 / 回复（登录用户） */
app.post('/api/docs/:id/comments', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文档不存在', 404)

  const doc = await c.env.DB.prepare(`SELECT id, author_id, is_folder FROM docs WHERE id = ?`)
    .bind(id)
    .first<any>()
  if (!doc || doc.is_folder === 1) return jsonError('文档不存在', 404)

  const body = await c.req.json().catch(() => null)
  const content = String(body?.content ?? '').trim()
  if (!content) return jsonError('评论内容不能为空')
  if (content.length > 500) return jsonError('评论不能超过 500 字')

  // 回复目标（可选）
  let parent: any = null
  const parentId = body?.parent_id == null ? null : Number(body.parent_id)
  if (parentId != null && Number.isInteger(parentId) && parentId > 0) {
    parent = await c.env.DB.prepare(
      `SELECT id, user_id FROM doc_comments WHERE id = ? AND doc_id = ?`,
    )
      .bind(parentId, id)
      .first<any>()
    if (!parent) return jsonError('要回复的评论不存在', 404)
  }

  const result = await c.env.DB.prepare(
    `INSERT INTO doc_comments (doc_id, parent_id, user_id, content) VALUES (?, ?, ?, ?)`,
  )
    .bind(id, parentId ?? null, user.id, content)
    .run()

  // 通知：回复 → 通知被回复者；顶层评论 → 通知文档作者（自己不通知）
  const notifyUserId = parent ? parent.user_id : doc.author_id
  if (notifyUserId !== user.id) {
    await c.env.DB.prepare(
      `INSERT INTO notifications (user_id, type, actor_id, article_id, doc_id, content)
       VALUES (?, ?, ?, NULL, ?, ?)`,
    )
      .bind(notifyUserId, parent ? 'reply' : 'comment', user.id, id, content.slice(0, 120))
      .run()
  }

  return c.json({ ok: true, id: result.meta.last_row_id }, 201)
})

/** 删除文档评论（管理员、评论作者、文档作者可删；回复级联） */
app.delete('/api/doc-comments/:id', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('评论不存在', 404)

  const comment = await c.env.DB.prepare(
    `SELECT c.id, c.user_id, d.author_id
     FROM doc_comments c JOIN docs d ON d.id = c.doc_id
     WHERE c.id = ?`,
  )
    .bind(id)
    .first<any>()
  if (!comment) return jsonError('评论不存在', 404)

  const canDelete =
    user.role === 'admin' || comment.user_id === user.id || comment.author_id === user.id
  if (!canDelete) return jsonError('没有权限', 403)

  await c.env.DB.prepare(
    `WITH RECURSIVE tree(id) AS (
       SELECT ?
       UNION
       SELECT cc.id FROM doc_comments cc JOIN tree t ON cc.parent_id = t.id
     )
     DELETE FROM doc_comments WHERE id IN (SELECT id FROM tree)`,
  )
    .bind(id)
    .run()
  return c.json({ ok: true })
})

// ─────────────────────────── 评论区 ───────────────────────────

/** 评论列表（公开，已发布文章）。含 parent_id：null=顶层评论，非 null=回复 */
app.get('/api/articles/:id/comments', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文章不存在', 404)
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.parent_id, c.content, c.created_at,
            u.username, u.nickname, u.avatar
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.article_id = ? ORDER BY c.created_at ASC`,
  )
    .bind(id)
    .all<any>()
  return c.json({ items: results })
})

/** 发表评论 / 回复（登录用户） */
app.post('/api/articles/:id/comments', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('文章不存在', 404)

  const article = await c.env.DB.prepare(
    `SELECT id, author_id FROM articles WHERE id = ? AND status = 'published'`,
  )
    .bind(id)
    .first<any>()
  if (!article) return jsonError('文章不存在', 404)

  const body = await c.req.json().catch(() => null)
  const content = String(body?.content ?? '').trim()
  if (!content) return jsonError('评论内容不能为空')
  if (content.length > 500) return jsonError('评论不能超过 500 字')

  // 回复目标评论（可选）
  let parent: any = null
  const parentId = body?.parent_id == null ? null : Number(body.parent_id)
  if (parentId != null && Number.isInteger(parentId) && parentId > 0) {
    parent = await c.env.DB.prepare(
      `SELECT id, user_id FROM comments WHERE id = ? AND article_id = ?`,
    )
      .bind(parentId, id)
      .first<any>()
    if (!parent) return jsonError('要回复的评论不存在', 404)
  }

  const result = await c.env.DB.prepare(
    `INSERT INTO comments (article_id, user_id, content, parent_id) VALUES (?, ?, ?, ?)`,
  )
    .bind(id, user.id, content, parentId ?? null)
    .run()

  // 通知逻辑：
  //  - 回复评论 → 通知被回复的评论作者（自己回复自己不通知）
  //  - 顶层评论 → 通知文章作者（作者评论自己的文章不通知）
  if (parent) {
    if (parent.user_id !== user.id) {
      await c.env.DB.prepare(
        `INSERT INTO notifications (user_id, type, actor_id, article_id, content)
         VALUES (?, 'reply', ?, ?, ?)`,
      )
        .bind(parent.user_id, user.id, id, content.slice(0, 120))
        .run()
    }
  } else if (article.author_id !== user.id) {
    await c.env.DB.prepare(
      `INSERT INTO notifications (user_id, type, actor_id, article_id, content)
       VALUES (?, 'comment', ?, ?, ?)`,
    )
      .bind(article.author_id, user.id, id, content.slice(0, 120))
      .run()
  }

  return c.json({ ok: true, id: result.meta.last_row_id }, 201)
})

/** 删除评论（管理员、文章作者、评论作者可删；回复会被一并删除） */
app.delete('/api/comments/:id', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return jsonError('评论不存在', 404)

  const comment = await c.env.DB.prepare(
    `SELECT c.id, c.user_id, a.author_id
     FROM comments c JOIN articles a ON a.id = c.article_id
     WHERE c.id = ?`,
  )
    .bind(id)
    .first<any>()
  if (!comment) return jsonError('评论不存在', 404)

  const canDelete =
    user.role === 'admin' || comment.user_id === user.id || comment.author_id === user.id
  if (!canDelete) return jsonError('没有权限', 403)

  // 递归删除该评论及其全部后代回复
  await c.env.DB.prepare(
    `WITH RECURSIVE tree(id) AS (
       SELECT ?
       UNION
       SELECT cc.id FROM comments cc JOIN tree t ON cc.parent_id = t.id
     )
     DELETE FROM comments WHERE id IN (SELECT id FROM tree)`,
  )
    .bind(id)
    .run()
  return c.json({ ok: true })
})

// ─────────────────────────── 消息通知 ───────────────────────────

/** 未读消息数（登录） */
app.get('/api/notifications/unread-count', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  const row = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL`,
  )
    .bind(user.id)
    .first<{ n: number }>()
  return c.json({ count: row?.n ?? 0 })
})

/** 消息列表（登录，进入时惰性清理昨天及以前的已读消息） */
app.get('/api/notifications', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser

  // 本地零点自动清理已读消息（过了 0 点后首次访问生效）
  const now = new Date()
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
  await c.env.DB.prepare(
    `DELETE FROM notifications WHERE user_id = ? AND read_at IS NOT NULL AND created_at < ?`,
  )
    .bind(user.id, midnight)
    .run()

  const { results } = await c.env.DB.prepare(
    `SELECT n.id, n.type, n.content, n.read_at, n.created_at,
            n.article_id, a.title AS article_title,
            n.doc_id, d.title AS doc_title,
            u.nickname AS actor_name, u.avatar AS actor_avatar
     FROM notifications n
     LEFT JOIN articles a ON a.id = n.article_id
     LEFT JOIN docs d ON d.id = n.doc_id
     LEFT JOIN users u ON u.id = n.actor_id
     WHERE n.user_id = ?
     ORDER BY n.created_at DESC LIMIT 100`,
  )
    .bind(user.id)
    .all<any>()
  return c.json({ items: results })
})

/** 全部标记已读（登录） */
app.post('/api/notifications/read-all', requireUser, async (c: Context<AppEnv>) => {
  const user = c.get('user') as SessionUser
  await c.env.DB.prepare(
    `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL`,
  )
    .bind(nowIso(), user.id)
    .run()
  return c.json({ ok: true })
})

// ─────────────────────────── 定时清理任务（每天 0 点） ───────────────────────────

/** 自动清理垃圾数据：只删纯垃圾，不动用户资产（草稿、图片等） */
async function cleanup(env: Env) {
  const now = new Date()
  // 本地时区当天 0 点
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
  // 30 天前
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString()
  // 在线状态：7 天前的 tab / 锚点都是死数据
  const presenceCutoff = Date.now() - 7 * 86_400_000

  // 1. 过期会话
  await env.DB.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(now.toISOString()).run()
  // 2. 超过 30 天的被拒绝申请
  await env.DB.prepare(
    `DELETE FROM applications WHERE status = 'rejected' AND created_at < ?`,
  )
    .bind(thirtyDaysAgo)
    .run()
  // 3. 昨天及以前的已读通知
  await env.DB.prepare(
    `DELETE FROM notifications WHERE read_at IS NOT NULL AND created_at < ?`,
  )
    .bind(midnight)
    .run()
  // 4. 已用完且创建超过 30 天的邀请码（留足并发注册/退款窗口）
  await env.DB.prepare(
    `DELETE FROM invite_codes WHERE used_count >= max_uses AND created_at < ?`,
  )
    .bind(thirtyDaysAgo)
    .run()
  // 5. 过期的在线标签页与排序锚点
  await env.DB.prepare(`DELETE FROM presence_tabs WHERE last_seen < ?`)
    .bind(presenceCutoff)
    .run()
  await env.DB.prepare(`DELETE FROM presence_users WHERE last_seen < ?`)
    .bind(presenceCutoff)
    .run()
}

/** 手动触发清理（密钥保护：X-Cron-Secret 头，本地测试与生产手动触发用） */
app.post('/api/cron/cleanup', async (c) => {
  const secret = c.req.header('X-Cron-Secret') ?? ''
  if (!c.env.CRON_SECRET || secret !== c.env.CRON_SECRET) {
    return jsonError('未授权', 403)
  }
  await cleanup(c.env)
  return c.json({ ok: true, message: '清理完成' })
})

app.notFound((c) => jsonError('接口不存在', 404))

export default {
  fetch: app.fetch,
  scheduled: async (controller: ScheduledController, env: Env) => {
    await cleanup(env)
  },
}
