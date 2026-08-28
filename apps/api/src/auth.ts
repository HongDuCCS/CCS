// 密码哈希与会话管理（纯 WebCrypto，可在 Cloudflare Workers 中运行）

export const SESSION_COOKIE = 'ccs_session'
export const SESSION_TTL_DAYS = 30
export const PBKDF2_ITERATIONS = 100_000

export interface SessionUser {
  id: number
  username: string
  nickname: string
  role: 'admin' | 'member'
  status: string
  avatar?: string
  signature?: string
  contact?: string
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function randomHex(length: number): string {
  const buf = new Uint8Array(length / 2)
  crypto.getRandomValues(buf)
  return bytesToHex(buf)
}

export function createSessionToken(): string {
  return randomHex(64)
}

export async function hashPassword(
  password: string,
  saltHex?: string,
): Promise<{ salt: string; hash: string }> {
  const salt = saltHex ?? randomHex(32)
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256,
  )
  return { salt, hash: bytesToHex(new Uint8Array(bits)) }
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHash: string,
): Promise<boolean> {
  const { hash } = await hashPassword(password, saltHex)
  if (hash.length !== expectedHash.length) return false
  let diff = 0
  for (let i = 0; i < hash.length; i++) {
    diff |= hash.charCodeAt(i) ^ expectedHash.charCodeAt(i)
  }
  return diff === 0
}
