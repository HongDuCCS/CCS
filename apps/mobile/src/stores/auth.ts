import { defineStore } from 'pinia'
import { api } from '@/api'
import type { User } from '@/types'

// 并发导航可能同时触发 fetchMe，共享同一次请求，避免重复请求与状态错乱
let fetchMePromise: Promise<void> | null = null

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as User | null,
    loaded: false,
  }),
  getters: {
    isLoggedIn: (s) => !!s.user,
    isAdmin: (s) => s.user?.role === 'admin',
  },
  actions: {
    async fetchMe() {
      if (fetchMePromise) return fetchMePromise
      fetchMePromise = (async () => {
        try {
          const data = await api.get<{ user: User | null }>('/api/auth/me')
          this.user = data.user
          this.loaded = true
        } catch (e) {
          const status = (e as { status?: number }).status ?? 0
          if (status === 401 || status === 404) {
            // 明确的「未登录/不存在」才清空
            this.user = null
            this.loaded = true
          }
          // 网络/服务错误：保留当前登录态与 loaded=false，下次导航或网络恢复时重试
        } finally {
          fetchMePromise = null
        }
      })()
      return fetchMePromise
    },
    /** 会话失效时清空全局登录态（由统一未授权回调调用） */
    clearSession() {
      this.user = null
      this.loaded = true
    },
    async login(username: string, password: string) {
      const data = await api.post<{ user: User }>('/api/auth/login', { username, password })
      this.user = data.user
    },
    async logout() {
      await api.post('/api/auth/logout').catch(() => {})
      this.user = null
      this.loaded = true
    },
    async updateProfile(nickname: string, username: string, avatar = '', signature = '', contact = '') {
      const data = await api.patch<{ user: User }>('/api/auth/profile', {
        nickname,
        username,
        avatar,
        signature,
        contact,
      })
      this.user = data.user
    },
  },
})
