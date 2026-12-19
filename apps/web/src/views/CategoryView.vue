<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import type { ArticleListItem, PageResult } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'
import GradualBlur from '@/components/GradualBlur.vue'
import { generateAvatar } from '@/utils/avatar'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const current = computed(() => {
  const key = String(route.params.key ?? '')
  return CATEGORY_LABELS[key] ? key : ''
})

const currentLabel = computed(() => CATEGORY_LABELS[current.value] ?? '')

// 写文章按钮：登录可见；新闻分类仅管理员
const showWriteBtn = computed(
  () => auth.isLoggedIn && (auth.isAdmin || current.value !== 'news'),
)

function parsePage(value: unknown): number {
  const raw = Array.isArray(value) ? value[0] : value
  const n = parseInt(String(raw ?? ''), 10)
  return Number.isFinite(n) && n > 0 ? n : 1
}

const page = ref(parsePage(route.query.page))
const loading = ref(true)
const error = ref('')
const result = ref<PageResult<ArticleListItem> | null>(null)
let loadSeq = 0

// 头条（第一页取最新一篇）+ 最新文章流
const lead = computed(() => (page.value === 1 ? (result.value?.items[0] ?? null) : null))
const streamItems = computed(() => {
  const items = result.value?.items ?? []
  return page.value === 1 ? items.slice(1) : items
})

async function load() {
  if (!current.value) return
  const seq = ++loadSeq
  const category = current.value
  const pageNum = page.value
  loading.value = true
  error.value = ''
  try {
    const query = new URLSearchParams({
      category,
      page: String(pageNum),
      pageSize: '10',
    })
    const data = await api.get<PageResult<ArticleListItem>>(`/api/articles?${query}`)
    // 只接受当前分类/页码对应的最新响应
    if (seq !== loadSeq) return
    result.value = data
  } catch (e) {
    if (seq !== loadSeq) return
    error.value = (e as Error).message
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

function go(a: ArticleListItem) {
  router.push(`/article/${a.id}`)
}

function goPage(p: number) {
  if (p < 1 || p === page.value) return
  router.replace({ query: { ...route.query, page: String(p) } })
}

function fmtDate(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
}

// 分类或 URL 查询变化（含浏览器前进后退、跨分类跳转）都同步页码并重新加载
watch(
  () => [route.params.key, route.query.page] as const,
  ([key, queryPage]) => {
    const k = String(key ?? '')
    if (!CATEGORY_LABELS[k]) {
      loadSeq++
      loading.value = false
      if (route.path !== '/') void router.replace('/')
      return
    }
    page.value = parsePage(queryPage)
    void load()
  },
  { immediate: true },
)
</script>

<template>
  <div class="container category">
    <template v-if="current">
      <!-- 分类页头 -->
      <header class="category-head">
        <div class="category-heading">
          <span class="category-kicker">ALL POSTS / {{ current.toUpperCase() }}</span>
          <h1 class="category-title">
            <span class="prompt">></span>
            {{ currentLabel }}
          </h1>
        </div>
        <div class="category-side">
          <span class="category-count">{{ result?.total ?? 0 }} 篇</span>
          <router-link
            v-if="showWriteBtn"
            :to="`/articles/new?category=${current}`"
            class="write-link"
          >
            + 写文章
          </router-link>
        </div>
      </header>

      <div v-if="loading" class="skeleton-page">
        <div class="skeleton skeleton-lead"></div>
        <div class="skeleton skeleton-sec-title"></div>
        <div class="skeleton-grid">
          <div v-for="i in 4" :key="i" class="skeleton-card">
            <div class="skeleton skeleton-cover"></div>
            <div class="skeleton skeleton-line" style="width: 85%"></div>
            <div class="skeleton skeleton-line" style="width: 55%"></div>
          </div>
        </div>
      </div>
      <div v-else-if="error" class="alert alert-error">{{ error }}</div>
      <div v-else-if="!result?.items.length" class="empty" style="padding: 80px 0">
        这个分类还没有文章
      </div>

      <template v-else>
        <!-- 头条：通栏大图 + 黑色遮罩 -->
        <article v-if="lead" class="lead" @click="go(lead)">
          <img v-if="lead.cover" :src="lead.cover" class="lead-cover" alt="" />
          <div v-else class="lead-cover lead-cover-plain"></div>
          <div class="lead-shade"></div>

          <span class="lead-flag">/// LEAD</span>

          <div class="lead-bottom">
            <h2 class="lead-title">{{ lead.title }}</h2>
            <p class="lead-summary">{{ lead.summary || '（暂无摘要）' }}</p>
            <div class="lead-meta">
              <span class="lead-cat">{{ currentLabel }}</span>
              <span class="lead-sep">/</span>
              <span>{{ lead.author_name }}</span>
              <span class="lead-sep">/</span>
              <span>{{ fmtDate(lead.published_at ?? lead.created_at) }}</span>
            </div>
          </div>
        </article>

        <!-- 最新文章 -->
        <section class="stream">
          <div class="stream-head">
            <h2 class="stream-title">最新文章</h2>
            <span class="stream-count">{{ result?.total ?? 0 }} 篇</span>
          </div>

          <div v-if="!streamItems.length" class="empty" style="padding: 48px 0">
            暂无更多文章
          </div>
          <div v-else class="stream-grid">
            <article
              v-for="a in streamItems"
              :key="a.id"
              class="stream-card"
              @click="go(a)"
            >
              <div v-if="a.cover" class="stream-cover-wrap">
                <img :src="a.cover" class="stream-cover" alt="" loading="lazy" decoding="async" />
              </div>
              <div v-else class="stream-cover-wrap stream-cover-plain">
                <span>{{ currentLabel }}</span>
              </div>
              <div class="stream-body">
                <h3 class="stream-item-title">{{ a.title }}</h3>
                <p v-if="a.summary" class="stream-summary">{{ a.summary }}</p>
                <div class="stream-meta">
                  <router-link :to="`/user/${a.author_username}`" class="stream-author" @click.stop>
                    <img
                      :src="a.author_avatar || generateAvatar(a.author_username)"
                      class="stream-avatar"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    {{ a.author_name }}
                  </router-link>
                  <span>{{ fmtDate(a.published_at ?? a.created_at) }}</span>
                </div>
              </div>
            </article>
          </div>

          <div v-if="(result?.pages ?? 1) > 1" class="pager">
            <button class="pager-btn" :disabled="page <= 1" @click="goPage(page - 1)">
              &lt;- 上一页
            </button>
            <span class="pager-page">{{ page }} / {{ result?.pages }}</span>
            <button
              class="pager-btn"
              :disabled="page >= (result?.pages ?? 1)"
              @click="goPage(page + 1)"
            >
              下一页 -&gt;
            </button>
          </div>
        </section>
      </template>
    </template>

    <!-- 页面底部渐隐模糊 -->
    <GradualBlur
      target="page"
      position="bottom"
      height="48px"
      :strength="2"
      :div-count="6"
      :z-index="40"
      curve="bezier"
      :exponential="true"
    />
  </div>
</template>

<style scoped>
/* ── 页头 ── */
.category {
  padding-top: 6px;
}

.category-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 32px;
}

.category-heading {
  min-width: 0;
}

.category-kicker {
  display: block;
  margin-bottom: 8px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.18em;
  color: var(--text-3);
}

.category-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 44px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--text);
}

.category-title .prompt {
  font-family: var(--font-mono);
  font-size: 30px;
  font-weight: 700;
  color: var(--accent);
}

.category-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  flex-shrink: 0;
}

.category-count {
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  color: var(--text-3);
}

.write-link {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--accent);
}

.write-link:hover {
  text-decoration: underline;
}

/* ── 头条 ── */
.lead {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 420px;
  padding: 24px;
  margin-bottom: 64px;
  overflow: hidden;
  cursor: pointer;
  background: #111111;
}

.lead-cover {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.lead-cover-plain {
  background: #111111;
}

.lead-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.95) 0%, rgba(0, 0, 0, 0.7) 100%);
}

.lead-flag,
.lead-bottom {
  position: relative;
  z-index: 1;
}

.lead-flag {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.24em;
  color: var(--accent-bright);
  text-shadow: 0 2px 0 #000, 0 0 10px rgba(0, 0, 0, 0.6);
}

.lead-bottom {
  max-width: 820px;
}

.lead-title {
  font-size: clamp(2rem, 3.6vw, 3rem);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: #e5e5e5;
  margin-bottom: 12px;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.lead-summary {
  max-width: 62ch;
  font-size: 14px;
  line-height: 1.6;
  color: rgba(229, 229, 229, 0.72);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.lead-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.18em;
  color: rgba(229, 229, 229, 0.55);
}

.lead-cat {
  font-weight: 700;
  color: var(--accent-bright);
}

.lead-sep {
  color: rgba(229, 229, 229, 0.3);
}

/* ── 最新文章 ── */
.stream {
  margin-bottom: 64px;
}

.stream-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 24px;
}

.stream-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -0.01em;
  color: var(--text);
}

.stream-title::before {
  content: '>';
  font-family: var(--font-mono);
  font-weight: 700;
  color: var(--accent);
}

.stream-count {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--text-3);
}

.stream-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 24px;
}

.stream-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  background: transparent;
  cursor: pointer;
}

.stream-card:hover .stream-item-title {
  color: var(--accent);
}

.stream-cover-wrap {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--bg-soft);
}

.stream-cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.stream-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.18em;
  color: var(--text-3);
}

.stream-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-top: 12px;
}

.stream-item-title {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.35;
  color: var(--text);
  margin-bottom: 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.stream-summary {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.stream-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 16px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-3);
}

.stream-author {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  text-transform: uppercase;
  color: var(--text-2);
  min-width: 0;
}

.stream-author:hover {
  color: var(--accent);
  text-decoration: none;
}

.stream-avatar {
  width: 16px;
  height: 16px;
  border-radius: 0;
  object-fit: cover;
  flex-shrink: 0;
}

.stream-avatar-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--accent);
  font-weight: 700;
  font-size: 9px;
}

/* ── 分页 ── */
.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding-top: 40px;
}

.pager-btn {
  border: none;
  background: none;
  padding: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--text-2);
  cursor: pointer;
}

.pager-btn:hover:not(:disabled) {
  color: var(--accent);
}

.pager-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.pager-page {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--text-3);
}

/* ── 骨架屏 ── */
.skeleton-page {
  display: flex;
  flex-direction: column;
  gap: 40px;
}

.skeleton-lead {
  height: 420px;
  border-radius: 0;
}

.skeleton-sec-title {
  width: 200px;
  height: 34px;
  margin-bottom: 18px;
}

.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 24px;
}

.skeleton-card {
  border: none;
  border-top: 1px solid var(--border);
  border-radius: 0;
  padding: 16px 0 0;
}

.skeleton-cover {
  aspect-ratio: 16 / 9;
  border-radius: 0;
  margin-bottom: 12px;
}

.skeleton-line {
  height: 12px;
  margin: 0 0 8px;
}
</style>
