import { defineStore } from 'pinia'

// 文章阅读上下文：详情页把标题同步给全局导航栏阅读条
export const useReadingStore = defineStore('reading', {
  state: () => ({
    title: '',
  }),
  actions: {
    setTitle(title: string) {
      this.title = title
    },
    clear() {
      this.title = ''
    },
  },
})
