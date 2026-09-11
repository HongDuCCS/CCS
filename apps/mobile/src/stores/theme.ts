import { defineStore } from 'pinia'

export type ThemeMode = 'system' | 'light' | 'dark'

const MODE_KEY = 'ccs-theme-mode'

function systemPrefersDark(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

function apply(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark)
}

/**
 * 移动端主题：
 * - 默认跟随系统深浅色；
 * - 手动切换后记住选择（存入 localStorage，键与桌面版 ccs-theme 兼容，
 *   将来若与桌面站同源部署可共享记忆）；
 * - 配色变量与桌面版完全同一套（style.css 中 :root / html.dark）。
 */
export const useThemeStore = defineStore('theme', {
  state: () => ({
    mode: 'system' as ThemeMode,
  }),
  getters: {
    isDark(): boolean {
      if (this.mode === 'dark') return true
      if (this.mode === 'light') return false
      return systemPrefersDark()
    },
  },
  actions: {
    init() {
      const saved = localStorage.getItem(MODE_KEY)
      this.mode =
        saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
      apply(this.isDark)
      // 跟随系统时，系统深浅色变化即时生效
      window
        .matchMedia('(prefers-color-scheme: dark)')
        .addEventListener?.('change', () => {
          if (this.mode === 'system') apply(this.isDark)
        })
    },
    setMode(mode: ThemeMode) {
      this.mode = mode
      localStorage.setItem(MODE_KEY, mode)
      if (mode !== 'system') localStorage.setItem('ccs-theme', mode)
      apply(this.isDark)
    },
    /** 快捷切换：浅色 ⇄ 深色（跟随系统时按当前实际效果反向切换） */
    toggle() {
      this.setMode(this.isDark ? 'light' : 'dark')
    },
  },
})
