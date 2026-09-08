<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import type { ArticleListItem } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import Icon from '@/components/Icon.vue'
import SpotlightCard from '@/components/SpotlightCard.vue'

const router = useRouter()

const CATEGORY_ICONS: Record<string, string> = {
  news: 'news',
  project: 'rocket',
  knowledge: 'book',
  event: 'calendar',
}

const sections = Object.entries(CATEGORY_LABELS).map(([key, label]) => ({
  key,
  label,
  icon: CATEGORY_ICONS[key] ?? 'pin',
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

onMounted(async () => {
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

function go(a: ArticleListItem) {
  router.push(`/article/${a.id}`)
}

function fmtDate(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
}
</script>

<template>
  <div class="container">
    <!-- 头条区（现代报纸头版） -->
    <div v-if="headline" class="headline-grid">
      <!-- 主头条 -->
      <article class="hero-card" @click="go(headline)">
        <img v-if="headline.cover" :src="headline.cover" class="hero-cover" alt="" />
        <div v-else class="hero-cover hero-cover-plain"></div>
        <div v-if="headline.cover" class="hero-overlay"></div>
        <span class="hero-flag">头版头条</span>
        <div class="hero-body">
          <div class="hero-meta">
            <span class="badge badge-blue">
              {{ CATEGORY_LABELS[headline.category] ?? headline.category }}
            </span>
            <span class="hero-author">{{ headline.author_name }}</span>
            <span class="hero-time">{{ fmtDate(headline.published_at ?? headline.created_at) }}</span>
          </div>
          <h1 class="hero-title">{{ headline.title }}</h1>
          <p class="hero-summary">{{ headline.summary || '（暂无摘要）' }}</p>
        </div>
      </article>

      <!-- 次头条 -->
      <div class="secondary-col">
        <SpotlightCard
          v-for="s in secondary"
          :key="s.id"
          class="secondary-card"
          @click="go(s)"
        >
          <img v-if="s.cover" :src="s.cover" class="secondary-cover" alt="" loading="lazy" decoding="async" />
          <div class="secondary-body">
            <span class="badge badge-blue secondary-badge">
              {{ CATEGORY_LABELS[s.category] ?? s.category }}
            </span>
            <div class="secondary-title">{{ s.title }}</div>
            <div class="secondary-meta">
              {{ s.author_name }} · {{ fmtDate(s.published_at ?? s.created_at) }}
            </div>
          </div>
        </SpotlightCard>
      </div>
    </div>
    <div v-else-if="!latestLoading" class="card empty" style="padding: 60px 0">
      还没有文章，敬请期待
    </div>

    <!-- 加载骨架 -->
    <div v-if="latestLoading" class="skeleton-home">
      <div class="skeleton skeleton-hero"></div>
      <div v-for="i in 4" :key="i" class="skeleton-section">
        <div class="skeleton skeleton-sec-title"></div>
        <div class="skeleton-grid">
          <div v-for="j in 4" :key="j" class="skeleton-card">
            <div class="skeleton skeleton-cover"></div>
            <div class="skeleton skeleton-line" style="width: 85%"></div>
            <div class="skeleton skeleton-line" style="width: 55%"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- 分类栏目 -->
    <template v-else>
      <!-- 文档中心入口 -->
      <router-link to="/docs" class="card docs-entry">
        <span class="docs-entry-icon"><Icon name="book" :size="20" /></span>
        <span class="docs-entry-text">
          <span class="docs-entry-title">📚 文档中心</span>
          <span class="docs-entry-desc">每篇文档独立成册：命名、封面、文件与文件夹都归它自己</span>
        </span>
        <span class="docs-entry-go">
          进入
          <Icon name="arrowRight" :size="15" />
        </span>
      </router-link>

      <!-- 最近文档 -->
      <div v-if="recentDocs.length" class="recent-docs">
        <router-link v-for="d in recentDocs" :key="d.id" :to="`/docs/${d.id}`" class="card recent-doc">
          <div v-if="d.cover" class="recent-doc-cover">
            <img :src="d.cover" alt="" loading="lazy" decoding="async" />
          </div>
          <div v-else class="recent-doc-cover recent-doc-cover-plain">
            <Icon name="fileText" :size="20" />
          </div>
          <div class="recent-doc-body">
            <div class="recent-doc-title">{{ d.title }}</div>
            <p v-if="d.summary" class="recent-doc-summary">{{ d.summary }}</p>
            <div class="recent-doc-meta">
              <span>{{ d.author_name }}</span>
              <span class="muted">{{ fmtDate(d.updated_at) }}</span>
            </div>
          </div>
        </router-link>
      </div>

      <div class="sections">
        <section
          v-for="(s, si) in sections"
          :key="s.key"
          v-reveal="{ delay: si * 70 }"
          class="card section"
        >
      <div class="section-head">
        <h2 class="section-title">
          <span class="section-icon"><Icon :name="s.icon" :size="16" /></span>
          {{ s.label }}
        </h2>
        <router-link :to="`/category/${s.key}`" class="more">
          更多
          <Icon name="arrowRight" :size="14" />
        </router-link>
      </div>

      <div v-if="!articles[s.key]?.length" class="empty" style="padding: 28px 0">
        还没有内容，敬请期待
      </div>
      <div v-else class="card-grid">
        <SpotlightCard
          v-for="(a, i) in articles[s.key]"
          :key="a.id"
          v-reveal="{ delay: i * 60 }"
          class="mini-card"
          @click="go(a)"
        >
          <div v-if="a.cover" class="mini-cover-wrap">
            <img :src="a.cover" class="mini-cover" alt="" loading="lazy" decoding="async" />
          </div>
          <div class="mini-body">
            <div class="mini-title">{{ a.title }}</div>
            <div class="mini-meta">
              <router-link :to="`/user/${a.author_username}`" class="author" @click.stop>
                <img
                  v-if="a.author_avatar"
                  :src="a.author_avatar"
                  class="author-avatar"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span v-else class="author-avatar author-fallback">{{ a.author_name.slice(0, 1) }}</span>
                {{ a.author_name }}
              </router-link>
              <span class="muted">{{ fmtDate(a.published_at ?? a.created_at) }}</span>
            </div>
          </div>
        </SpotlightCard>
      </div>
      </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* ── 骨架屏 ── */
.skeleton-home {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.skeleton-hero {
  height: 360px;
  border-radius: 18px;
}

.skeleton-section {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px 22px;
  box-shadow: var(--shadow);
}

.skeleton-sec-title {
  width: 160px;
  height: 30px;
  margin-bottom: 16px;
}

.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.skeleton-card {
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  padding-bottom: 12px;
}

.skeleton-cover {
  aspect-ratio: 16 / 10;
  border-radius: 0;
  margin-bottom: 12px;
}

.skeleton-line {
  height: 13px;
  margin: 0 12px 8px;
}

/* ── 头条区 ── */
.headline-grid {
  display: grid;
  grid-template-columns: 1.55fr 1fr;
  gap: 18px;
  margin-bottom: 22px;
}

.hero-card {
  position: relative;
  /* 用 min-height：grid 行高由较高的一列决定，主头条会自动拉伸到与次头条列同高 */
  min-height: 360px;
  border-radius: 18px;
  overflow: hidden;
  cursor: pointer;
  box-shadow: var(--shadow), 0 12px 32px rgba(0, 0, 0, 0.12);
  transition: box-shadow 0.2s ease;
}

.hero-card:hover {
  box-shadow: var(--shadow), 0 16px 40px rgba(0, 0, 0, 0.18);
}

/* 旋转光束边框（科技感） */
.hero-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  background: conic-gradient(
    from var(--beam-angle),
    transparent 0deg 290deg,
    rgba(96, 165, 250, 0.85) 335deg,
    transparent 360deg
  );
  -webkit-mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  mask-composite: exclude;
  animation: border-beam 5s linear infinite;
  pointer-events: none;
}

@property --beam-angle {
  syntax: '<angle>';
  initial-value: 0deg;
  inherits: false;
}

@keyframes border-beam {
  to {
    --beam-angle: 360deg;
  }
}

.hero-cover {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 无封面：纯色深蓝底（不显示占位封面） */
.hero-cover-plain {
  background: linear-gradient(135deg, var(--navy-light), var(--navy));
}

.hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(10, 20, 40, 0.9) 0%,
    rgba(10, 20, 40, 0.55) 45%,
    rgba(10, 20, 40, 0.05) 100%
  );
}

.hero-flag {
  position: absolute;
  top: 16px;
  left: 16px;
  background: var(--brand);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 2px;
  padding: 4px 12px;
  border-radius: 6px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}

.hero-body {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 22px 26px;
  color: #fff;
}

.hero-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
}

.hero-title {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.3px;
  line-height: 1.35;
  margin-bottom: 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.hero-summary {
  font-size: 13.5px;
  color: rgba(255, 255, 255, 0.75);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 次头条 */
.secondary-col {
  display: flex;
  flex-direction: column;
  gap: 18px;
  /* 多余空间分到卡片之间：第一张贴顶、最后一张贴底，与主头条底部齐平 */
  justify-content: space-between;
}

.secondary-card {
  display: flex;
  gap: 14px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 14px;
  cursor: pointer;
  box-shadow: var(--shadow);
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
}

.secondary-card:hover {
  transform: translateY(-2px);
  border-color: var(--brand);
  box-shadow: var(--shadow), 0 8px 22px rgba(37, 99, 235, 0.12);
}

.secondary-cover {
  width: 92px;
  height: 76px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border);
}

.secondary-body {
  min-width: 0;
}

.secondary-badge {
  margin-bottom: 6px;
}

.secondary-title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.secondary-meta {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-3);
}

/* ── 分类栏目 ── */
.docs-entry {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 20px;
  padding: 16px 20px;
  color: var(--text);
  text-decoration: none;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.docs-entry:hover {
  border-color: var(--brand);
  text-decoration: none;
  box-shadow: var(--shadow), 0 6px 20px rgba(37, 99, 235, 0.1);
}

.docs-entry-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: var(--brand-light);
  color: var(--brand);
  flex-shrink: 0;
}

.docs-entry-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.docs-entry-title {
  font-size: 16px;
  font-weight: 800;
}

.docs-entry-desc {
  font-size: 12.5px;
  color: var(--text-2);
}

.docs-entry-go {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--brand);
  font-size: 13.5px;
  font-weight: 600;
  flex-shrink: 0;
}

/* 最近文档（首页） */
.recent-docs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}

.recent-doc {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 0;
  color: var(--text);
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
}

.recent-doc:hover {
  transform: translateY(-3px);
  border-color: var(--brand);
  text-decoration: none;
  box-shadow: var(--shadow), 0 10px 24px rgba(37, 99, 235, 0.12);
}

.recent-doc-cover {
  aspect-ratio: 16 / 7;
  overflow: hidden;
  background: var(--bg-soft);
}

.recent-doc-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.recent-doc-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  background: linear-gradient(135deg, var(--navy-light), var(--brand-light));
}

.recent-doc-body {
  padding: 11px 14px 13px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
}

.recent-doc-title {
  font-size: 14px;
  font-weight: 700;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.recent-doc-summary {
  font-size: 12px;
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
  font-size: 11.5px;
  color: var(--text-2);
}

/* 分类栏目 */
.section {
  padding: 18px 22px;
  margin-bottom: 20px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  padding-bottom: 12px;
}

.section-title {
  font-size: 16px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 9px;
  letter-spacing: 0.5px;
}

.section-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: var(--brand-light);
  color: var(--brand);
}

.more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--brand);
  padding: 4px 12px;
  border-radius: 7px;
  border: 1px solid var(--border);
  transition: all 0.15s;
}

.more:hover {
  background: var(--brand-light);
  border-color: var(--brand);
  text-decoration: none;
}

/* 分类卡片网格 */
.card-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.mini-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
}

.mini-card:hover {
  transform: translateY(-3px);
  border-color: var(--brand);
  box-shadow: var(--shadow), 0 10px 24px rgba(37, 99, 235, 0.14);
}

.mini-cover-wrap {
  aspect-ratio: 16 / 10;
  overflow: hidden;
}

.mini-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.mini-card:hover .mini-cover {
  transform: scale(1.05);
}

.mini-body {
  padding: 12px 14px 14px;
}

.mini-title {
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 43px;
}

.mini-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 9px;
  font-size: 12px;
  color: var(--text-3);
}

.author {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-2);
  font-size: 12px;
  min-width: 0;
}

.author:hover {
  color: var(--brand);
  text-decoration: none;
}

.author-avatar {
  width: 17px;
  height: 17px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.author-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
