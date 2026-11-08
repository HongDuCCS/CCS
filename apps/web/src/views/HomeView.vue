<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import type { ArticleListItem, OnlineUser } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import Icon from '@/components/Icon.vue'
import GradualBlur from '@/components/GradualBlur.vue'
import OnlineRail from '@/components/OnlineRail.vue'
import { generateAvatar } from '@/utils/avatar'

const router = useRouter()

const sections = Object.entries(CATEGORY_LABELS).map(([key, label]) => ({
  key,
  label,
}))

// 头条区：跨分类最新文章
const latest = ref<ArticleListItem[]>([])
const latestLoading = ref(true)
// 分类栏目
const articles = reactive<Record<string, ArticleListItem[]>>({})

// 最近文档（首页展示）
interface DocItem {
  id: number
  title: string
  summary: string
  cover: string
  author_name: string
  author_username: string
  author_avatar: string | null
  updated_at: string
}
const recentDocs = ref<DocItem[]>([])

// 首页右侧在线列表（仅首页展示；全站心跳在 App.vue 里）
const onlineUsers = ref<OnlineUser[]>([])
const onlineTotal = ref(0)
const onlineLoaded = ref(false)

const headline = computed(() => latest.value[0] ?? null)
const secondary = computed(() => latest.value.slice(1, 4))

async function loadSection(key: string) {
  try {
    const data = await api.get<{ items: ArticleListItem[] }>(
      `/api/articles?category=${key}&pageSize=4`,
    )
    articles[key] = data.items
  } catch {
    articles[key] = []
  }
}

let onlineTimer: ReturnType<typeof setInterval> | null = null

async function loadOnline() {
  // 首页隐藏时不必刷新右侧列表；回到前台会由 visibilitychange 立即补一次
  if (document.visibilityState === 'hidden') return
  try {
    const data = await api.get<{ items?: OnlineUser[]; total?: number }>('/api/presence/online')
    const items = Array.isArray(data?.items) ? data.items : []
    onlineUsers.value = items
    onlineTotal.value = typeof data?.total === 'number' ? data.total : items.length
  } catch {
    /* 保留上一次列表；首次失败时显示空状态 */
  } finally {
    onlineLoaded.value = true
  }
}

function onOnlineVisibility() {
  if (document.visibilityState === 'visible') void loadOnline()
}

onMounted(async () => {
  void loadOnline()
  onlineTimer = setInterval(() => void loadOnline(), 30_000)
  document.addEventListener('visibilitychange', onOnlineVisibility)

  await Promise.all([
    api
      .get<{ items: ArticleListItem[] }>('/api/articles?pageSize=5')
      .then((d) => (latest.value = d.items))
      .catch(() => {}),
    ...sections.map((s) => loadSection(s.key)),
    api
      .get<{ items: DocItem[] }>('/api/docs?feed=1&pageSize=4')
      .then((d) => (recentDocs.value = d.items))
      .catch(() => {}),
  ])
  latestLoading.value = false
})

onBeforeUnmount(() => {
  if (onlineTimer) clearInterval(onlineTimer)
  onlineTimer = null
  document.removeEventListener('visibilitychange', onOnlineVisibility)
})

function go(a: ArticleListItem) {
  router.push(`/article/${a.id}`)
}

function fmtDate(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
}
</script>

<template>
  <div class="home-page">
    <div class="container home">
    <!-- 头条区：左右两栏等高的 CSS Grid -->
    <div v-if="headline" class="headline-grid" :class="{ solo: !secondary.length }">
      <!-- 主头条：图片铺满 + 纯黑遮罩 + 上下分离的 Flex 排版 -->
      <article class="hero-card" @click="go(headline)">
        <img v-if="headline.cover" :src="headline.cover" class="hero-cover" alt="" />
        <div v-else class="hero-cover hero-cover-plain"></div>
        <div class="hero-shade"></div>

        <span class="hero-flag">/// HEADLINE</span>

        <div class="hero-bottom">
          <h1 class="hero-title">{{ headline.title }}</h1>
          <p class="hero-summary">{{ headline.summary || '（暂无摘要）' }}</p>
          <div class="hero-meta">
            <span class="hero-cat">
              {{ CATEGORY_LABELS[headline.category] ?? headline.category }}
            </span>
            <span class="hero-meta-sep">/</span>
            <span>{{ headline.author_name }}</span>
            <span class="hero-meta-sep">/</span>
            <span>{{ fmtDate(headline.published_at ?? headline.created_at) }}</span>
          </div>
        </div>
      </article>

      <!-- 次头条：与左侧同高，条目等分 -->
      <div v-if="secondary.length" class="secondary-col">
        <article v-for="s in secondary" :key="s.id" class="secondary-item" @click="go(s)">
          <img
            v-if="s.cover"
            :src="s.cover"
            class="secondary-cover"
            alt=""
            loading="lazy"
            decoding="async"
          />
          <div v-else class="secondary-cover secondary-cover-plain">
            <Icon name="image" :size="18" />
          </div>
          <div class="secondary-body">
            <span class="secondary-cat">{{ CATEGORY_LABELS[s.category] ?? s.category }}</span>
            <div class="secondary-title">{{ s.title }}</div>
            <div class="secondary-meta">
              <span>{{ s.author_name }}</span>
              <span>{{ fmtDate(s.published_at ?? s.created_at) }}</span>
            </div>
          </div>
        </article>
      </div>
    </div>
    <div v-else-if="!latestLoading" class="empty">还没有文章，敬请期待</div>

    <!-- 加载骨架 -->
    <div v-if="latestLoading" class="skeleton-home">
      <div class="skeleton skeleton-hero"></div>
      <div v-for="i in 4" :key="i" class="skeleton-section">
        <div class="skeleton skeleton-sec-title"></div>
        <div class="skeleton-grid">
          <div v-for="j in 2" :key="j" class="skeleton-card">
            <div class="skeleton skeleton-cover"></div>
            <div class="skeleton skeleton-line" style="width: 85%"></div>
            <div class="skeleton skeleton-line" style="width: 55%"></div>
          </div>
        </div>
      </div>
    </div>

    <template v-else>
      <!-- 文档中心入口 -->
      <router-link to="/docs" class="docs-entry">
        <Icon name="book" :size="17" class="docs-entry-icon" />
        <span class="docs-entry-text">
          <span class="docs-entry-title">文档中心</span>
          <span class="docs-entry-desc">每篇文档独立成册：命名、封面、文件与文件夹都归它自己</span>
        </span>
        <span class="docs-entry-go">进入 -></span>
      </router-link>

      <!-- 最近文档 -->
      <div v-if="recentDocs.length" class="recent-docs">
        <router-link v-for="d in recentDocs" :key="d.id" :to="`/docs/${d.id}`" class="recent-doc">
          <div v-if="d.cover" class="recent-doc-cover">
            <img :src="d.cover" alt="" loading="lazy" decoding="async" />
          </div>
          <div class="recent-doc-body">
            <div class="recent-doc-title">{{ d.title }}</div>
            <p v-if="d.summary" class="recent-doc-summary">{{ d.summary }}</p>
            <div class="recent-doc-meta">
              <span>{{ d.author_name }}</span>
              <span>{{ fmtDate(d.updated_at) }}</span>
            </div>
          </div>
        </router-link>
      </div>

      <div class="sections">
        <section v-for="s in sections" :key="s.key" class="section">
          <!-- 标题下的 1px 骨架线，贯穿整行 -->
          <div class="section-head">
            <h2 class="section-title">{{ s.label }}</h2>
            <router-link :to="`/category/${s.key}`" class="more">
              更多 <span class="more-arrow">-></span>
            </router-link>
          </div>

          <div v-if="!articles[s.key]?.length" class="empty" style="padding: 24px 0">
            还没有内容，敬请期待
          </div>
          <div v-else class="card-grid">
            <article v-for="a in articles[s.key]" :key="a.id" class="mini-card" @click="go(a)">
              <div v-if="a.cover" class="mini-cover-wrap">
                <img :src="a.cover" class="mini-cover" alt="" loading="lazy" decoding="async" />
              </div>
              <div v-else class="mini-cover-wrap mini-cover-plain">
                <Icon name="image" :size="20" />
              </div>
              <div class="mini-body">
                <h3 class="mini-title">{{ a.title }}</h3>
                <p v-if="a.summary" class="mini-summary">{{ a.summary }}</p>
                <div class="mini-meta">
                  <router-link :to="`/user/${a.author_username}`" class="author" @click.stop>
                    <img
                      :src="a.author_avatar || generateAvatar(a.author_username)"
                      class="author-avatar"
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
        </section>
      </div>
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

    <aside class="home-online-slot" aria-label="在线成员">
      <OnlineRail :users="onlineUsers" :total="onlineTotal" :loaded="onlineLoaded" />
    </aside>
  </div>
</template>

<style scoped>
.home-page {
  position: relative;
}

/* 首页右侧在线栏：位于内容右边缘与浏览器右边缘之间。
   64px = 48px 框 + 4px 间距 + 12px 竖标签；
   1280px 时两侧各约 18px，更宽时最多离内容 32px。 */
.home-online-slot {
  position: absolute;
  top: 10px;
  bottom: 0;
  left: calc(50% + 540px + clamp(8px, calc(25% - 302px), 32px));
  width: 64px;
  z-index: 10;
  pointer-events: none;
}

@media (max-width: 1279px) {
  .home-online-slot {
    display: none;
  }
}

/* ── 页面与统一节奏：区块之间 64px ── */
.home {
  padding-top: 10px;
}

.headline-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
  gap: 48px;
  align-items: stretch;
  margin-bottom: 64px;
}

.headline-grid.solo {
  grid-template-columns: minmax(0, 1fr);
}

/* ── 骨架屏 ── */
.skeleton-home {
  display: flex;
  flex-direction: column;
  gap: 64px;
}

.skeleton-hero {
  height: 460px;
  border-radius: 0;
}

.skeleton-section {
  background: transparent;
  border: none;
  padding: 0;
}

.skeleton-sec-title {
  width: 200px;
  height: 34px;
  margin-bottom: 24px;
}

.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 32px 24px;
}

.skeleton-card {
  border: none;
  border-radius: 0;
  padding: 0;
}

.skeleton-cover {
  aspect-ratio: 16 / 9;
  border-radius: 0;
  margin-bottom: 16px;
}

.skeleton-line {
  height: 12px;
  margin: 0 0 8px;
}

/* ── Hero：图片铺满，黑色遮罩，Flex 上下张力 ── */
.hero-card {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 460px;
  padding: 24px;
  overflow: hidden;
  border-radius: 16px;
  cursor: pointer;
  background: #111111;
}

/* 强制铺满，绝不拉伸变形；渐变遮罩负责暗色 */
.hero-cover {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero-cover-plain {
  background: #111111;
}

/* 纯黑半透明遮罩，压掉图片细节 */
.hero-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.95) 0%, rgba(0, 0, 0, 0.6) 100%);
}

.hero-flag,
.hero-bottom {
  position: relative;
  z-index: 1;
}

.hero-flag {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.24em;
  color: var(--accent-bright);
}

.hero-bottom {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.hero-title {
  font-size: clamp(2.25rem, 4vw, 3rem);
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  color: #e2e8f0;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.45);
  margin-bottom: 12px;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.hero-summary {
  max-width: 52ch;
  font-size: 13.5px;
  line-height: 1.6;
  color: rgba(226, 232, 240, 0.72);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 作者 / 时间：浅灰等宽小字，字距拉大 */
.hero-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.18em;
  color: rgba(226, 232, 240, 0.55);
}

.hero-cat {
  font-weight: 700;
  color: var(--accent-bright);
}

.hero-meta-sep {
  color: rgba(226, 232, 240, 0.3);
}

/* ── 右侧列表：与左栏同高，条目等分撑满 ── */
.secondary-col {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  min-width: 0;
}

.secondary-item {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 16px 0;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  min-width: 0;
}

.secondary-item:last-child {
  border-bottom: none;
}

.secondary-item:hover .secondary-title {
  color: var(--accent);
}

/* 120×120 正方形，cover 裁剪 */
.secondary-cover {
  display: block;
  width: 120px;
  height: 120px;
  flex-shrink: 0;
  object-fit: cover;
  border-radius: 10px;
}

.secondary-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-soft);
  color: var(--text-3);
}

.secondary-body {
  flex: 1;
  min-width: 0;
}

.secondary-cat {
  display: inline-block;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--accent);
}

.secondary-title {
  margin: 8px 0 10px;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.3;
  color: var(--article-title);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.secondary-meta {
  display: flex;
  gap: 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-3);
}

/* ── 文档中心横幅 ── */
.docs-entry {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 0 0 64px;
  padding: 18px 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
}

.docs-entry:hover {
  border-color: var(--accent);
  text-decoration: none;
}

.docs-entry:hover .docs-entry-title {
  color: var(--accent);
}

.docs-entry:hover .docs-entry-go {
  text-decoration: underline;
}

.docs-entry-icon {
  flex-shrink: 0;
  color: var(--accent);
}

.docs-entry-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.docs-entry-title {
  font-size: 19px;
  font-weight: 900;
  letter-spacing: 0.01em;
}

.docs-entry-desc {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.06em;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.docs-entry-go {
  margin-left: auto;
  flex-shrink: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--accent);
}

/* ── 最近文档 ── */
.recent-docs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 28px;
  margin-bottom: 64px;
}

.recent-doc {
  display: flex;
  flex-direction: column;
  background: transparent;
  color: var(--text);
}

.recent-doc:hover {
  text-decoration: none;
}

.recent-doc:hover .recent-doc-title {
  color: var(--accent);
}

.recent-doc-cover {
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: 10px;
  background: var(--bg-soft);
}

.recent-doc-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.recent-doc-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
  padding: 12px 0 0;
}

.recent-doc-title {
  font-size: 15px;
  font-weight: 800;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.recent-doc-summary {
  font-size: 12.5px;
  color: var(--text-2);
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
  flex: 1;
}

.recent-doc-meta {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-3);
}

/* ── 分类区：2 列网格，标题下 1px 骨架线 ── */
.sections {
  display: flex;
  flex-direction: column;
  gap: 64px;
}

.section {
  padding: 0;
  border: none;
  background: transparent;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 24px;
}

.section-title {
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -0.01em;
  color: var(--text);
}

/* 终端提示符 */
.section-title::before {
  content: '>';
  margin-right: 10px;
  font-family: var(--font-mono);
  font-weight: 700;
  color: var(--accent);
}

.more {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--text-3);
}

.more:hover {
  color: var(--accent);
  text-decoration: none;
}

.more-arrow {
  display: inline-block;
  transition: transform 0.15s ease;
}

.more:hover .more-arrow {
  transform: translateX(2px);
}

/* 一行 2 篇，排满整行 */
.card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 24px;
}

.mini-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: transparent;
  cursor: pointer;
}

.mini-card:hover .mini-title {
  color: var(--accent);
}

/* 16:9 封面，直角铺满 */
.mini-cover-wrap {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 10px;
  background: var(--bg-soft);
}

.mini-cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mini-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
}

.mini-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-top: 12px;
}

.mini-title {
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

.mini-summary {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 作者 / 时间钉在卡片底部 */
.mini-meta {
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

.author {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  text-transform: uppercase;
  color: var(--text-2);
  min-width: 0;
}

.author:hover {
  color: var(--accent);
  text-decoration: none;
}

.author-avatar {
  width: 16px;
  height: 16px;
  border-radius: 0;
  object-fit: cover;
  flex-shrink: 0;
}

.author-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--accent);
  font-weight: 700;
  font-size: 9px;
}

@media (max-width: 860px) {
  .headline-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
    margin-bottom: 48px;
  }

  .secondary-item:first-child {
    border-top: 1px solid var(--border);
  }

  .recent-docs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .sections {
    gap: 48px;
  }

  .docs-entry,
  .recent-docs {
    margin-bottom: 48px;
  }
}

@media (max-width: 560px) {
  .card-grid,
  .recent-docs {
    grid-template-columns: minmax(0, 1fr);
  }

  .hero-card {
    min-height: 420px;
    padding: 20px;
  }

  .section-title {
    font-size: 24px;
  }

  .mini-title {
    font-size: 18px;
  }
}
</style>
