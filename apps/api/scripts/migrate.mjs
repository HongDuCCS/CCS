// D1 迁移执行脚本（跨平台 / 跨运行时）
//
// 用法：node scripts/migrate.mjs <local|remote>
//   local  ：初始化本地数据库（默认 wrangler；workerd 跑不动的系统自动改用 lopata）
//   remote ：初始化线上数据库（只能 wrangler，需要先 wrangler login）
// 强制指定运行时：CCS_RUNNER=wrangler 或 CCS_RUNNER=lopata
//
// 0003/0004/0008/0010 为 ALTER TABLE（非幂等），重复执行报“列已存在”时视为已应用并跳过
import { readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertRunnerAvailable,
  chooseRunner,
  describeRunner,
  runSync,
} from './local-runtime.mjs'

const mode = process.argv[2] === 'remote' ? 'remote' : 'local'

// lopata 只有本地模拟，线上迁移必须走 wrangler
const runner = mode === 'remote' ? 'wrangler' : chooseRunner()
if (mode === 'remote' && process.env.CCS_RUNNER === 'lopata') {
  process.stdout.write('提示：线上迁移只能使用 wrangler，已忽略 CCS_RUNNER=lopata\n')
}
assertRunnerAvailable(runner)

const migrationsDir = resolve(dirname(fileURLToPath(import.meta.url)), '../migrations')

const files = readdirSync(migrationsDir)
  .filter(f => f.endsWith('.sql'))
  .sort()

const tolerant = new Set([
  '0003_user_profile.sql',
  '0004_user_contact.sql',
  '0008_comments_reply.sql',
  '0010_doc_meta.sql',
])

process.stdout.write(
  `\n${describeRunner(runner)}\n迁移目标：${mode === 'local' ? '本地数据库' : '线上数据库'} ccs-db\n`,
)

for (const file of files) {
  process.stdout.write(`\n=== 执行 ${file} ===\n`)
  const sqlFile = `./migrations/${file}`
  const args =
    runner === 'wrangler'
      ? ['d1', 'execute', 'ccs-db', mode === 'remote' ? '--remote' : '--local', '--yes', '--file', sqlFile]
      : ['d1', 'execute', 'ccs-db', '--file', sqlFile]

  const tolerantFile = tolerant.has(file)
  const { status, stderr } = runSync(runner, args, {
    cwd: resolve(migrationsDir, '..'),
    // 可容忍的文件先不打印 stderr，避免重复执行时刷一屏“列已存在”的堆栈
    quietStderr: tolerantFile,
  })
  if (status !== 0) {
    // 只放行“列已存在”（重复执行 ALTER TABLE）这一种错误；
    // 同样的文件里如果出现语法错误、no such table、约束冲突等，必须终止，
    // 否则会被误当成“已应用”而掩盖问题。
    const isDuplicateColumn = /duplicate column name/i.test(stderr)
    if (tolerantFile && isDuplicateColumn) {
      process.stdout.write(`\n${file} 已应用过（列已存在），跳过\n`)
    } else {
      if (tolerantFile && stderr) process.stderr.write(stderr)
      const hint = tolerantFile
        ? '（该文件本可容忍“列已存在”，但这次是其它错误，不能跳过）'
        : ''
      process.stderr.write(`\n迁移 ${file} 失败（退出码 ${status}）${hint}\n`)
      process.exit(status)
    }
  }
}

process.stdout.write(
  `\n全部迁移完成 ✅（${runner === 'lopata' ? 'lopata 本地数据在 apps/api/.lopata/d1/' : 'wrangler 本地数据在 apps/api/.wrangler/state/'}）\n`,
)
