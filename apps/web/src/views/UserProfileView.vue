<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import type { PublicUser } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'
import type { ContactItem } from '@/utils/contact'
import { formatContact, parseContacts } from '@/utils/contact'
import GradualBlur from '@/components/GradualBlur.vue'
import { generateAvatar } from '@/utils/avatar'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const profile = ref<PublicUser | null>(null)
const articles = ref<
  {
    id: number
    title: string
    summary: string
    category: string
    cover: string
    published_at: string
  }[]
>([])
const contacts = ref<ContactItem[]>([])
const loading = ref(true)
const error = ref('')

const isSelf = ref(false)

async function loadProfile(username: string) {
  loading.value = true
  error.value = ''
  profile.value = null
  articles.value = []
  contacts.value = []
  try {
    const data = await api.get<{ user: PublicUser; articles: any[] }>(
      `/api/users/${encodeURIComponent(username)}`,
    )
    profile.value = data.user
    articles.value = data.articles
    contacts.value = parseContacts(data.user.contact)
    isSelf.value = !!auth.user && auth.user.username === data.user.username
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

watch(
  () => route.params.username,
  (username) => {
    if (typeof username === 'string' && username) loadProfile(username)
  },
)

onMounted(() => {
  const username = String(route.params.username ?? '')
  loadProfile(username)
})

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
}
</script>

<template>
  <div class="container profile-page">
    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else-if="error" class="alert alert-error">{{ error }}</div>

    <template v-else-if="profile">
      <!-- 用户信息 -->
      <header class="profile-head">
        <img
          :src="profile.avatar || generateAvatar(profile.username)"
          class="profile-avatar"
          alt=""
          loading="lazy"
          decoding="async"
        />

        <div class="profile-info">
          <div class="profile-kicker">MEMBER / CCS</div>
          <div class="profile-nick-row">
            <h1 class="profile-nick">{{ profile.nickname }}</h1>
            <span class="profile-role">[{{ profile.role === 'admin' ? '管理员' : '成员' }}]</span>
          </div>
          <div class="profile-handle">@{{ profile.username }}</div>
          <div class="profile-meta">JOINED / {{ fmtDate(profile.created_at) }}</div>
        </div>

        <router-link v-if="isSelf" to="/settings" class="text-link">账号设置 -></router-link>
      </header>

      <div class="profile-grid">
        <!-- 联系方式 -->
        <aside class="contact-col">
          <p class="contact-signature">
            {{ profile.signature?.trim() || '落叶满空山，何处寻行迹？' }}
          </p>
          <h2 class="col-title">联系方式</h2>
          <div v-if="!contacts.length" class="muted-note">暂未填写联系方式</div>
          <ul v-else class="contact-list">
            <li v-for="(c, i) in contacts" :key="i" class="contact-item">
              <span class="contact-mark">//</span>
              <span>{{ formatContact(c) }}</span>
            </li>
          </ul>
        </aside>

        <!-- 文章 -->
        <section class="articles-col">
          <div class="col-head">
            <h2 class="col-title">
              TA 的文章
              <span class="count">{{ articles.length }}</span>
            </h2>
            <router-link v-if="isSelf" to="/articles" class="text-link">文章管理 -></router-link>
          </div>

          <div v-if="!articles.length" class="empty" style="padding: 48px 0">
            还没有发布过文章
          </div>
          <ul v-else class="article-list">
            <li
              v-for="a in articles"
              :key="a.id"
              class="article-item"
              @click="router.push(`/article/${a.id}`)"
            >
              <img
                v-if="a.cover"
                :src="a.cover"
                class="article-cover"
                alt=""
                loading="lazy"
                decoding="async"
              />
              <div v-else class="article-cover article-cover-plain">NO IMAGE</div>

              <div class="article-text">
                <span class="article-cat">{{ CATEGORY_LABELS[a.category] ?? a.category }}</span>
                <div class="article-title">{{ a.title }}</div>
                <p v-if="a.summary" class="article-summary">{{ a.summary }}</p>
                <div class="article-meta">{{ fmtDate(a.published_at) }}</div>
              </div>
            </li>
          </ul>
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
</template>

<style scoped>
.profile-page {
  padding-top: 6px;
}

/* ── 用户信息 ── */
.profile-head {
  display: flex;
  align-items: flex-start;
  gap: 28px;
  padding-bottom: 28px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 48px;
}

.profile-avatar {
  width: 96px;
  height: 96px;
  flex-shrink: 0;
  border-radius: 0;
  object-fit: cover;
}

.profile-info {
  flex: 1;
  min-width: 0;
}

.profile-kicker {
  margin-bottom: 8px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.18em;
  color: var(--text-3);
}

.profile-nick-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}

.profile-nick {
  font-size: 38px;
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: var(--text);
}

.profile-role {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--accent);
}

.profile-handle {
  margin-top: 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--text-3);
}

.contact-signature {
  margin: 0 0 22px;
  font-size: 14px;
  line-height: 1.75;
  color: var(--text-2);
}

.profile-meta {
  margin-top: 12px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-3);
}

.text-link {
  flex-shrink: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--accent);
  white-space: nowrap;
}

.text-link:hover {
  text-decoration: underline;
}

/* ── 联系方式 + 文章 ── */
.profile-grid {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 48px;
  align-items: start;
}

.col-title {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.01em;
  color: var(--text);
}

.col-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
}

.articles-col .count {
  margin-left: 8px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 400;
  color: var(--text-3);
}

.contact-col .col-title {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 8px;
}

.muted-note {
  font-size: 13px;
  color: var(--text-3);
}

.contact-list {
  list-style: none;
  display: flex;
  flex-direction: column;
}

.contact-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 0;
  border-bottom: 1px solid var(--border);
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-2);
  word-break: break-all;
}

.contact-mark {
  flex-shrink: 0;
  color: var(--accent);
  font-weight: 700;
}

/* ── 文章列表 ── */
.article-list {
  list-style: none;
}

.article-item {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 18px 0;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
}

.article-item:last-child {
  border-bottom: none;
}

.article-cover {
  display: block;
  width: 120px;
  height: 120px;
  flex-shrink: 0;
  object-fit: cover;
  filter: grayscale(100%) contrast(1.1);
  transition: filter 0.2s;
}

.article-item:hover .article-cover {
  filter: grayscale(0%) contrast(1);
}

.article-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-soft);
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
}

.article-text {
  flex: 1;
  min-width: 0;
}

.article-cat {
  display: inline-block;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--accent);
}

.article-title {
  margin: 6px 0 8px;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.3;
  color: var(--article-title);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.article-item:hover .article-title {
  color: var(--accent);
}

.article-summary {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.article-meta {
  margin-top: 10px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-3);
}
</style>
