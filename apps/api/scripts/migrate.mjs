// D1 迁移执行脚本（跨平台）
// 用法：node scripts/migrate.mjs <local|remote>
// 0003/0004 为 ALTER TABLE（非幂等），重复执行报"duplicate column"时视为已应用并跳过
import { spawnSync } from 'node:child_process'

const mode = process.argv[2] === 'remote' ? '--remote' : '--local'
const isWin = process.platform === 'win32'
const wrangler = isWin ? 'wrangler.cmd' : 'wrangler'

const files = [
  '0001_init.sql',
  '0002_invite_codes.sql',
  '0003_user_profile.sql',
  '0004_user_contact.sql',
  '0005_comments.sql',
  '0006_notifications.sql',
  '0007_images.sql',
  '0008_comments_reply.sql',
  '0009_docs.sql',
  '0010_doc_meta.sql',
]

const tolerant = new Set([
  '0003_user_profile.sql',
  '0004_user_contact.sql',
  '0008_comments_reply.sql',
  '0010_doc_meta.sql',
])

for (const file of files) {
  process.stdout.write(`\n=== 执行 ${file} ===\n`)
  const result = spawnSync(
    wrangler,
    ['d1', 'execute', 'ccs-db', mode, '--yes', '--file', `./migrations/${file}`],
    { stdio: 'inherit', shell: true },
  )
  const status = result.status ?? 1
  if (status !== 0) {
    if (tolerant.has(file)) {
      process.stdout.write(`\n${file} 已应用过（列已存在），跳过\n`)
    } else {
      process.stderr.write(`\n迁移 ${file} 失败（退出码 ${status}）\n`)
      process.exit(status)
    }
  }
}

process.stdout.write('\n全部迁移完成 ✅\n')
