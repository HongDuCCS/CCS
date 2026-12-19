<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Capacitor } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'
import { showToast } from 'vant'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { useSearchOverlay } from '@/composables/useSearchOverlay'
import { api } from '@/api'
import { persistCookies } from '@/plugins/cookieSync'
import Icon from '@/components/Icon.vue'
import SearchOverlay from '@/components/SearchOverlay.vue'

const route = useRoute()
const router = useRouter()
// 同一路由记录只按路径参数重建（query 变化由各页面 watcher 处理，避免整页闪烁）
const viewKey = computed(() => {
  const params = Object.entries(route.params)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(',') : v}`)
    .join('&')
  return `${route.matched[0]?.path ?? route.path}?${params}`
})
const auth = useAuthStore()
const theme = useThemeStore()
const search = useSearchOverlay()
const unreadCount = ref(0)
let unreadFetchSeq = 0

theme.init()

// ── 原生 App：退到后台时把会话 Cookie 落盘，避免进程被回收后掉登录 ──
let nativeListeners: { remove: () => void }[] = []

function setupCookiePersist() {
  if (!Capacitor.isNativePlatform()) return
  const onPause = () => void persistCookies()
  NativeApp.addListener('pause', onPause).then((h) => nativeListeners.push(h))
  NativeApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) void persistCookies()
    // 回到前台时若此前冷启动拉取登录态失败，补一次重试
    else if (!auth.loaded) void auth.fetchMe()
  }).then((h) => nativeListeners.push(h))
}

// ── 物理返回键：一律在应用内返回，避免误退出 ──
// 底部导航的根栏目（这些页面没有「上一页」可回）
const TAB_ROOTS = new Set(['/', '/category', '/write', '/messages', '/profile'])
let lastBackPress = 0

/** Vue Router 在当前历史条目写入的 back（上一页路径）；只用它判断应用内是否能返回，
 *  避免 window.history.length 把前进记录也算进去导致「再按一次退出」失效 */
function hasAppHistory() {
  const state = window.history.state as { back?: string | null } | null
  return typeof state?.back === 'string' && state.back.length > 0
}

function setupBackButton() {
  if (!Capacitor.isNativePlatform()) return
  NativeApp.addListener('backButton', () => {
    // 1) 搜索浮层打开时，先关浮层
    if (search.show.value) {
      search.close()
      return
    }

    const path = route.path

    // 2) 应用内有历史 → 返回上一页（例如 文章详情 → 列表）
    if (hasAppHistory()) {
      router.back()
      return
    }

    // 3) 不在根栏目却已无历史（深链直接打开）→ 回首页
    if (!TAB_ROOTS.has(path)) {
      router.replace('/')
      return
    }

    // 4) 已在根栏目：连按两次才退出，避免手滑把关掉
    const now = Date.now()
    if (now - lastBackPress < 2000) {
      void NativeApp.exitApp()
      return
    }
    lastBackPress = now
    showToast('再按一次返回键退出应用')
  }).then((h) => nativeListeners.push(h))
}

// ── 消息未读数：登录后轮询（App 壳上的角标） ──
let unreadTimer: ReturnType<typeof setInterval> | null = null

async function fetchUnread() {
  if (!auth.isLoggedIn) {
    unreadCount.value = 0
    unreadFetchSeq++
    return
  }
  const seq = ++unreadFetchSeq
  try {
    const data = await api.get<{ count: number }>('/api/notifications/unread-count')
    if (seq !== unreadFetchSeq) return
    unreadCount.value = data.count
  } catch {
    /* 忽略 */
  }
}

// 消息页 read-all 成功后立即同步角标，并使在途未读数请求失效
function onUnreadChanged(e: Event) {
  const detail = (e as CustomEvent<{ count?: number } | undefined>).detail
  unreadFetchSeq++
  if (typeof detail?.count === 'number') {
    unreadCount.value = Math.max(0, detail.count)
  } else {
    void fetchUnread()
  }
}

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

// 切页后立即刷新一次
watch(() => route.path, fetchUnread)

onMounted(fetchUnread)
onMounted(() => window.addEventListener('ccs:unread-changed', onUnreadChanged))
onMounted(setupCookiePersist)
onMounted(setupBackButton)
function retryAuth() {
  if (!auth.loaded) void auth.fetchMe()
}
onMounted(() => window.addEventListener('online', retryAuth))
onMounted(() => {
  // 空闲时预取底部 Tab 的页面 chunk，避免切换时出现瞬时空白
  const prefetch = () => {
    import('@/views/DocsListView.vue').catch(() => {})
    import('@/views/CategoryView.vue').catch(() => {})
    import('@/views/MessagesView.vue').catch(() => {})
  }
  const w = window as Window & { requestIdleCallback?: (cb: () => void) => number }
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(prefetch)
  else setTimeout(prefetch, 1500)
})
onBeforeUnmount(() => {
  if (unreadTimer) clearInterval(unreadTimer)
  window.removeEventListener('ccs:unread-changed', onUnreadChanged)
  window.removeEventListener('online', retryAuth)
  nativeListeners.forEach((h) => h.remove())
  nativeListeners = []
})

// 当前 Tab（van-tabbar route 模式根据 to 自动激活）
const TABS = [
  { to: '/', name: 'home', label: '首页' },
  { to: '/category', name: 'news', label: '分类' },
  { to: '/write', name: 'edit', label: '写文章' },
  { to: '/messages', name: 'bell', label: '消息' },
  { to: '/profile', name: 'user', label: '我的' },
]

const showTabbar = computed(() => route.meta.tab !== false)
</script>

<template>
  <div class="app-shell">
    <!-- 页面切换：不用 Transition/Suspense 包裹懒加载的路由组件
         （两者与动态组件的组合会在 chunk 解析前后拿到空 vnode，导致 parentNode / unmount(null) 报错）；
         App 壳的 Tab 切换本就是瞬时切换，不需要淡入淡出 -->
    <!-- 按完整路径重建页面：/write/123 → /write、同路由不同参数、/docs?mine=1 → /docs 都重新挂载取数 -->
    <router-view :key="viewKey" />

    <!-- 底部导航：圆角毛玻璃悬浮胶囊（隐藏于文章详情 / 文件阅读等全屏页） -->
    <van-tabbar v-if="showTabbar" class="tabbar-glass" route>
      <van-tabbar-item v-for="t in TABS" :key="t.to" :to="t.to">
        <template #icon="{ active }">
          <span class="tab-ic" :class="{ active }">
            <Icon :name="t.name" :size="19" />
          </span>
        </template>
        <template #default>
          <span v-if="t.to === '/messages' && unreadCount > 0" class="tab-badge">
            {{ unreadCount > 99 ? '99+' : unreadCount }}
          </span>
        </template>
      </van-tabbar-item>
    </van-tabbar>

    <!-- 全局搜索浮层 -->
    <SearchOverlay />
  </div>
</template>

<style scoped>
.app-shell {
  height: 100%;
}

.tab-badge {
  position: absolute;
  top: 4px;
  right: calc(50% - 22px);
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 10px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: content-box;
  border: 1.5px solid var(--card);
  font-variant-numeric: tabular-nums;
}
</style>
