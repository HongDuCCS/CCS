import { defineStore } from 'pinia'
import { api } from '@/api'
import type { User } from '@/types'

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
      try {
        const data = await api.get<{ user: User | null }>('/api/auth/me')
        this.user = data.user
      } catch {
        this.user = null
      } finally {
        this.loaded = true
      }
    },
    async login(username: string, password: string) {
      const data = await api.post<{ user: User }>('/api/auth/login', { username, password })
      this.user = data.user
    },
    async logout() {
      await api.post('/api/auth/logout').catch(() => {})
      this.user = null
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
