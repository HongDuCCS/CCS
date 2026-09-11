import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { tab: true },
    },
    {
      path: '/category',
      name: 'category',
      component: () => import('@/views/CategoryView.vue'),
      meta: { tab: true },
    },
    {
      path: '/docs',
      name: 'docs',
      component: () => import('@/views/DocsListView.vue'),
      meta: { tab: true },
    },
    {
      path: '/docs/:id',
      name: 'doc',
      component: () => import('@/views/DocView.vue'),
    },
    {
      path: '/docs/:id/file/:fileId',
      name: 'doc-file',
      component: () => import('@/views/DocFileView.vue'),
      // 阅读页沉浸：底部让位给评论输入条
      meta: { tab: false },
    },
    {
      path: '/user/:username',
      name: 'user',
      component: () => import('@/views/UserProfileView.vue'),
    },
    {
      path: '/messages',
      name: 'messages',
      component: () => import('@/views/MessagesView.vue'),
      meta: { tab: true, requiresAuth: true },
    },
    {
      path: '/profile',
      name: 'profile',
      component: () => import('@/views/ProfileView.vue'),
      meta: { tab: true },
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
    },
    {
      path: '/article/:id',
      name: 'article',
      component: () => import('@/views/ArticleView.vue'),
      // 阅读页沉浸：底部让位给评论输入条
      meta: { tab: false },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.loaded) await auth.fetchMe()

  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  return true
})

export default router
