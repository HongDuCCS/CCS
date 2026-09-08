import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    { path: '/about', name: 'about', component: () => import('@/views/AboutView.vue') },
    { path: '/docs', name: 'docs', component: () => import('@/views/DocsView.vue') },
    { path: '/docs/:id', name: 'docs-detail', component: () => import('@/views/DocsView.vue') },
    { path: '/category/:key', name: 'category', component: () => import('@/views/CategoryView.vue') },
    { path: '/article/:id', name: 'article', component: () => import('@/views/ArticleView.vue') },
    { path: '/user/:username', name: 'user-profile', component: () => import('@/views/UserProfileView.vue') },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
    { path: '/apply', name: 'apply', component: () => import('@/views/ApplyView.vue') },
    {
      // 邀请函页（公开，凭链接访问）
      path: '/invite/:code',
      name: 'invite',
      component: () => import('@/views/InviteView.vue'),
    },
    {
      // 消息通知页
      path: '/messages',
      name: 'messages',
      component: () => import('@/views/MessagesView.vue'),
      meta: { requiresAuth: true },
    },
    {
      // 个人设置（个人资料页入口），独立于管理后台
      path: '/settings',
      name: 'settings',
      component: () => import('@/views/admin/SettingsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      // 文章管理（独立页，登录用户可用）
      path: '/articles',
      name: 'articles',
      component: () => import('@/views/admin/ArticlesView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/articles/new',
      name: 'article-new',
      component: () => import('@/views/admin/ArticleEditView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/articles/:id/edit',
      name: 'article-edit',
      component: () => import('@/views/admin/ArticleEditView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/admin',
      component: () => import('@/views/admin/AdminLayout.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
      children: [
        {
          path: '',
          redirect: '/admin/dashboard',
        },
        {
          path: 'dashboard',
          name: 'admin-dashboard',
          component: () => import('@/views/admin/DashboardView.vue'),
        },
        {
          path: 'applications',
          name: 'admin-applications',
          component: () => import('@/views/admin/ApplicationsView.vue'),
        },
        {
          path: 'users',
          name: 'admin-users',
          component: () => import('@/views/admin/UsersView.vue'),
        },
        {
          // 全部文档管理（管理员，可删除任意文档）
          path: 'docs',
          name: 'admin-docs',
          component: () => import('@/views/admin/AdminDocsView.vue'),
        },
        {
          path: 'invites',
          name: 'admin-invites',
          component: () => import('@/views/admin/InviteCodesView.vue'),
        },
        {
          // 全部文章管理（管理员，可修改任意文章）
          path: 'articles',
          name: 'admin-articles',
          component: () => import('@/views/admin/AdminArticlesView.vue'),
        },
        {
          path: 'articles/new',
          redirect: '/articles/new',
        },
        {
          path: 'articles/:id/edit',
          redirect: '/articles/:id/edit',
        },
        {
          // 旧地址：设置页已独立为 /settings
          path: 'settings',
          redirect: '/settings',
        },
      ],
    },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue') },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.loaded) await auth.fetchMe()

  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !auth.isAdmin) {
    // 非管理员访问后台 → 引导到文章管理页
    return { path: '/articles' }
  }
  return true
})

export default router
