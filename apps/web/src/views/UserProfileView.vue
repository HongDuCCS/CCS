<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import type { PublicUser } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'
import type { ContactItem } from '@/utils/contact'
import { formatContact, parseContacts } from '@/utils/contact'
import Icon from '@/components/Icon.vue'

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

// 修复：在个人资料页用搜索框跳转到其他用户时，路由参数变化但组件复用不触发 onMounted，
// 这里监听用户名变化重新加载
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
  <div class="container">
    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else-if="error" class="alert alert-error">{{ error }}</div>

    <div v-else-if="profile" class="profile-wrap">
      <!-- 顶部：用户信息横条 -->
      <div class="card profile-bar">
        <img v-if="profile.avatar" :src="profile.avatar" class="profile-avatar" alt="" loading="lazy" decoding="async" />
        <span v-else class="profile-avatar avatar-fallback">{{ profile.nickname.slice(0, 1) }}</span>

        <div class="profile-info">
          <div class="profile-nick-row">
            <h1 class="profile-nick">{{ profile.nickname }}</h1>
            <span class="badge" :class="profile.role === 'admin' ? 'badge-blue' : 'badge-gray'">
              {{ profile.role === 'admin' ? '管理员' : '成员' }}
            </span>
            <span class="mono muted">@{{ profile.username }}</span>
          </div>
          <p v-if="profile.signature" class="profile-signature">{{ profile.signature }}</p>
          <p class="muted" style="font-size: 12.5px">加入于 {{ fmtDate(profile.created_at) }}</p>
        </div>

        <router-link v-if="isSelf" to="/settings" class="btn btn-sm settings-btn">
          <Icon name="settings" :size="15" />
          账号设置
        </router-link>
      </div>

      <!-- 下方：1/4 联系方式 + 3/4 文章 -->
      <div class="below-grid">
        <!-- 左 1/4：联系方式 -->
        <aside class="card contact-card">
          <h2 class="sec-title">联系方式</h2>
          <div v-if="!contacts.length" class="muted contact-empty">
            暂未填写联系方式
          </div>
          <ul v-else class="contact-list">
            <li v-for="(c, i) in contacts" :key="i" class="contact-item">
              <span class="contact-dot"></span>
              {{ formatContact(c) }}
            </li>
          </ul>
        </aside>

        <!-- 右 3/4：文章 -->
        <div class="card articles-card">
          <div class="articles-head">
            <h2 class="sec-title">TA 的文章（{{ articles.length }}）</h2>
            <router-link v-if="isSelf" to="/articles" class="manage-btn">
              <Icon name="fileText" :size="14" />
              文章管理
            </router-link>
          </div>
          <div v-if="!articles.length" class="empty" style="padding: 36px 0">还没有发布过文章</div>
          <ul v-else class="article-list">
            <li
              v-for="a in articles"
              :key="a.id"
              class="article-item"
              @click="router.push(`/article/${a.id}`)"
            >
              <div class="article-text">
                <div class="article-title">{{ a.title }}</div>
                <p v-if="a.summary" class="article-summary">{{ a.summary }}</p>
                <div class="article-meta">
                  <span class="badge badge-blue">{{ CATEGORY_LABELS[a.category] ?? a.category }}</span>
                  <span class="muted">{{ fmtDate(a.published_at) }}</span>
                </div>
              </div>
              <img v-if="a.cover" :src="a.cover" class="article-cover" alt="封面" loading="lazy" decoding="async" />
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.profile-wrap {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ── 顶部用户信息横条 ── */
.profile-bar {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 22px 26px;
  flex-wrap: wrap;
}

.profile-avatar {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid var(--card);
  box-shadow: 0 0 0 1px var(--border), 0 6px 18px rgba(0, 0, 0, 0.12);
  flex-shrink: 0;
}

.avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.profile-info {
  flex: 1;
  min-width: 200px;
}

.profile-nick-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.profile-nick {
  font-size: 21px;
  font-weight: 800;
}

.profile-signature {
  color: var(--text-2);
  font-size: 14px;
  margin-top: 6px;
}

.settings-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

/* ── 下方 1/4 + 3/4 ── */
.below-grid {
  display: grid;
  grid-template-columns: 1fr 3fr;
  gap: 18px;
  align-items: start;
}

@media (max-width: 860px) {
  .below-grid {
    grid-template-columns: 1fr;
  }
}

/* 极窄屏：用户信息条紧凑化 */
@media (max-width: 480px) {
  .profile-bar {
    padding: 16px 14px;
    gap: 12px;
  }

  .profile-avatar {
    width: 58px;
    height: 58px;
  }

  .avatar-fallback {
    font-size: 22px;
  }

  .profile-info {
    min-width: 0;
  }

  .profile-nick {
    font-size: 18px;
  }
}

/* 联系方式（一列） */
.contact-card {
  padding: 18px 20px;
}

.sec-title {
  font-size: 15px;
  font-weight: 700;
  margin-bottom: 12px;
}

.contact-empty {
  font-size: 13px;
  padding: 8px 0;
}

.contact-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.contact-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-2);
  padding: 5px 0;
  word-break: break-all;
}

.contact-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--brand);
  flex-shrink: 0;
}

/* 文章 */
.articles-card {
  padding: 18px 22px;
}

.articles-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.manage-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 600;
  color: var(--brand);
  border: 1px solid var(--border);
  border-radius: 7px;
  padding: 4px 12px;
  transition: all 0.15s;
}

.manage-btn:hover {
  background: var(--brand-light);
  border-color: var(--brand);
  text-decoration: none;
}

.article-list {
  list-style: none;
}

.article-item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 13px 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.15s;
}

.article-item:hover {
  background: var(--bg-soft);
}

.article-item:last-child {
  padding-bottom: 13px;
}

.article-text {
  flex: 1;
  min-width: 0;
}

.article-title {
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.article-title:hover {
  color: var(--brand);
}

.article-cover {
  width: 110px;
  height: 70px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

@media (max-width: 480px) {
  .article-cover {
    width: 84px;
    height: 56px;
  }
}

.article-summary {
  color: var(--text-2);
  font-size: 13.5px;
  margin: 4px 0 6px;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.article-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
}
</style>
