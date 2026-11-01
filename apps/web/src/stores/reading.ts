import { defineStore } from 'pinia'

// 文章阅读上下文：详情页把标题、评论数、编辑权限同步给全局导航栏
export const useReadingStore = defineStore('reading', {
  state: () => ({
    title: '',
    articleId: null as number | null,
    commentCount: 0,
    canEdit: false,
  }),
  actions: {
    setTitle(title: string) {
      this.title = title
    },
    setArticle(payload: {
      id: number
      title: string
      commentCount: number
      canEdit: boolean
    }) {
      this.articleId = payload.id
      this.title = payload.title
      this.commentCount = payload.commentCount
      this.canEdit = payload.canEdit
    },
    setCommentCount(count: number) {
      this.commentCount = count
    },
    setCanEdit(value: boolean) {
      this.canEdit = value
    },
    clear() {
      this.title = ''
      this.articleId = null
      this.commentCount = 0
      this.canEdit = false
    },
  },
})
