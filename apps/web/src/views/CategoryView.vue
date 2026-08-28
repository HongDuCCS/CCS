<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import type { ArticleListItem, PageResult } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'
import SpotlightCard from '@/components/SpotlightCard.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const current = computed(() => {
  const key = String(route.params.key ?? '')
  return CATEGORY_LABELS[key] ? key : ''
})

// 写文章按钮：登录可见；新闻分类仅管理员
const showWriteBtn = computed(
  () => auth.isLoggedIn && (auth.isAdmin || current.value !== 'news'),
)

const page = ref(parseInt((route.query.page as string) || '1', 10) || 1)
const loading = ref(true)
const error = ref('')
const result = ref<PageResult<ArticleListItem> | null>(null)

// 头条（第一页取最新一篇）+ 最新文章流
const lead = computed(() => (page.value === 1 ? (result.value?.items[0] ?? null) : null))
const streamItems = computed(() => {
  const items = result.value?.items ?? []
  return page.value === 1 ? items.slice(1) : items
})

async function load() {
  if (!current.value) return
  loading.value = true
  error.value = ''
  try {
    const query = new URLSearchParams({ category: current.value, page: String(page.value), pageSize: '10' })
    result.value = await api.get<PageResult<ArticleListItem>>(`/api/articles?${query}`)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function go(a: ArticleListItem) {
  router.push(`/article/${a.id}`)
}

function goPage(p: number) {
  page.value = p
  router.replace({ query: { page: String(p) } })
}

function fmtDate(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
}

watch([current, page], load)
onMounted(() => {
  if (!current.value) {
    router.replace('/')
    return
  }
  load()
})
</script>

<template>
  <div class="container">
    <template v-if="current">
      <div v-if="showWriteBtn" class="top-bar">
        <router-link :to="`/articles/new?category=${current}`" class="btn btn-primary write-btn">
          <Icon name="pen" :size="15" />
          写文章
        </router-link>
      </div>

      <div v-if="loading" class="skeleton-page">
        <div class="skeleton skeleton-lead"></div>
        <div class="skeleton skeleton-sec-title"></div>
        <div class="skeleton-grid">
          <div v-for="i in 6" :key="i" class="skeleton-card">
            <div class="skeleton skeleton-cover"></div>
            <div class="skeleton skeleton-line" style="width: 85%"></div>
            <div class="skeleton skeleton-line" style="width: 55%"></div>
          </div>
        </div>
      </div>
      <div v-else-if="error" class="alert alert-error">{{ error }}</div>
      <div v-else-if="!result?.items.length" class="card empty" style="padding: 60px 0">
        这个分类还没有文章
      </div>

      <template v-else>
        <!-- 头条（Lead Story，Straits Times Global 风） -->
        <SpotlightCard v-if="lead" v-reveal class="lead-card" @click="go(lead)">
          <img v-if="lead.cover" :src="lead.cover" class="lead-cover" alt="" />
          <div v-else class="lead-cover lead-cover-plain"></div>
          <div v-if="lead.cover" class="lead-overlay"></div>
          <span class="lead-flag">头条</span>
          <div class="lead-body">
            <span class="badge badge-blue lead-badge">
              {{ CATEGORY_LABELS[lead.category] ?? lead.category }}
            </span>
            <h1 class="lead-title">{{ lead.title }}</h1>
            <p class="lead-summary">{{ lead.summary || '（暂无摘要）' }}</p>
            <div class="lead-meta">
              <router-link :to="`/user/${lead.author_username}`" class="lead-author" @click.stop>
                <img v-if="lead.author_avatar" :src="lead.author_avatar" class="lead-avatar" alt="" />
                <span v-else class="lead-avatar lead-avatar-fallback">{{ lead.author_name.slice(0, 1) }}</span>
                {{ lead.author_name }}
              </router-link>
              <span>{{ fmtDate(lead.published_at ?? lead.created_at) }}</span>
            </div>
          </div>
        </SpotlightCard>

        <!-- 最新文章流 -->
        <section class="stream">
          <div class="stream-head">
            <h2 class="stream-title">最新文章</h2>
            <span class="stream-count">{{ result?.total ?? 0 }} 篇</span>
          </div>

          <div v-if="!streamItems.length" class="card empty" style="padding: 48px 0">
            暂无更多文章
          </div>
          <div v-else class="stream-grid">
            <SpotlightCard
              v-for="(a, i) in streamItems"
              :key="a.id"
              v-reveal="{ delay: (i % 3) * 80 }"
              class="stream-card"
              @click="go(a)"
            >
              <div v-if="a.cover" class="stream-cover-wrap">
                <img :src="a.cover" class="stream-cover" alt="" loading="lazy" decoding="async" />
                <span class="stream-badge">{{ CATEGORY_LABELS[a.category] ?? a.category }}</span>
              </div>
              <div class="stream-body">
                <div class="stream-item-title">{{ a.title }}</div>
                <p class="stream-summary">{{ a.summary || '（暂无摘要）' }}</p>
                <div class="stream-meta">
                  <router-link :to="`/user/${a.author_username}`" class="stream-author" @click.stop>
                    <img
                      v-if="a.author_avatar"
                      :src="a.author_avatar"
                      class="stream-avatar"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    <span v-else class="stream-avatar stream-avatar-fallback">
                      {{ a.author_name.slice(0, 1) }}
                    </span>
                    {{ a.author_name }}
                  </router-link>
                  <span class="muted">{{ fmtDate(a.published_at ?? a.created_at) }}</span>
                </div>
              </div>
            </SpotlightCard>
          </div>

          <div v-if="(result?.pages ?? 1) > 1" class="pager">
            <button class="btn btn-sm" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
            <span class="muted">{{ page }} / {{ result?.pages }}</span>
            <button class="btn btn-sm" :disabled="page >= (result?.pages ?? 1)" @click="goPage(page + 1)">
              下一页
            </button>
          </div>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
/* ── 骨架屏 ── */
.skeleton-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.skeleton-lead {
  height: 320px;
  border-radius: 16px;
  margin-bottom: 12px;
}

.skeleton-sec-title {
  width: 140px;
  height: 28px;
  margin: 8px 0;
}

.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
}

@media (max-width: 900px) {
  .skeleton-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 560px) {
  .skeleton-grid {
    grid-template-columns: 1fr;
  }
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

.top-bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 14px;
}

.write-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* ── 头条 ── */
.lead-card {
  position: relative;
  height: 320px;
  border-radius: 16px;
  cursor: pointer;
  box-shadow: var(--shadow), 0 10px 28px rgba(16, 32, 63, 0.12);
  margin-bottom: 26px;
}

@media (max-width: 640px) {
  .lead-card {
    height: 260px;
  }
}

.lead-cover {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 无封面：纯色深蓝底 */
.lead-cover-plain {
  background: linear-gradient(135deg, var(--navy-light), var(--navy));
}

.lead-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(10, 20, 40, 0.92) 0%,
    rgba(10, 20, 40, 0.6) 50%,
    rgba(10, 20, 40, 0.08) 100%
  );
}

.lead-flag {
  position: absolute;
  top: 14px;
  left: 14px;
  background: var(--brand);
  color: #fff;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 2px;
  padding: 4px 12px;
  border-radius: 6px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}

.lead-body {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 20px 24px;
  color: #fff;
}

.lead-badge {
  margin-bottom: 8px;
}

.lead-title {
  font-size: 25px;
  font-weight: 800;
  letter-spacing: -0.3px;
  line-height: 1.35;
  margin-bottom: 6px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (max-width: 640px) {
  .lead-title {
    font-size: 20px;
  }
}

.lead-summary {
  font-size: 13.5px;
  color: rgba(255, 255, 255, 0.78);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-bottom: 8px;
}

.lead-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.8);
}

.lead-author {
  display: flex;
  align-items: center;
  gap: 6px;
  color: rgba(255, 255, 255, 0.9);
}

.lead-author:hover {
  color: #ffffff;
  text-decoration: none;
}

.lead-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid rgba(255, 255, 255, 0.4);
  flex-shrink: 0;
}

.lead-avatar-fallback {
  background: var(--brand);
  color: #fff;
  font-weight: 700;
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* ── 最新文章流 ── */
.stream-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  padding-bottom: 10px;
}

.stream-title {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 2px;
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 8px;
}

.stream-title::before {
  content: '';
  display: inline-block;
  width: 4px;
  height: 18px;
  border-radius: 2px;
  background: var(--brand);
}

.stream-count {
  font-size: 12.5px;
  color: var(--text-3);
}

.stream-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
}

@media (max-width: 900px) {
  .stream-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 560px) {
  .stream-grid {
    grid-template-columns: 1fr;
  }
}

.stream-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  cursor: pointer;
  box-shadow: var(--shadow);
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
}

.stream-card:hover {
  transform: translateY(-3px);
  border-color: var(--brand);
  box-shadow: var(--shadow), 0 10px 24px rgba(30, 64, 175, 0.12);
}

.stream-cover-wrap {
  position: relative;
  aspect-ratio: 16 / 10;
  overflow: hidden;
}

.stream-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.stream-card:hover .stream-cover {
  transform: scale(1.05);
}

.stream-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  background: rgba(10, 20, 40, 0.72);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  padding: 3px 10px;
  border-radius: 999px;
  backdrop-filter: blur(4px);
}

.stream-body {
  padding: 12px 14px 14px;
}

.stream-item-title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 45px;
}

.stream-summary {
  color: var(--text-2);
  font-size: 13px;
  margin: 6px 0 9px;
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
  font-size: 12px;
  color: var(--text-3);
}

.stream-author {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-2);
  font-size: 12px;
  min-width: 0;
}

.stream-author:hover {
  color: var(--brand);
  text-decoration: none;
}

.stream-avatar {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.stream-avatar-fallback {
  background: var(--brand);
  color: #fff;
  font-weight: 700;
  font-size: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding-top: 22px;
  margin-top: 8px;
}
</style>
