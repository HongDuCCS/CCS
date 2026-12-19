<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { useReadingStore } from '@/stores/reading'
import { api } from '@/api'
import SearchDialog from '@/components/SearchDialog.vue'
import ClickSpark from '@/components/ClickSpark.vue'
import AppClock from '@/components/AppClock.vue'
import Icon from '@/components/Icon.vue'
import { CATEGORY_LABELS } from '@/types'
import { scrollToTop } from '@/utils/scroll'
import { generateAvatar } from '@/utils/avatar'
import { getTabId, sendOfflineBeacon } from '@/utils/presence'

const route = useRoute()
const auth = useAuthStore()
// 路由视图的稳定 key：同一路由记录只按路径参数重建（避免 query 变化整页重挂）；
// 子路由切换时顶层布局（如 AdminLayout）不会被重复重建。
const viewKey = computed(() => {
  const params = Object.entries(route.params)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(',') : v}`)
    .join('&')
  return `${route.matched[0]?.path ?? route.path}?${params}`
})
const theme = useThemeStore()
const reading = useReadingStore()
const router = useRouter()
const searchOpen = ref(false)
const userMenuOpen = ref(false)
const unreadCount = ref(0)
let unreadFetchSeq = 0

theme.init()


// 导航头像：有上传用上传的，没有就生成
const avatarUrl = computed(() => auth.user?.avatar || generateAvatar(auth.user?.username ?? 'ccs'))

// ── 消息未读数（登录后轮询） ──
async function fetchUnread() {
  if (!auth.isLoggedIn) return
  const seq = ++unreadFetchSeq
  try {
    const data = await api.get<{ count: number }>('/api/notifications/unread-count')
    if (seq !== unreadFetchSeq) return
    unreadCount.value = data.count
  } catch {
    /* 忽略 */
  }
}

// 消息页 read-all 后立即同步铃铛未读数，并让仍在途的旧请求失效
function onUnreadChanged(e: Event) {
  const detail = (e as CustomEvent<{ count?: number } | undefined>).detail
  unreadFetchSeq++
  if (typeof detail?.count === 'number') {
    unreadCount.value = Math.max(0, detail.count)
  } else {
    void fetchUnread()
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
      unreadFetchSeq++
      if (unreadTimer) clearInterval(unreadTimer)
    }
  },
)

// 路由切换后立即刷新一次未读数
watch(
  () => route.path,
  () => fetchUnread(),
)

// ── 在线状态：每个标签页独立心跳；只要标签页没关就一直上报 ──
const presenceTabId = getTabId()
let presenceTimer: ReturnType<typeof setInterval> | null = null
let lastPresenceTs = 0

async function sendPresenceHeartbeat() {
  if (!auth.isLoggedIn) return
  try {
    const data = await api.post<{ ts?: number }>('/api/presence/heartbeat', {
      tabId: presenceTabId,
    })
    if (typeof data?.ts === 'number') {
      lastPresenceTs = Math.max(lastPresenceTs, data.ts)
    }
  } catch {
    /* 网络抖动忽略，下一轮再试 */
  }
}

function startPresence() {
  if (!auth.isLoggedIn || presenceTimer) return
  void sendPresenceHeartbeat()
  presenceTimer = setInterval(() => void sendPresenceHeartbeat(), 30_000)
}

function stopPresence() {
  if (presenceTimer) clearInterval(presenceTimer)
  presenceTimer = null
  lastPresenceTs = 0
}

watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (loggedIn) startPresence()
    else stopPresence()
  },
  { immediate: true },
)

// 后台标签页也要保持在线，所以隐藏时不停止心跳；回到前台补一次即可
function onPresenceVisibility() {
  if (document.visibilityState === 'visible' && auth.isLoggedIn) {
    void sendPresenceHeartbeat()
  }
}

function onPresencePageHide(e: PageTransitionEvent) {
  if (!e.persisted && auth.isLoggedIn) {
    sendOfflineBeacon(presenceTabId, lastPresenceTs)
  }
}

function onPresencePageShow(e: PageTransitionEvent) {
  if (e.persisted && auth.isLoggedIn) {
    void sendPresenceHeartbeat()
  }
}

const CATEGORY_ICONS: Record<string, string> = {
  news: 'news',
  project: 'rocket',
  knowledge: 'book',
  event: 'calendar',
}

async function handleLogout() {
  userMenuOpen.value = false
  stopPresence()
  await api.post('/api/presence/offline-all').catch(() => {})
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
  scrollToTop()
}

// 通知详情页打开评论弹窗（由 ArticleView 监听）
function openArticleComments() {
  window.dispatchEvent(new CustomEvent('ccs:open-comments'))
}

// 导航栏「删除」→ 由 ArticleView 打开删除确认弹窗
function requestDeleteArticle() {
  window.dispatchEvent(new CustomEvent('ccs:delete-article'))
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
  document.addEventListener('visibilitychange', onPresenceVisibility)
  window.addEventListener('pagehide', onPresencePageHide)
  window.addEventListener('pageshow', onPresencePageShow)
  window.addEventListener('ccs:unread-changed', onUnreadChanged)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('scroll', onPageScroll)
  document.removeEventListener('visibilitychange', onPresenceVisibility)
  window.removeEventListener('pagehide', onPresencePageHide)
  window.removeEventListener('pageshow', onPresencePageShow)
  window.removeEventListener('ccs:unread-changed', onUnreadChanged)
  if (unreadTimer) clearInterval(unreadTimer)
  stopPresence()
})
</script>

<template>
  <header class="site-header">
    <!-- 报头行（深蓝） -->
    <div class="masthead">
      <div class="container masthead-inner">
        <router-link to="/" class="masthead-brand">
          <span class="masthead-name">洪都共创空间</span>
          <span class="masthead-tag">HONGDU CO-CREATE SPACE · 以技术会友，以共创致远</span>
        </router-link>

        <div class="masthead-right">
          <AppClock />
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
          <!-- 文章页操作：评论 / 修改 / 删除，与右侧操作组用竖线隔开 -->
          <div v-if="route.name === 'article' && reading.articleId" class="article-nav-actions">
            <button class="article-nav-btn" type="button" @click="openArticleComments">
              评论 {{ reading.commentCount }}
            </button>
            <router-link
              v-if="reading.canEdit"
              :to="`/articles/${reading.articleId}/edit`"
              class="article-nav-btn"
            >
              修改
            </router-link>
            <button
              v-if="reading.canEdit"
              class="article-nav-btn danger"
              type="button"
              @click="requestDeleteArticle"
            >
              删除
            </button>
          </div>
          <span
            v-if="route.name === 'article' && reading.articleId"
            class="nav-divider"
            aria-hidden="true"
          ></span>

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

          <!-- 写文章（登录后显示，紧邻消息铃铛） -->
          <router-link
            v-if="auth.isLoggedIn"
            to="/articles/new"
            class="write-btn"
            title="写文章"
            aria-label="写文章"
          >
            <Icon name="pen" :size="17" />
          </router-link>

          <!-- 用户框：点击弹出菜单 -->
          <div v-if="auth.isLoggedIn" class="user-entry">
            <button class="user-trigger" type="button" @click="userMenuOpen = !userMenuOpen">
              <img
                :src="avatarUrl"
                class="nav-avatar"
                alt=""
                loading="lazy"
                decoding="async"
              />
              <span v-if="!auth.user?.avatar" class="nav-user-tag">
                [{{ auth.user?.nickname }}]
              </span>
              <span v-else class="user-nick">{{ auth.user?.nickname }}</span>
              <Icon name="chevronDown" :size="14" class="caret" />
            </button>
            <transition name="menu">
              <div v-if="userMenuOpen" class="user-dropdown">
                <div class="dropdown-head">
                  <img
                    :src="avatarUrl"
                    class="dropdown-avatar"
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <div class="dropdown-id">
                    <div class="dropdown-name">{{ auth.user?.nickname }}</div>
                    <div class="dropdown-username">@{{ auth.user?.username }}</div>
                  </div>
                </div>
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
    <ClickSpark
      spark-color="var(--accent)"
      :spark-size="9"
      :spark-radius="20"
      :spark-count="10"
      :duration="450"
    >
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <component :is="Component" :key="viewKey" />
        </transition>
      </router-view>
    </ClickSpark>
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

/* ── 报头行：透明底，只用一条 1px 实线收边 ── */
.masthead {
  background: transparent;
  border-bottom: 1px solid var(--border);
}

.masthead-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 78px;
}

.masthead-brand {
  display: flex;
  flex-direction: column;
  gap: 3px;
  text-decoration: none;
  min-width: 0;
}

.masthead-name {
  color: var(--text);
  font-size: 25px;
  font-weight: 900;
  letter-spacing: 2px;
  line-height: 1.2;
  white-space: nowrap;
}

.masthead-tag {
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.1em;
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
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 11.5px;
  letter-spacing: 0.04em;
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
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-2);
  border-radius: 0;
  cursor: pointer;
}

.masthead-icon:hover {
  border-color: var(--accent);
  color: var(--accent);
}

/* 伪搜索框：透明底 + 1px 实线，直角 */
.fake-search {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  width: 240px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--border);
  background: transparent;
  border-radius: 0;
  color: var(--text-2);
  cursor: pointer;
  font-family: inherit;
  text-align: left;
}

.fake-search:hover {
  border-color: var(--text-3);
  color: var(--text);
}

.fake-search-icon {
  flex-shrink: 0;
}

.fake-search-text {
  flex: 1;
  font-family: var(--font-mono);
  font-size: 11.5px;
  letter-spacing: 0.02em;
  color: var(--text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fake-search-kbd {
  font-family: var(--font-mono);
  font-size: 10.5px;
  border: 1px solid var(--border);
  border-radius: 0;
  padding: 1px 6px;
  background: transparent;
  color: var(--text-3);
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

/* ── 导航行：吸顶，透明底 + 1px 实线 ── */
.navbar {
  position: sticky;
  top: 0;
  z-index: 50;
  background: var(--nav-bg);
  -webkit-backdrop-filter: blur(14px) saturate(150%);
  backdrop-filter: blur(14px) saturate(150%);
  border-bottom: 1px solid var(--rule-strong);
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
  background: var(--bg);
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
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
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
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
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-2);
  border-radius: 0;
  font-size: 12px;
  font-weight: 600;
  font-family: var(--font-mono);
  cursor: pointer;
}

.reading-btn:hover {
  border-color: var(--brand);
  color: var(--brand);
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
  color: var(--text-2);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  border-radius: 0;
  border-bottom: 1px solid transparent;
  background: transparent;
}

.nav-link:hover {
  color: var(--text);
  font-weight: 700;
  text-decoration: none;
}

.nav-link.active {
  color: var(--text);
  font-weight: 700;
  border-bottom-color: var(--text);
}

.navbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.article-nav-actions {
  display: flex;
  align-items: center;
  gap: 14px;
}

.article-nav-btn {
  border: none;
  background: none;
  padding: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-2);
  cursor: pointer;
  white-space: nowrap;
}

.article-nav-btn:hover {
  color: var(--accent);
  text-decoration: none;
}

.article-nav-btn.danger {
  color: var(--danger);
}

.article-nav-btn.danger:hover {
  color: var(--danger);
  text-decoration: underline;
}

.nav-divider {
  width: 1px;
  height: 18px;
  background: var(--border);
  flex-shrink: 0;
}

/* 消息铃铛 */
/* 消息铃铛 / 写文章：同款图标按钮 */
.bell-btn,
.write-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-2);
  border-radius: 0;
  cursor: pointer;
  transition: none;
}

.bell-btn:hover,
.write-btn:hover {
  border-color: var(--border);
  color: var(--brand);
  text-decoration: none;
}

.bell-dot {
  position: absolute;
  top: 2px;
  right: 0;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 0;
  background: var(--accent);
  color: var(--btn-text);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--bg);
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
  gap: 8px;
  min-height: 36px;
  padding: 4px 10px 4px 4px;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 0;
  cursor: pointer;
  font-family: inherit;
}

.user-trigger:hover {
  background: var(--hover);
  border-color: var(--border);
}

.nav-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

/* 无头像时：等宽 [昵称]，不铺底色 */
.nav-user-tag {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: var(--text-2);
  white-space: nowrap;
}

.user-nick {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: var(--text-2);
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.caret {
  color: var(--text-3);
}

.user-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  min-width: 220px;
  background: var(--card);
  border: 1px solid var(--border);
  border-top: 2px solid var(--accent);
  border-radius: 0;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.14);
  padding: 0;
  z-index: 70;
}

.dropdown-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
}

.dropdown-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.dropdown-id {
  min-width: 0;
}

.dropdown-name {
  font-size: 13px;
  font-weight: 800;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dropdown-username {
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.04em;
  color: var(--text-3);
}

.user-option {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 10px 14px;
  border: none;
  border-bottom: 1px solid var(--border);
  background: none;
  border-radius: 0;
  font-size: 13.5px;
  font-weight: 600;
  font-family: var(--font-mono);
  color: var(--text);
  cursor: pointer;
  text-align: left;
}

.user-option:last-child {
  border-bottom: none;
}

.user-option:hover {
  background: var(--accent);
  color: var(--btn-text);
  text-decoration: none;
}

.user-option-btn {
  color: var(--danger);
}

.user-option-btn:hover {
  background: var(--danger);
  color: #fff;
}

/* ── 登录 / 加入：连体组合按钮 ── */
.auth-group {
  display: flex;
  align-items: stretch;
  height: 34px;
}

.auth-item {
  display: inline-flex;
  align-items: center;
  border-radius: 0;
  padding: 0 14px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-2);
}

.auth-item:hover {
  background: transparent;
  color: var(--text);
  text-decoration: none;
}

.auth-join {
  border: 1px solid var(--accent);
  background: transparent;
  color: var(--accent);
}

.auth-join:hover {
  background: var(--accent);
  color: var(--btn-text);
}

.auth-divider {
  width: 1px;
  background: var(--border);
}

.site-main {
  min-height: calc(100vh - 122px - 110px);
  padding: 32px 0 64px;
}

.site-footer {
  padding: 26px 0;
  text-align: center;
  font-size: 12px;
  color: var(--text-2);
  background: transparent;
  border-top: 1px solid var(--border);
  font-family: var(--font-mono);
  letter-spacing: 0.04em;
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
