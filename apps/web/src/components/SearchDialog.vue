<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import type { ArticleListItem, UserSearchItem } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import Icon from '@/components/Icon.vue'

const props = defineProps<{ open: boolean; origin?: { x: number; y: number } | null }>()
const emit = defineEmits<{ close: [] }>()

// ── 打开动画：面板从右上角搜索框位置缩放展开 ──
const panel = ref<HTMLElement | null>(null)
const originStyle = ref<{ transformOrigin: string }>({ transformOrigin: '50% 0' })

// transform-origin 是相对面板自身盒子的坐标：
// 用搜索框的视口坐标减去面板“未变形时”的布局位置。
// 注意用 offsetLeft/offsetTop（不受 transform 影响），
// 不能用 getBoundingClientRect（此时面板带着 scale 变形，坐标是错的）
function updateOrigin() {
  const el = panel.value
  if (!el || !props.origin) return
  const parent = el.offsetParent as HTMLElement | null
  const base = parent ? parent.getBoundingClientRect() : { left: 0, top: 0 }
  const left = base.left + el.offsetLeft
  const top = base.top + el.offsetTop
  originStyle.value = {
    transformOrigin: `${props.origin.x - left}px ${props.origin.y - top}px`,
  }
}

const router = useRouter()
const input = ref<HTMLInputElement | null>(null)
const q = ref('')
const scope = ref<'article' | 'user' | 'doc'>('article')
// 搜索结果：文章 | 用户 | 文档（顶层文档；matched_file=命中的内部文件标题线索）
interface DocSearchItem {
  id: number
  title: string
  summary: string
  updated_at: string
  author_name: string
  author_username: string
  author_avatar: string | null
  matched_file: string | null
}
const results = ref<(ArticleListItem | UserSearchItem | DocSearchItem)[]>([])
const searching = ref(false)
const searched = ref(false)
const searchError = ref('')
const activeIndex = ref(0)
let timer: ReturnType<typeof setTimeout> | null = null
let searchSeq = 0

function cancelTimer() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

function resetSearchState() {
  cancelTimer()
  searchSeq++
  searching.value = false
  searched.value = false
  searchError.value = ''
  results.value = []
  activeIndex.value = 0
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      q.value = ''
      scope.value = 'article'
      resetSearchState()
      await nextTick()
      input.value?.focus()
      updateOrigin()
    } else {
      resetSearchState()
    }
  },
)

watch(q, () => {
  cancelTimer()
  const keyword = q.value.trim()
  // 关键词一变，之前的待发/在途请求立即失效
  searchSeq++
  searchError.value = ''
  results.value = []
  searched.value = false
  activeIndex.value = 0
  if (!keyword) {
    searching.value = false
    return
  }
  searching.value = true
  timer = setTimeout(() => {
    timer = null
    void search(keyword)
  }, 250)
})

async function search(keyword: string) {
  const seq = ++searchSeq
  const currentScope = scope.value
  const trimmed = keyword.trim()
  if (!trimmed) {
    searching.value = false
    return
  }
  searching.value = true
  searchError.value = ''
  try {
    let items: (ArticleListItem | UserSearchItem | DocSearchItem)[]
    if (currentScope === 'article') {
      const data = await api.get<{ items: ArticleListItem[] }>(
        `/api/articles?q=${encodeURIComponent(trimmed)}&pageSize=8`,
      )
      items = data.items
    } else if (currentScope === 'user') {
      const data = await api.get<{ items: UserSearchItem[] }>(
        `/api/users?q=${encodeURIComponent(trimmed)}&pageSize=8`,
      )
      items = data.items
    } else {
      const data = await api.get<{ items: DocSearchItem[] }>(
        `/api/docs/search?q=${encodeURIComponent(trimmed)}&limit=8`,
      )
      items = data.items
    }
    if (seq !== searchSeq) return
    if (q.value.trim() !== trimmed || scope.value !== currentScope) return
    results.value = items
    activeIndex.value = 0
    searched.value = true
  } catch (e) {
    if (seq !== searchSeq) return
    results.value = []
    searchError.value = (e as Error).message || '搜索失败，请稍后重试'
    searched.value = true
  } finally {
    if (seq === searchSeq) searching.value = false
  }
}

function switchScope(s: 'article' | 'user' | 'doc') {
  if (scope.value === s) {
    input.value?.focus()
    return
  }
  scope.value = s
  cancelTimer()
  searchSeq++
  results.value = []
  searched.value = false
  searchError.value = ''
  activeIndex.value = 0
  searching.value = false
  if (q.value.trim()) void search(q.value.trim())
  input.value?.focus()
}

function openItem(item: (ArticleListItem | UserSearchItem | DocSearchItem) | undefined) {
  if (!item) return
  emit('close')
  if ('id' in item && 'title' in item && 'summary' in item && !('category' in item)) {
    // 文档结果（无 category 字段）
    router.push(`/docs/${(item as DocSearchItem).id}`)
  } else if ('id' in item && 'title' in item) {
    router.push(`/article/${(item as ArticleListItem).id}`)
  } else {
    router.push(`/user/${(item as UserSearchItem).username}`)
  }
}

function isUserItem(item: ArticleListItem | UserSearchItem | DocSearchItem): item is UserSearchItem {
  return !('title' in item)
}

function isDocItem(item: ArticleListItem | UserSearchItem | DocSearchItem): item is DocSearchItem {
  return 'title' in item && 'summary' in item && !('category' in item)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    emit('close')
    return
  }
  // 左右方向键循环切换搜索范围（文章 / 用户 / 文档）
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    const order: ('article' | 'user' | 'doc')[] = ['article', 'user', 'doc']
    const idx = order.indexOf(scope.value)
    const next =
      e.key === 'ArrowRight'
        ? order[(idx + 1) % order.length]
        : order[(idx - 1 + order.length) % order.length]
    switchScope(next)
    return
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIndex.value = Math.min(activeIndex.value + 1, results.value.length - 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value = Math.max(activeIndex.value - 1, 0)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    openItem(results.value[activeIndex.value])
  }
}

function fmtDate(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

onMounted(() => input.value?.focus())
</script>

<template>
  <teleport to="body">
    <transition name="mask">
      <div v-if="open" class="search-mask" @click.self="emit('close')">
        <transition name="zoom">
          <div v-if="open" ref="panel" class="search-panel" :style="originStyle">
        <div class="search-input-wrap">
          <Icon name="search" :size="17" class="search-icon" />
          <input
            ref="input"
            v-model="q"
            class="search-input"
            :placeholder="scope === 'article' ? '搜索文章标题、摘要、正文…' : scope === 'user' ? '搜索用户名、昵称…' : '搜索文档标题、正文…'"
            @keydown="onKeydown"
          />
          <kbd class="esc-hint">Esc</kbd>
        </div>

        <div class="scope-tabs">
          <button class="scope-tab" :class="{ active: scope === 'article' }" @click="switchScope('article')">
            <Icon name="news" :size="14" />
            文章
          </button>
          <button class="scope-tab" :class="{ active: scope === 'user' }" @click="switchScope('user')">
            <Icon name="user" :size="14" />
            用户
          </button>
          <button class="scope-tab" :class="{ active: scope === 'doc' }" @click="switchScope('doc')">
            <Icon name="book" :size="14" />
            文档
          </button>
        </div>

        <div class="search-body">
          <div v-if="searching" class="search-hint"><span class="spinner"></span></div>
          <div v-else-if="!q.trim()" class="search-hint">
            输入关键词搜索{{
              scope === 'article' ? '社区文章' : scope === 'user' ? '社区成员' : '社区文档'
            }}<br />
            <span class="muted" style="font-size: 12px">↑↓ 选择 · Enter 打开 · Esc 关闭</span>
          </div>
          <div v-else-if="searchError" class="search-hint">
            {{ searchError }}
          </div>
          <div v-else-if="searched && !results.length" class="search-hint">
            没有找到相关{{ scope === 'article' ? '文章' : scope === 'user' ? '用户' : '文档' }}
          </div>

          <ul v-else class="search-results">
            <li
              v-for="(item, i) in results"
              :key="(isUserItem(item) ? 'u' : isDocItem(item) ? 'd' : 'a') + (item as any).id"
              class="search-item"
              :class="{ active: i === activeIndex }"
              @mouseenter="activeIndex = i"
              @click="openItem(item)"
            >
              <!-- 文档结果 -->
              <template v-if="isDocItem(item)">
                <div class="item-title">
                  {{ (item as DocSearchItem).title }}
                  <span class="badge badge-blue" style="margin-left: 8px">文档</span>
                </div>
                <div v-if="(item as DocSearchItem).matched_file" class="doc-sig">
                  内容命中「{{ (item as DocSearchItem).matched_file }}」
                </div>
                <div v-else-if="(item as DocSearchItem).summary" class="doc-sig">
                  {{ (item as DocSearchItem).summary }}
                </div>
                <div class="item-meta">
                  <span>{{ (item as DocSearchItem).author_name }}</span>
                  <span class="muted">{{ fmtDate((item as DocSearchItem).updated_at) }}</span>
                </div>
              </template>

              <!-- 文章结果 -->
              <template v-else-if="!isUserItem(item)">
                <div class="item-title">
                  {{ (item as ArticleListItem).title }}
                  <span class="badge badge-blue" style="margin-left: 8px">
                    {{ CATEGORY_LABELS[(item as ArticleListItem).category] ?? (item as ArticleListItem).category }}
                  </span>
                </div>
                <div class="item-meta">
                  <span>{{ (item as ArticleListItem).author_name }}</span>
                  <span class="muted">{{ fmtDate((item as ArticleListItem).published_at) }}</span>
                </div>
              </template>

              <!-- 用户结果 -->
              <template v-else>
                <div class="user-row">
                  <img v-if="(item as UserSearchItem).avatar" :src="(item as UserSearchItem).avatar" class="user-avatar" alt="" loading="lazy" decoding="async" />
                  <span v-else class="user-avatar user-avatar-fallback">
                    {{ (item as UserSearchItem).nickname.slice(0, 1) }}
                  </span>
                  <div>
                    <div class="item-title">
                      {{ (item as UserSearchItem).nickname }}
                      <span class="mono muted" style="margin-left: 6px">
                        @{{ (item as UserSearchItem).username }}
                      </span>
                    </div>
                    <div v-if="(item as UserSearchItem).signature" class="item-meta">
                      <span class="user-sig">{{ (item as UserSearchItem).signature }}</span>
                    </div>
                  </div>
                </div>
              </template>
            </li>
          </ul>
        </div>
          </div>
        </transition>
      </div>
    </transition>
  </teleport>
</template>

<style scoped>
.search-mask {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 12vh;
  z-index: 200;
}

.search-panel {
  width: min(560px, calc(100vw - 32px));
  background: var(--card);
  border-radius: 14px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.25);
  overflow: hidden;
}

.search-input-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
}

.search-icon {
  color: var(--text-3);
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 15.5px;
  font-family: inherit;
  color: var(--text);
  background: transparent;
}

.esc-hint {
  font-family: inherit;
  font-size: 11px;
  color: var(--text-3);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 1px 7px;
  background: var(--bg-soft);
}

.scope-tabs {
  display: flex;
  gap: 4px;
  padding: 8px 18px 0;
}

.scope-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: none;
  padding: 5px 14px;
  border-radius: 8px 8px 0 0;
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  color: var(--text-3);
  cursor: pointer;
}

.scope-tab:hover {
  color: var(--brand);
  background: var(--bg-soft);
}

.scope-tab.active {
  color: var(--brand);
  background: var(--bg-soft);
}

.search-body {
  max-height: 380px;
  overflow-y: auto;
}

.search-hint {
  text-align: center;
  color: var(--text-3);
  font-size: 13.5px;
  padding: 36px 16px;
  line-height: 1.9;
}

.search-results {
  list-style: none;
  padding: 6px;
}

.search-item {
  padding: 10px 14px;
  border-radius: 9px;
  cursor: pointer;
}

.search-item.active {
  background: var(--brand-light);
}

.item-title {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-meta {
  display: flex;
  gap: 12px;
  font-size: 12.5px;
  color: var(--text-2);
  margin-top: 3px;
}

.user-row {
  display: flex;
  align-items: center;
  gap: 11px;
}

.user-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.user-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}

.user-sig {
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.doc-sig {
  font-size: 12.5px;
  color: var(--text-2);
  margin-top: 3px;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ── 打开动画：面板从右上角搜索框位置缩放展开 ── */
.mask-enter-active,
.mask-leave-active {
  transition: opacity 0.25s ease;
}

.mask-enter-from,
.mask-leave-to {
  opacity: 0;
}

.zoom-enter-active {
  transition: transform 0.34s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.28s ease;
}

.zoom-leave-active {
  transition: transform 0.2s cubic-bezier(0.5, 0, 0.75, 0.4), opacity 0.16s ease;
}

.zoom-enter-from,
.zoom-leave-to {
  transform: scale(0.12);
  opacity: 0;
}
</style>
