<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useThemeStore } from '@/stores/theme'
import { useSearchOverlay } from '@/composables/useSearchOverlay'
import ThemeToggle from '@/components/ThemeToggle.vue'
import Icon from '@/components/Icon.vue'

withDefaults(
  defineProps<{
    /** 居中标题；列表页放栏目名，文章页放文章标题 */
    title?: string
    /** 是否显示返回按钮（默认显示） */
    back?: boolean
    /** 首页模式：左侧展示品牌标而非返回键 */
    brand?: boolean
    /** 右侧是否显示搜索按钮（点击弹出全屏搜索） */
    showSearch?: boolean
    /** 右侧是否显示主题切换按钮 */
    showTheme?: boolean
  }>(),
  { back: true },
)

const router = useRouter()
const theme = useThemeStore()
const search = useSearchOverlay()

function goBack() {
  const state = window.history.state as { back?: string | null } | null
  if (typeof state?.back === 'string' && state.back.length > 0) router.back()
  else router.push('/')
}
</script>

<template>
  <header class="page-bar">
    <div class="bar-side">
      <button v-if="back" class="bar-ic press" type="button" aria-label="返回" @click="goBack">
        <Icon name="chevronLeft" :size="21" />
      </button>
      <router-link v-else-if="brand" to="/" class="bar-brand press">
        <span class="bar-mark">洪</span>
        <span class="bar-name">洪都共创空间</span>
      </router-link>
    </div>

    <div class="bar-center">
      <h1 v-if="title" class="bar-title">{{ title }}</h1>
    </div>

    <div class="bar-side right">
      <button
        v-if="showSearch"
        class="bar-ic press"
        type="button"
        aria-label="搜索"
        @click="search.open()"
      >
        <Icon name="search" :size="19" />
      </button>
      <ThemeToggle v-if="showTheme" />
      <slot name="right" />
    </div>
  </header>
</template>

<style scoped>
.page-bar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 4px;
  min-height: 52px;
  padding: env(safe-area-inset-top) 8px 0;
  background: var(--card);
  border-bottom: 1px solid var(--border);
}

.bar-side {
  display: flex;
  align-items: center;
  min-width: 0;
}

.bar-side.right {
  justify-self: end;
  gap: 2px;
}

.bar-center {
  min-width: 0;
  text-align: center;
}

.bar-ic {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text);
}

.bar-title {
  font-size: 15.5px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 56vw;
  margin: 0 auto;
}

/* 品牌模式（首页） */
.bar-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 6px;
  min-width: 0;
  border-radius: 8px;
}

.bar-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 14px;
  font-weight: 800;
  flex-shrink: 0;
}

.bar-name {
  font-size: 16.5px;
  font-weight: 800;
  letter-spacing: 0.05em;
  white-space: nowrap;
}
</style>
