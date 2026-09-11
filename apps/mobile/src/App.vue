<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { api } from '@/api'
import Icon from '@/components/Icon.vue'
import SearchOverlay from '@/components/SearchOverlay.vue'

const route = useRoute()
const auth = useAuthStore()
const theme = useThemeStore()
const unreadCount = ref(0)

theme.init()

// ── 消息未读数：登录后轮询（App 壳上的角标） ──
let unreadTimer: ReturnType<typeof setInterval> | null = null

async function fetchUnread() {
  if (!auth.isLoggedIn) {
    unreadCount.value = 0
    return
  }
  try {
    const data = await api.get<{ count: number }>('/api/notifications/unread-count')
    unreadCount.value = data.count
  } catch {
    /* 忽略 */
  }
}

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

// 切页后立即刷新一次
watch(() => route.path, fetchUnread)

onMounted(fetchUnread)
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
    <router-view />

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
