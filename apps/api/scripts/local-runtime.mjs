// 本地运行时探测（供 dev.mjs / migrate.mjs 共用）
//
// 背景：本地 `wrangler dev` / `wrangler d1 execute --local` 依赖 workerd
// （Cloudflare Workers 官方运行时）。workerd 的 macOS 构建要求 **macOS 13.5+**，
// 在 macOS 12（Monterey）等旧系统上二进制会直接因 `__libcpp_verbose_abort`
// 符号缺失而无法启动（dyld: Symbol not found），wrangler 只会报
// "Unsupported macOS version"。
//
// 本仓库因此内置 lopata（基于 Bun 的 wrangler dev 替代实现，自带 D1/R2/KV 等
// 绑定，无需 workerd），在本机自动切换：
//   - 能跑 workerd          → wrangler（与线上一致，默认）
//   - 不能跑 workerd        → lopata（Bun）
// 也可用环境变量强制指定：CCS_RUNNER=wrangler / CCS_RUNNER=lopata
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/** workerd 要求的最低 macOS 版本（注意分界线是 13.5，不是 13.0） */
const MINIMUM_MACOS = [13, 5, 0]
/** workerd 的 Linux 构建要求的最低 glibc（Ubuntu 22.04 / Fedora 36 起） */
const MINIMUM_GLIBC = [2, 35]

const isWin = process.platform === 'win32'

/** 读取 macOS 产品版本，如 [12, 6, 0]；非 macOS 或读取失败返回 null */
export function macOSVersion() {
  if (process.platform !== 'darwin') return null
  try {
    const r = spawnSync('sw_vers', ['-productVersion'], { encoding: 'utf8' })
    if (r.status !== 0) return null
    const parts = String(r.stdout).trim().split('.').map(n => Number.parseInt(n, 10))
    if (!parts.length || Number.isNaN(parts[0])) return null
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
  } catch {
    return null
  }
}

function versionLessThan(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x < y
  }
  return false
}

/** 读取 Linux 的 glibc 版本（如 [2, 35]）；musl（Alpine）或非 Linux 返回 null */
export function glibcVersion() {
  if (process.platform !== 'linux') return null
  try {
    const raw = process.report?.getReport?.()?.header?.glibcVersionRuntime
    if (!raw) return null
    const parts = String(raw).split('.').map(n => Number.parseInt(n, 10))
    if (!parts.length || Number.isNaN(parts[0])) return null
    return [parts[0], parts[1] ?? 0]
  } catch {
    return null
  }
}

/** 是否为 musl 发行版（Alpine 等）：workerd 不支持 musl，Bun/lopata 支持 */
export function isMusl() {
  if (process.platform !== 'linux' || glibcVersion()) return false
  try {
    if (existsSync('/etc/alpine-release')) return true
    return readdirSync('/lib').some(f => f.startsWith('ld-musl-'))
  } catch {
    return false
  }
}

/**
 * 当前系统是否能运行 workerd（wrangler 的本地内核）
 *   Windows        → 可以
 *   macOS          → 需 13.5+（13.0~13.4 也不行）
 *   Linux          → 需 glibc 2.35+ 且非 musl
 *   其它平台       → 交给 wrangler，失败时脚本会给出提示
 */
export function workerdSupported() {
  const mac = macOSVersion()
  if (mac) return !versionLessThan(mac, MINIMUM_MACOS)
  if (process.platform === 'linux') {
    const glibc = glibcVersion()
    if (glibc) return !versionLessThan(glibc, MINIMUM_GLIBC)
    return !isMusl()
  }
  return true
}

/** bun 可执行文件 */
export function bunBin() {
  return process.env.BUN || 'bun'
}

export function hasBun() {
  const r = spawnSync(bunBin(), ['--version'], { encoding: 'utf8' })
  return r.status === 0
}

/** 定位 lopata 的 CLI 入口（package 的 bin 是 src/cli.ts，需由 bun 执行） */
export function resolveLopataCli() {
  try {
    const require = createRequire(import.meta.url)
    const entry = require.resolve('lopata') // -> .../lopata/src/index.ts
    const cli = join(dirname(entry), 'cli.ts')
    if (existsSync(cli)) return cli
  } catch {
    // 未安装 lopata
  }
  return null
}

/**
 * 选择本地运行时：'wrangler' 或 'lopata'
 * 优先 CCS_RUNNER 环境变量，其次按 workerd 可用性自动判断。
 */
export function chooseRunner() {
  const forced = (process.env.CCS_RUNNER || '').toLowerCase()
  if (forced === 'wrangler' || forced === 'lopata') return forced
  return workerdSupported() ? 'wrangler' : 'lopata'
}

/** 该运行时是否可用；不可用时给出可操作的中文提示 */
export function assertRunnerAvailable(runner) {
  if (runner === 'wrangler') return
  if (!hasBun()) {
    console.error(
      '\n✘ 需要用 Bun 来运行 lopata，但当前找不到 `bun` 命令。\n' +
        '  安装：curl -fsSL https://bun.sh/install | bash\n' +
        '  （或用 npm：npm i -g bun）安装后重试。\n',
    )
    process.exit(1)
  }
  if (!resolveLopataCli()) {
    console.error(
      '\n✘ 当前系统无法运行 workerd（Cloudflare Workers 官方运行时），' +
        '需要 lopata 作为替代，但依赖里没有 lopata。\n' +
        '  安装：pnpm add -D -w lopata\n',
    )
    process.exit(1)
  }
}

/** 说明为什么选了某个运行时（打印一次即可） */
export function describeRunner(runner) {
  const v = macOSVersion()
  const platformName =
    process.platform === 'win32' ? 'Windows' : process.platform === 'linux' ? 'Linux' : process.platform
  const label = v ? `macOS ${v.join('.')}` : platformName
  if (runner === 'wrangler') return `运行时：wrangler（workerd，与线上一致）· ${label}`
  const reason = v
    ? '低于 workerd 要求的 macOS 13.5'
    : process.platform === 'linux'
      ? 'workerd 需要 glibc ≥ 2.35 且不支持 musl'
      : 'workerd 在当前系统不可用'
  return `运行时：lopata（Bun）· ${label} ${reason}，已自动切换`
}

/** 组装命令行 */
function commandFor(runner, args) {
  if (runner === 'wrangler') {
    // Windows 上 .bin 里是 wrangler.cmd，需要 shell
    return { cmd: isWin ? 'wrangler.cmd' : 'wrangler', args, shell: isWin }
  }
  return { cmd: bunBin(), args: [resolveLopataCli(), ...args], shell: false }
}

/** 命令根本找不到时（PATH 里没有 .bin）给出可操作提示 */
function reportSpawnError(runner, err) {
  if (err && err.code === 'ENOENT') {
    if (runner === 'wrangler') {
      console.error(
        '\n✘ 找不到 wrangler 命令。\n' +
          '  请在仓库根目录执行 `pnpm install`，并用 pnpm 脚本运行：\n' +
          '    pnpm db:migrate:local / pnpm dev:api\n',
      )
    } else {
      console.error(
        '\n✘ 找不到 `bun` 命令（lopata 需要 Bun 运行）。\n' +
          '  安装：curl -fsSL https://bun.sh/install | bash\n' +
          '  （或用 npm：npm i -g bun）\n',
      )
    }
    return
  }
  console.error(`\n✘ 启动失败：${err ? err.message : '未知错误'}\n`)
}

/**
 * 同步执行一条命令。
 * stdout 直接透传；stderr 边打印边收集（迁移脚本要据此判断是不是"列已存在"）。
 * 返回 { status, stderr }
 */
export function runSync(runner, args, options = {}) {
  const { quietStderr = false, ...spawnOptions } = options
  const { cmd, args: fullArgs, shell } = commandFor(runner, args)
  const result = spawnSync(cmd, fullArgs, {
    stdio: ['inherit', 'inherit', 'pipe'],
    shell,
    encoding: 'utf8',
    ...spawnOptions,
  })
  if (result.error) {
    reportSpawnError(runner, result.error)
    return { status: 127, stderr: '' }
  }
  const stderr = result.stderr ?? ''
  // quietStderr：调用方自己判断要不要打印（迁移脚本用它吞掉“列已存在”的噪音）
  if (stderr && !quietStderr) process.stderr.write(stderr)
  return { status: result.status ?? 1, stderr }
}

/** 前台启动长驻进程（dev server），转发 Ctrl+C / kill 信号 */
export function runForeground(runner, args) {
  const { cmd, args: fullArgs, shell } = commandFor(runner, args)
  const child = spawn(cmd, fullArgs, { stdio: 'inherit', shell })

  const forward = signal => () => {
    if (!child.killed) child.kill(signal)
  }
  process.on('SIGINT', forward('SIGINT'))
  process.on('SIGTERM', forward('SIGTERM'))

  child.on('error', err => {
    reportSpawnError(runner, err)
    process.exit(1)
  })
  child.on('exit', (code, signal) => {
    if (signal === 'SIGINT' || signal === 'SIGTERM') process.exit(0)
    process.exit(code ?? 0)
  })
}
