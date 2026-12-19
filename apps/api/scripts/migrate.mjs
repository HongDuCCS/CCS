// D1 迁移执行脚本（跨平台 / 跨运行时）
//
// 用法：node scripts/migrate.mjs <local|remote>
//   local  ：初始化本地数据库（默认 wrangler；workerd 跑不动的系统自动改用 lopata）
//   remote ：初始化线上数据库（只能 wrangler，需要先 wrangler login）
// 强制指定运行时：CCS_RUNNER=wrangler 或 CCS_RUNNER=lopata
//
// 0003/0004/0008/0010 为 ALTER TABLE（非幂等），重复执行报“列已存在”时视为已应用并跳过
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertRunnerAvailable,
  chooseRunner,
  describeRunner,
  runSync,
} from './local-runtime.mjs'

const modeArg = process.argv[2] ?? 'local'
if (modeArg !== 'local' && modeArg !== 'remote') {
  console.error('用法: node scripts/migrate.mjs <local|remote>')
  process.exit(1)
}
const mode = modeArg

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

function d1Args(filePath) {
  return runner === 'wrangler'
    ? ['d1', 'execute', 'ccs-db', mode === 'remote' ? '--remote' : '--local', '--yes', '--file', filePath]
    : ['d1', 'execute', 'ccs-db', '--file', filePath]
}

/** 按分号拆分 SQL 语句，跳过字符串与 -- 行注释中的分号 */
function splitSqlStatements(sql) {
  const statements = []
  let current = ''
  let quote = null
  let inLineComment = false
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    const next = sql[i + 1]
    if (inLineComment) {
      current += ch
      if (ch === '\n') inLineComment = false
      continue
    }
    if (quote) {
      current += ch
      if (ch === quote) {
        if (next === quote) {
          current += next
          i++
        } else {
          quote = null
        }
      }
      continue
    }
    if (ch === '-' && next === '-') {
      inLineComment = true
      current += ch + next
      i++
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch
      current += ch
      continue
    }
    if (ch === ';') {
      if (current.trim()) statements.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  if (current.trim()) statements.push(current.trim())
  return statements
}

for (const file of files) {
  process.stdout.write(`\n=== 执行 ${file} ===\n`)
  const tolerantFile = tolerant.has(file)
  const { status, stderr } = runSync(runner, d1Args(`./migrations/${file}`), {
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
      // 整文件失败时改为逐条补齐：只跳过真正“列已存在”的语句，
      // 这样同文件里后续未执行的 CREATE/ALTER 不会被一起跳过。
      const statements = splitSqlStatements(readFileSync(resolve(migrationsDir, file), 'utf8'))
      // 临时 SQL 放在 apps/api/.ccs-tmp 下并用相对路径传入，避免 Windows shell 拆分含空格的绝对路径
      const tmpDir = resolve(migrationsDir, '..', '.ccs-tmp')
      mkdirSync(tmpDir, { recursive: true })
      let skipped = 0
      for (let i = 0; i < statements.length; i++) {
        const tmpName = `migration-${process.pid}-${Date.now()}-${i}.sql`
        const tmpFileAbs = join(tmpDir, tmpName)
        writeFileSync(tmpFileAbs, statements[i], { mode: 0o600 })
        const result = runSync(runner, d1Args(`./.ccs-tmp/${tmpName}`), {
          cwd: resolve(migrationsDir, '..'),
          quietStderr: true,
        })
        try {
          unlinkSync(tmpFileAbs)
        } catch {
          // 忽略临时文件清理失败
        }
        if (result.status !== 0) {
          if (/duplicate column name/i.test(result.stderr)) {
            skipped++
            continue
          }
          if (result.stderr) process.stderr.write(result.stderr)
          process.stderr.write(
            `\n迁移 ${file} 第 ${i + 1} 条语句失败（退出码 ${result.status}），不能跳过\n`,
          )
          process.exit(result.status)
        }
      }
      process.stdout.write(`\n${file} 已应用过（列已存在），已逐条检查（跳过 ${skipped} 条）\n`)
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
