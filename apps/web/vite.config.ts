import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    // 不解析 exports 的 development 条件：
    // micromark-extension-gfm-footnote@1.0.0 的 dev 分支会引入 power-assert
    // （依赖 core-js / acorn@5 等远古包），导致 vite 预构建报错。
    // 去掉后 fallback 到 default 分支（生产代码，不含 power-assert）。
    conditions: ['module', 'browser', 'import', 'default'],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8088',
        changeOrigin: true,
      },
      '/images': {
        target: 'http://127.0.0.1:8088',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})
