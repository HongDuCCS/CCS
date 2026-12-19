// 创建或重置管理员账号（不把密码写进仓库/迁移）。
//
// 用法：
//   CCS_ADMIN_PASSWORD='<新密码>' pnpm --filter @ccs/api admin:create
//   CCS_ADMIN_PASSWORD='<新密码>' pnpm --filter @ccs/api admin:create --remote
// 可选：CCS_ADMIN_USERNAME（默认 admin）、CCS_ADMIN_NICKNAME（默认 管理员）
// 本地运行时选择与迁移脚本一致，可用 CCS_RUNNER=lopata 强制走 lopata。
import { randomBytes } from 'node:crypto'
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertRunnerAvailable,
  chooseRunner,
  describeRunner,
  runSync,
} from './local-runtime.mjs'

const args = process.argv.slice(2)
const remote = args.includes('--remote')
const positional = args.filter((a) => !a.startsWith('--'))
const username = String(positional[0] ?? process.env.CCS_ADMIN_USERNAME ?? 'admin')
  .trim()
  .toLowerCase()
const nickname = String(process.env.CCS_ADMIN_NICKNAME ?? '管理员').trim() || '管理员'
const password = process.env.CCS_ADMIN_PASSWORD ?? ''

if (!/^[a-z0-9_]{3,20}$/.test(username)) {
  console.error('用户名需为 3-20 位字母、数字或下划线')
  process.exit(1)
}
if (password.length < 6 || password.length > 64) {
  console.error('请通过环境变量 CCS_ADMIN_PASSWORD 提供 6-64 位密码')
  process.exit(1)
}
if (nickname.length > 30) {
  console.error('昵称不能超过 30 字')
  process.exit(1)
}

const encoder = new TextEncoder()
const salt = randomBytes(16).toString('hex')
const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
  'deriveBits',
])
const bits = await crypto.subtle.deriveBits(
  { name: 'PBKDF2', salt: Buffer.from(salt, 'hex'), iterations: 100_000, hash: 'SHA-256' },
  key,
  256,
)
const hash = Buffer.from(bits).toString('hex')
const sqlEscape = (value) => value.replace(/'/g, "''")

const sql = `INSERT INTO users (username, nickname, password_hash, password_salt, role, status)
VALUES ('${sqlEscape(username)}', '${sqlEscape(nickname)}', '${hash}', '${salt}', 'admin', 'active')
ON CONFLICT(username) DO UPDATE SET
  nickname = excluded.nickname,
  password_hash = excluded.password_hash,
  password_salt = excluded.password_salt,
  role = 'admin',
  status = 'active';
DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = '${sqlEscape(username)}');
`

// 远端迁移只能走 wrangler；本地与 migrate.mjs 使用同一套运行时选择
const runner = remote ? 'wrangler' : chooseRunner()
if (remote && process.env.CCS_RUNNER === 'lopata') {
  console.log('提示：远程操作只能使用 wrangler，已忽略 CCS_RUNNER=lopata')
}
assertRunnerAvailable(runner)

// 临时 SQL 放在 apps/api/.ccs-tmp 下并用相对路径传入：
// Windows 下 wrangler.cmd 经 shell 执行时，绝对临时路径含空格会被拆分。
const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const tmpDir = join(apiDir, '.ccs-tmp')
mkdirSync(tmpDir, { recursive: true })
const sqlFileName = `admin-${process.pid}-${Date.now()}.sql`
const sqlFileAbs = join(tmpDir, sqlFileName)
const sqlFileArg = `.ccs-tmp/${sqlFileName}`
writeFileSync(sqlFileAbs, sql, { mode: 0o600 })
const d1Args =
  runner === 'wrangler'
    ? ['d1', 'execute', 'ccs-db', remote ? '--remote' : '--local', '--yes', '--file', sqlFileArg]
    : ['d1', 'execute', 'ccs-db', '--file', sqlFileArg]

console.log(`${describeRunner(runner)}`)
console.log(`目标：${remote ? '线上数据库' : '本地数据库'} ccs-db`)
const { status, stderr } = runSync(runner, d1Args, { cwd: apiDir })
try {
  unlinkSync(sqlFileAbs)
} catch {
  // 临时文件清理失败不影响结果
}

if (status !== 0) {
  if (stderr) process.stderr.write(stderr)
  console.error(`管理员创建/重置失败（退出码 ${status}）`)
  process.exit(status)
}
console.log(`管理员 ${username} 已创建/重置，旧会话已清理`);
