import { defineStore } from 'pinia'

export type Theme = 'light' | 'dark'

const THEME_KEY = 'ccs-theme'

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

export const useThemeStore = defineStore('theme', {
  state: () => ({
    theme: 'light' as Theme,
  }),
  getters: {
    isDark: (s) => s.theme === 'dark',
  },
  actions: {
    /** 初始化：读取本地保存的主题，默认浅色 */
    init() {
      const saved = localStorage.getItem(THEME_KEY)
      this.theme = saved === 'dark' ? 'dark' : 'light'
      apply(this.theme)
    },
    toggle() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark'
      localStorage.setItem(THEME_KEY, this.theme)
      apply(this.theme)
    },
  },
})
