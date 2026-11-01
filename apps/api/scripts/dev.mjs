// 启动后端开发服务器（默认 http://127.0.0.1:8088）
//
// 默认用 `wrangler dev`（workerd）；在无法运行 workerd 的系统（如 macOS 12 Monterey）
// 上自动改用 `lopata dev`（Bun），两者都读取 wrangler.toml，绑定行为一致。
// 强制指定：CCS_RUNNER=wrangler / CCS_RUNNER=lopata
// 额外参数原样透传，例如：pnpm dev:api --port 9000
import {
  assertRunnerAvailable,
  chooseRunner,
  describeRunner,
  runForeground,
} from './local-runtime.mjs'

const runner = chooseRunner()
assertRunnerAvailable(runner)

const DEFAULT_PORT = '8088'
const passthrough = process.argv.slice(2).filter(a => a !== '--')
const args = ['dev', ...passthrough]
if (!passthrough.some(a => a === '--port' || a.startsWith('--port='))) {
  args.push('--port', DEFAULT_PORT)
}
// lopata 默认只监听 [::1]，而前端 vite 代理写的是 127.0.0.1:8088，
// 这里显式绑 IPv4，与 wrangler dev 的默认行为保持一致。
if (runner === 'lopata' && !passthrough.some(a => a === '--listen' || a.startsWith('--listen='))) {
  args.push('--listen', '127.0.0.1')
}

console.log(`\n${describeRunner(runner)}\n`)
runForeground(runner, args)
