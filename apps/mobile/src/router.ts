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
    // ── 加入：自主申请 / 邀请码 ──
    {
      path: '/apply',
      name: 'apply',
      component: () => import('@/views/ApplyView.vue'),
    },
    {
      path: '/invite/:code',
      name: 'invite',
      component: () => import('@/views/InviteJoinView.vue'),
      meta: { tab: false },
    },
    // ── 写作（底部导航「写文章」入口）──
    {
      path: '/write',
      name: 'write',
      component: () => import('@/views/ArticleEditView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/write/:id',
      name: 'write-edit',
      component: () => import('@/views/ArticleEditView.vue'),
      meta: { requiresAuth: true, tab: false },
    },
    {
      path: '/my-articles',
      name: 'my-articles',
      component: () => import('@/views/MyArticlesView.vue'),
      meta: { requiresAuth: true },
    },
    // ── 管理后台（仅管理员）──
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/admin/AdminHomeView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/articles',
      name: 'admin-articles',
      component: () => import('@/views/admin/AdminArticlesView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/applications',
      name: 'admin-applications',
      component: () => import('@/views/admin/AdminApplicationsView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/users',
      name: 'admin-users',
      component: () => import('@/views/admin/AdminUsersView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/invites',
      name: 'admin-invites',
      component: () => import('@/views/admin/AdminInvitesView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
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
  // 后台页面仅管理员可进，其他人静默回到「我的」
  if (to.meta.requiresAdmin && !auth.isAdmin) {
    return { name: 'profile' }
  }
  return true
})

export default router
