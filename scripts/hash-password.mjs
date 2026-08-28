// 生成 PBKDF2-SHA256 密码哈希，参数与 apps/api/src/auth.ts 完全一致
// 用法: node scripts/hash-password.mjs <password> [saltHex]
import { randomBytes } from 'node:crypto'

const password = process.argv[2] ?? 'admin123'
const saltHex = process.argv[3] ?? randomBytes(16).toString('hex')

const enc = new TextEncoder()
const key = await crypto.subtle.importKey(
  'raw',
  enc.encode(password),
  'PBKDF2',
  false,
  ['deriveBits'],
)
const bits = await crypto.subtle.deriveBits(
  {
    name: 'PBKDF2',
    salt: Buffer.from(saltHex, 'hex'),
    iterations: 100_000,
    hash: 'SHA-256',
  },
  key,
  256,
)
const hash = Buffer.from(bits).toString('hex')

console.log(JSON.stringify({ salt: saltHex, hash, password }, null, 2))
