<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { useReadingStore } from '@/stores/reading'
import { api } from '@/api'
import SearchDialog from '@/components/SearchDialog.vue'
import Icon from '@/components/Icon.vue'
import { CATEGORY_LABELS } from '@/types'

const route = useRoute()
const auth = useAuthStore()
const theme = useThemeStore()
const reading = useReadingStore()
const router = useRouter()
const searchOpen = ref(false)
const userMenuOpen = ref(false)
const now = ref(new Date())
const unreadCount = ref(0)

theme.init()

export function isPhone(): boolean {
    if (typeof navigator === 'undefined') return false;

    const ua = navigator.userAgent;
    const maxTouchPoints = navigator.maxTouchPoints || 0;
    const isIPad = /Macintosh/i.test(ua) && maxTouchPoints > 1;

    const isTablet =
        isIPad ||
        /iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua);

    if (isTablet) return false;

    return /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
}

if (isPhone()) {
    window.location.assign('https://co-create-m.pages.dev');
} else {
    window.location.assign('https://co-create.pages.dev');
}

// ── 消息未读数（登录后轮询） ──
async function fetchUnread() {
  if (!auth.isLoggedIn) return
  try {
    const data = await api.get<{ count: number }>('/api/notifications/unread-count')
    unreadCount.value = data.count
  } catch {
    /* 忽略 */
  }
}

let unreadTimer: ReturnType<typeof setInterval> | null = null

watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (loggedIn) {
      fetchUnread()
      unreadTimer = setInterval(fetchUnread, 30_000)
    } else {
      unreadCount.value = 0
      if (unreadTimer) clearInterval(unreadTimer)
    }
  },
)

// 路由切换后立即刷新一次未读数
watch(
  () => route.path,
  () => fetchUnread(),
)

const CATEGORY_ICONS: Record<string, string> = {
  news: 'news',
  project: 'rocket',
  knowledge: 'book',
  event: 'calendar',
}

// 报头中央时钟（实时到秒）
const clockText = computed(() => {
  const d = now.value
  const date = d.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })
  const time = d.toLocaleTimeString('zh-CN', { hour12: false })
  return `${date} ${time}`
})

let clockTimer: ReturnType<typeof setInterval> | null = null

async function handleLogout() {
  userMenuOpen.value = false
  await auth.logout()
  router.push('/')
}

const searchBtn = ref<HTMLButtonElement | null>(null)
const searchOrigin = ref<{ x: number; y: number } | null>(null)

function openSearch() {
  // 记录右上角搜索框中心点（视口坐标），供搜索面板做缩放动画原点
  const el = searchBtn.value
  if (el) {
    const r = el.getBoundingClientRect()
    searchOrigin.value = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  searchOpen.value = true
}

function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    openSearch()
    return
  }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const target = e.target as HTMLElement | null
    const tag = target?.tagName
    const inInput =
      tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable
    if (!inInput) {
      e.preventDefault()
      openSearch()
    }
  }
}

function onDocClick(e: MouseEvent) {
  if (!(e.target as HTMLElement).closest('.user-entry')) {
    userMenuOpen.value = false
  }
}

// 文章页阅读条：滚动超过阈值后，导航栏下浮现「标题 + 评论 + 回到顶部」
const pageScrolled = ref(false)
const readingBarVisible = computed(
  () => route.name === 'article' && pageScrolled.value && reading.title !== '',
)

function onPageScroll() {
  pageScrolled.value = window.scrollY > 160
}

function backToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// 通知详情页打开评论弹窗（由 ArticleView 监听）
function openArticleComments() {
  window.dispatchEvent(new CustomEvent('ccs:open-comments'))
}

// 离开文章页时清掉阅读上下文
watch(
  () => route.name,
  (name) => {
    if (name !== 'article') reading.clear()
  },
)

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('click', onDocClick)
  window.addEventListener('scroll', onPageScroll, { passive: true })
  clockTimer = setInterval(() => (now.value = new Date()), 1000)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('scroll', onPageScroll)
  if (clockTimer) clearInterval(clockTimer)
  if (unreadTimer) clearInterval(unreadTimer)
})
</script>

<template>
  <header class="site-header">
    <!-- 报头行（深蓝） -->
    <div class="masthead">
      <div class="container masthead-inner">
        <router-link to="/" class="masthead-brand">
          <span class="masthead-name grad-text">洪都共创空间</span>
          <span class="masthead-tag">HONGDU CO-CREATE SPACE · 以技术会友，以共创致远</span>
        </router-link>

        <div class="masthead-right">
          <span class="masthead-clock">{{ clockText }}</span>
          <button ref="searchBtn" class="fake-search" type="button" title="搜索（Ctrl+K）" @click="openSearch">
            <Icon name="search" :size="16" class="fake-search-icon" />
            <span class="fake-search-text">搜索文章、用户…</span>
            <kbd class="fake-search-kbd">Ctrl K</kbd>
          </button>
          <button
            class="masthead-icon"
            type="button"
            :title="theme.isDark ? '切换到浅色' : '切换到深色'"
            @click="theme.toggle()"
          >
            <Icon
              :key="theme.isDark ? 'sun' : 'moon'"
              :name="theme.isDark ? 'sun' : 'moon'"
              :size="17"
              class="theme-icon"
            />
          </button>
        </div>
      </div>
    </div>
  </header>

  <!-- 导航行：独立于报头，sticky 吸顶真正生效（包含块为整个文档） -->
  <div class="navbar">
    <div class="container navbar-inner">
      <nav class="nav">
        <router-link to="/" class="nav-link" exact-active-class="active">首页</router-link>
        <router-link
          v-for="(label, key) in CATEGORY_LABELS"
          :key="key"
          :to="`/category/${key}`"
          class="nav-link"
          active-class="active"
        >
          {{ label }}
        </router-link>
        <router-link to="/about" class="nav-link" active-class="active">关于</router-link>
        <router-link to="/docs" class="nav-link" active-class="active">文档</router-link>
      </nav>

        <div class="navbar-actions">
          <!-- 消息铃铛（登录后显示，用户框左侧） -->
          <button
            v-if="auth.isLoggedIn"
            class="bell-btn"
            type="button"
            title="消息"
            @click="router.push('/messages')"
          >
            <Icon name="bell" :size="17" />
            <span v-if="unreadCount > 0" class="bell-dot">
              {{ unreadCount > 99 ? '99+' : unreadCount }}
            </span>
          </button>

          <!-- 用户框：点击弹出菜单 -->
          <div v-if="auth.isLoggedIn" class="user-entry">
            <button class="user-trigger" type="button" @click="userMenuOpen = !userMenuOpen">
              <img
                v-if="auth.user?.avatar"
                :src="auth.user.avatar"
                class="nav-avatar"
                alt=""
                loading="lazy"
                decoding="async"
              />
              <span v-else class="nav-avatar nav-avatar-fallback">
                {{ auth.user?.nickname?.slice(0, 1) }}
              </span>
              <span class="user-nick">{{ auth.user?.nickname }}</span>
              <Icon name="chevronDown" :size="14" class="caret" />
            </button>
            <transition name="menu">
              <div v-if="userMenuOpen" class="user-dropdown">
                <router-link
                  :to="`/user/${auth.user?.username}`"
                  class="user-option"
                  @click="userMenuOpen = false"
                >
                  <Icon name="user" :size="15" />
                  个人资料
                </router-link>
                <router-link to="/articles" class="user-option" @click="userMenuOpen = false">
                  <Icon name="fileText" :size="15" />
                  文章管理
                </router-link>
                <router-link to="/docs?mine=1" class="user-option" @click="userMenuOpen = false">
                  <Icon name="book" :size="15" />
                  我的文档
                </router-link>
                <router-link
                  v-if="auth.isAdmin"
                  to="/admin"
                  class="user-option"
                  @click="userMenuOpen = false"
                >
                  <Icon name="dashboard" :size="15" />
                  管理后台
                </router-link>
                <button class="user-option user-option-btn" type="button" @click="handleLogout">
                  <Icon name="logout" :size="15" />
                  退出登录
                </button>
              </div>
            </transition>
          </div>

          <!-- 未登录：登录 / 加入 连体按钮 -->
          <div v-else class="auth-group">
            <router-link to="/login" class="auth-item">登录</router-link>
            <span class="auth-divider"></span>
            <router-link to="/apply" class="auth-item auth-join">加入</router-link>
          </div>
        </div>
      </div>

    </div>
  <!-- 文章阅读条：文章页滚动后浮现——标题 + 评论 + 回到顶部 -->
      <transition name="readbar">
        <div v-if="readingBarVisible" class="reading-bar">
          <div class="reading-inner">
            <span class="reading-title" :title="reading.title">{{ reading.title }}</span>
            <div class="reading-actions">
              <button class="reading-btn" type="button" title="评论" @click="openArticleComments">
                <Icon name="message" :size="14" />
                评论
              </button>
              <button class="reading-btn" type="button" title="回到顶部" @click="backToTop">
                <Icon name="arrowUp" :size="14" />
                回到顶部
              </button>
            </div>
          </div>
        </div>
      </transition>

  <main class="site-main">
    <router-view v-slot="{ Component }">
      <transition name="page" mode="out-in">
        <component :is="Component" />
      </transition>
    </router-view>
  </main>

  <SearchDialog :open="searchOpen" :origin="searchOrigin" @close="searchOpen = false" />

  <footer class="site-footer">
    <div class="container">
      <p>洪都共创空间 · HongDu Co-Create Space</p>
      <p class="muted">以技术会友，以共创致远</p>
      <p class="copyright">© {{ new Date().getFullYear() }} CCS Community</p>
    </div>
  </footer>
</template>

<style scoped>
.site-header {
  position: relative;
}

/* ── 报头行 ── */
.masthead {
  background: var(--header-bg);
}

.masthead-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 74px;
}

.masthead-brand {
  display: flex;
  flex-direction: column;
  gap: 3px;
  text-decoration: none;
  min-width: 0;
}

.masthead-name {
  color: #ffffff;
  font-size: 25px;
  font-weight: 800;
  letter-spacing: 3px;
  line-height: 1.2;
  white-space: nowrap;
}

.masthead-tag {
  color: var(--on-navy);
  font-size: 11px;
  letter-spacing: 1.6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.masthead-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* 报头时钟（右侧纯文字，实时到秒） */
.masthead-clock {
  color: var(--on-navy);
  font-size: 13px;
  letter-spacing: 0.6px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  margin-right: 6px;
}

.masthead-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: transparent;
  color: #e6edfb;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s;
}

.masthead-icon:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}

/* 伪搜索框（与主题按钮同风格：透明 + 白描边） */
.fake-search {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  width: 230px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: transparent;
  border-radius: 10px;
  color: #e6edfb;
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s;
  text-align: left;
}

.fake-search:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}

.fake-search-icon {
  flex-shrink: 0;
}

.fake-search-text {
  flex: 1;
  font-size: 13.5px;
  color: rgba(230, 237, 251, 0.85);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fake-search-kbd {
  font-family: inherit;
  font-size: 11px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 5px;
  padding: 1px 7px;
  background: transparent;
  color: rgba(230, 237, 251, 0.7);
  flex-shrink: 0;
}

/* 主题图标切换动画 */
.theme-icon {
  animation: icon-pop 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.3);
}

@keyframes icon-pop {
  from {
    transform: rotate(-100deg) scale(0.5);
    opacity: 0;
  }
  to {
    transform: rotate(0) scale(1);
    opacity: 1;
  }
}

/* ── 导航行 ── */
.navbar {
  top: 0;
  z-index: 50;
  background: var(--navy-light);
}

.navbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
}

/* ── 文章阅读条（滚动后导航下方浮现：标题 + 评论 + 回到顶部）── */
.reading-bar {
  position: sticky;
  top: 0;
  z-index: 49;
  background: var(--navy-light);
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 10px 24px rgba(10, 16, 30, 0.18);
}

.reading-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 44px;
  max-width: 1320px;
  margin: 0 auto;
  padding: 0 20px;
}

.reading-title {
  flex: 1;
  min-width: 0;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.reading-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.reading-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: transparent;
  color: #e6edfb;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.reading-btn:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}

/* 阅读条出入场动画 */
.readbar-enter-active,
.readbar-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.readbar-enter-from,
.readbar-leave-to {
  transform: translateY(-8px);
  opacity: 0;
}

.nav {
  display: flex;
  align-items: stretch;
  gap: 0;
  flex: 1;
  align-self: stretch;
  overflow-x: auto;
  scrollbar-width: none;
}

.nav::-webkit-scrollbar {
  display: none;
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 78px;
  height: 100%;
  color: var(--on-navy);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  border-radius: 0;
  background: transparent;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.nav-link:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
  text-decoration: none;
}

.nav-link.active {
  background: var(--brand);
  color: #ffffff;
  font-weight: 600;
  transform: scale(1.06);
}

.navbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* 消息铃铛 */
.bell-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: none;
  background: transparent;
  color: var(--on-navy);
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.bell-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

.bell-dot {
  position: absolute;
  top: 2px;
  right: 0;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: #ef4444;
  color: #fff;
  font-size: 10.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--navy-light);
  box-sizing: content-box;
  font-variant-numeric: tabular-nums;
}

/* ── 用户框与下拉菜单 ── */
.user-entry {
  position: relative;
}

.user-trigger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: none;
  background: transparent;
  padding: 3px 8px 3px 3px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.15s;
  font-family: inherit;
}

.user-trigger:hover {
  background: rgba(255, 255, 255, 0.1);
}

.nav-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.nav-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}

.user-nick {
  font-size: 13.5px;
  font-weight: 600;
  color: #ffffff;
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.caret {
  color: rgba(255, 255, 255, 0.6);
}

.user-dropdown {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  min-width: 170px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--shadow), 0 12px 32px rgba(0, 0, 0, 0.16);
  padding: 6px;
  z-index: 70;
}

.user-option {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 9px 12px;
  border: none;
  background: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  color: var(--text);
  cursor: pointer;
  text-align: left;
}

.user-option:hover {
  background: var(--brand-light);
  color: var(--brand);
  text-decoration: none;
}

.user-option-btn {
  color: var(--danger);
}

.user-option-btn:hover {
  background: var(--danger-bg);
  color: var(--danger);
}

/* ── 登录 / 加入：连体组合按钮 ── */
.auth-group {
  transition: all 0.15s;
}

.auth-group:hover {
  border-color: var(--brand);
}

.auth-item {
  margin: 5px;
  border-radius: 6px;
  align-items: center;
  padding: 10px 14px;
  font-size: 13.5px;
  font-weight: 600;
  color: #dfe8f8;
  transition: all 0.15s;
}

.auth-item:hover {
  background: var(--brand);
  color: #fff;
  text-decoration: none;
}

.auth-join {
  color: #ffffff;
}

.auth-divider {
  width: 1px;
  background: rgba(255, 255, 255, 0.25);
}

.site-main {
  min-height: calc(100vh - 122px - 110px);
  padding: 28px 0 48px;
}

.site-footer {
  padding: 22px 0;
  text-align: center;
  font-size: 13.5px;
  color: var(--text-2);
  background: var(--card);
}

.site-footer p {
  margin: 2px 0;
}

.copyright {
  margin-top: 8px !important;
  font-size: 12px;
  color: var(--text-3);
  letter-spacing: 0.5px;
}

.menu-enter-active,
.menu-leave-active {
  transition: opacity 0.15s ease;
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
}
</style>
