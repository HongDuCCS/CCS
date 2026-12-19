<script setup lang="ts">
// 全局搜索浮层：文章 / 用户 / 文档 三个范围（与桌面版一致）
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import type { ArticleListItem, DocSearchItem, UserSearchItem } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { fmtDate, avatarSrc } from '@/utils/format'
import { useSearchOverlay } from '@/composables/useSearchOverlay'
import Icon from '@/components/Icon.vue'

type Scope = 'article' | 'user' | 'doc'
type ResultItem = ArticleListItem | UserSearchItem | DocSearchItem

const SCOPES: { key: Scope; label: string; placeholder: string }[] = [
  { key: 'article', label: '帖子', placeholder: '搜索帖子标题、摘要、正文…' },
  { key: 'user', label: '用户', placeholder: '搜索用户名、昵称…' },
  { key: 'doc', label: '文档', placeholder: '搜索文档标题、概括、内部正文…' },
]

const { show, close } = useSearchOverlay()
const router = useRouter()

const scope = ref<Scope>('article')
const keyword = ref('')
const items = ref<ResultItem[]>([])
const searching = ref(false)
const searched = ref(false)

let debounceTimer: ReturnType<typeof setTimeout> | null = null
let requestSeq = 0

const placeholderOf = () => SCOPES.find((s) => s.key === scope.value)?.placeholder ?? ''

function cancelPending() {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  requestSeq++
  searching.value = false
}

watch(keyword, (q) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = null
  // 关键词一变就丢弃上一关键词的在途响应（不必等防抖触发）
  requestSeq++
  const value = q.trim()
  if (!value) {
    items.value = []
    searched.value = false
    searching.value = false
    return
  }
  debounceTimer = setTimeout(() => runSearch(value), 280)
})

async function runSearch(q: string) {
  const seq = ++requestSeq
  searching.value = true
  try {
    const kw = encodeURIComponent(q)
    if (scope.value === 'article') {
      const data = await api.get<{ items: ArticleListItem[] }>(`/api/articles?q=${kw}&pageSize=20`)
      if (seq !== requestSeq) return
      items.value = data.items
    } else if (scope.value === 'user') {
      const data = await api.get<{ items: UserSearchItem[] }>(`/api/users?q=${kw}&pageSize=20`)
      if (seq !== requestSeq) return
      items.value = data.items
    } else {
      const data = await api.get<{ items: DocSearchItem[] }>(`/api/docs/search?q=${kw}&limit=20`)
      if (seq !== requestSeq) return
      items.value = data.items
    }
    searched.value = true
  } catch {
    if (seq === requestSeq) {
      items.value = []
      searched.value = true
    }
  } finally {
    if (seq === requestSeq) searching.value = false
  }
}

function switchScope(s: Scope) {
  if (scope.value === s) return
  scope.value = s
  items.value = []
  searched.value = false
  cancelPending()
  if (keyword.value.trim()) runSearch(keyword.value.trim())
}

function isUser(item: ResultItem): item is UserSearchItem {
  return !('title' in item)
}

function isDoc(item: ResultItem): item is DocSearchItem {
  return 'title' in item && !('category' in item)
}

function openItem(item: ResultItem) {
  close()
  keyword.value = ''
  if (isUser(item)) router.push(`/user/${item.username}`)
  else if (isDoc(item)) router.push(`/docs/${item.id}`)
  else router.push(`/article/${(item as ArticleListItem).id}`)
}

function closeAndReset() {
  close()
  cancelPending()
  keyword.value = ''
  items.value = []
  searched.value = false
}

watch(show, (open) => {
  cancelPending()
  keyword.value = ''
  items.value = []
  searched.value = false
  scope.value = 'article'
})

onBeforeUnmount(() => {
  cancelPending()
  requestSeq++
})
</script>

<template>
  <transition name="fade">
    <div v-if="show" class="so-overlay">
      <!-- 顶部：返回 + 输入 + 取消 -->
      <div class="so-bar">
        <button class="so-back press" type="button" aria-label="关闭搜索" @click="closeAndReset">
          <Icon name="chevronLeft" :size="21" />
        </button>
        <div class="so-field">
          <Icon name="search" :size="15" class="so-field-ic" />
          <input
            v-model="keyword"
            class="so-input"
            type="search"
            enterkeyhint="search"
            autofocus
            :placeholder="placeholderOf()"
            aria-label="搜索"
          />
        </div>
        <button class="so-cancel press" type="button" @click="closeAndReset">取消</button>
      </div>

      <!-- 范围切换 -->
      <div class="so-scopes">
        <button
          v-for="s in SCOPES"
          :key="s.key"
          class="scope-chip press"
          :class="{ active: scope === s.key }"
          type="button"
          @click="switchScope(s.key)"
        >
          {{ s.label }}
        </button>
      </div>

      <!-- 结果区 -->
      <div class="so-body">
        <!-- 初始提示 -->
        <div v-if="!searched && !searching" class="so-state">
          <Icon name="search" :size="30" class="so-state-ic" />
          <p class="muted">
            {{
              scope === 'article'
                ? '输入关键词，检索帖子标题与正文'
                : scope === 'user'
                  ? '输入用户名或昵称，找人'
                  : '输入关键词，检索文档标题、概括与内部正文'
            }}
          </p>
        </div>

        <!-- 骨架 -->
        <div v-else-if="searching" class="so-list">
          <div v-for="i in 6" :key="i" class="skel-row">
            <div class="skeleton" style="height: 13px; width: 92%"></div>
            <div class="skeleton" style="height: 11px; width: 34%"></div>
          </div>
        </div>

        <!-- 空结果 -->
        <div v-else-if="!items.length" class="so-state">
          <p class="so-empty-mark">◎</p>
          <p class="so-empty-title">没有找到相关内容</p>
          <p class="muted">换个关键词试试</p>
        </div>

        <!-- 结果列表 -->
        <ul v-else class="so-list">
          <li
            v-for="(item, i) in items"
            :key="(isUser(item) ? 'u' : isDoc(item) ? 'd' : 'a') + i"
            class="so-row press"
            role="button"
            tabindex="0"
            @click="openItem(item)"
            @keydown.enter="openItem(item)"
          >
            <!-- 用户 -->
            <template v-if="isUser(item)">
              <img
                v-if="avatarSrc(item.avatar)"
                :src="item.avatar"
                class="so-avatar"
                alt=""
                loading="lazy"
              />
              <span v-else class="so-avatar so-avatar-fallback">{{ item.nickname.slice(0, 1) }}</span>
              <div class="so-row-main">
                <h3 class="so-row-title ellipsis">{{ item.nickname }}</h3>
                <p class="so-row-sub muted ellipsis">
                  @{{ item.username }}<template v-if="item.signature"> · {{ item.signature }}</template>
                </p>
              </div>
              <Icon name="chevronRight" :size="15" class="so-row-arrow" />
            </template>

            <!-- 文档 -->
            <template v-else-if="isDoc(item)">
              <div class="so-row-main">
                <h3 class="so-row-title ellipsis-2">{{ item.title }}</h3>
                <p v-if="item.matched_file" class="so-row-sub ellipsis">内容命中「{{ item.matched_file }}」</p>
                <p v-else-if="item.summary" class="so-row-sub muted ellipsis-2">{{ item.summary }}</p>
                <div class="so-row-meta">
                  <span class="cat-tag">文档</span>
                  <span class="so-row-author">{{ item.author_name }}</span>
                  <time class="so-row-time num">{{ fmtDate(item.updated_at) }}</time>
                </div>
              </div>
              <Icon name="chevronRight" :size="15" class="so-row-arrow" />
            </template>

            <!-- 帖子 -->
            <template v-else>
              <div class="so-row-main">
                <h3 class="so-row-title ellipsis-2">{{ (item as ArticleListItem).title }}</h3>
                <div class="so-row-meta">
                  <span class="cat-tag">
                    {{ CATEGORY_LABELS[(item as ArticleListItem).category] ?? (item as ArticleListItem).category }}
                  </span>
                  <span class="so-row-author">{{ (item as ArticleListItem).author_name }}</span>
                  <time class="so-row-time num">
                    {{ fmtDate((item as ArticleListItem).published_at ?? (item as ArticleListItem).created_at) }}
                  </time>
                </div>
              </div>
              <Icon name="chevronRight" :size="15" class="so-row-arrow" />
            </template>
          </li>
        </ul>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.so-overlay {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: var(--bg);
  display: flex;
  flex-direction: column;
}

/* 顶栏 */
.so-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: calc(env(safe-area-inset-top) + 6px) 10px 8px;
  background: var(--card);
  flex-shrink: 0;
}

.so-back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text);
}

.so-field {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 12px;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.so-field:focus-within {
  border-color: var(--border-strong);
  background: var(--card);
}

.so-field-ic {
  color: var(--text-3);
  flex-shrink: 0;
}

.so-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 14.5px;
  font-family: inherit;
}

.so-input::placeholder {
  color: var(--text-3);
}

.so-input::-webkit-search-cancel-button {
  -webkit-appearance: none;
}

.so-cancel {
  border: none;
  background: transparent;
  color: var(--text-2);
  font-size: 14px;
  padding: 8px 4px;
  flex-shrink: 0;
}

/* 范围 */
.so-scopes {
  display: flex;
  gap: 8px;
  padding: 10px 14px;
  background: var(--card);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.scope-chip {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  padding: 5px 14px;
  border-radius: 999px;
}

.scope-chip.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-brand);
}

/* 内容 */
.so-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.so-state {
  text-align: center;
  padding: 76px 24px;
}

.so-state-ic {
  color: var(--text-3);
  margin-bottom: 12px;
}

.so-empty-mark {
  font-size: 30px;
  color: var(--text-3);
  margin-bottom: 10px;
}

.so-empty-title {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 5px;
}

.so-list {
  list-style: none;
  padding: 4px 16px calc(14px + env(safe-area-inset-bottom));
}

.skel-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 0;
  border-bottom: 1px solid var(--border);
}

.so-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 2px;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
}

.so-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.so-avatar-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 700;
  font-size: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.so-row-main {
  flex: 1;
  min-width: 0;
}

.so-row-title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--text);
}

.so-row-sub {
  margin-top: 4px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-2);
}

.so-row-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.so-row-author {
  font-size: 12px;
  color: var(--text-3);
}

.so-row-time {
  font-size: 11.5px;
  color: var(--text-3);
  margin-left: auto;
}

.so-row-arrow {
  color: var(--text-3);
  flex-shrink: 0;
}
</style>
