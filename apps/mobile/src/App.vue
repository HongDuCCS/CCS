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
onBeforeUnmount(() => {
  if (unreadTimer) clearInterval(unreadTimer)
})

// 当前 Tab（van-tabbar route 模式根据 to 自动激活）
const TABS = [
  { to: '/', name: 'home', label: '首页' },
  { to: '/docs', name: 'fileText', label: '文档' },
  { to: '/category', name: 'news', label: '分类' },
  { to: '/messages', name: 'bell', label: '消息' },
  { to: '/profile', name: 'user', label: '我的' },
]

const showTabbar = computed(() => route.meta.tab !== false)
</script>

<template>
  <div class="app-shell">
    <!-- 页面切换：懒加载的路由组件必须由 Suspense 承接，
         否则 Transition 会在 chunk 解析前拿到注释节点，报 parentNode of null -->
    <router-view v-slot="{ Component }">
      <transition name="fade" mode="out-in">
        <suspense :timeout="200">
          <component :is="Component" />
          <template #fallback>
            <div class="route-loading"><span class="spinner"></span></div>
          </template>
        </suspense>
      </transition>
    </router-view>

    <!-- 底部导航（App 感核心）：隐藏于文章详情 / 登录等全屏页 -->
    <van-tabbar v-if="showTabbar" route safe-area-inset-bottom>
      <van-tabbar-item v-for="t in TABS" :key="t.to" :to="t.to">
        <template #icon="{ active }">
          <Icon :name="t.name" :size="20" :style="{ color: active ? 'var(--brand)' : 'var(--text-3)' }" />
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

/* 懒加载页面解析期间的占位 */
.route-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
}

.tab-badge {
  position: absolute;
  top: 2px;
  right: calc(50% - 24px);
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
