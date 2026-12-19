import { defineStore } from 'pinia'
import { api } from '@/api'
import type { User } from '@/types'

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
            this.user = null
            this.loaded = true
          }
        } finally {
          fetchMePromise = null
        }
      })()
      return fetchMePromise
    },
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
