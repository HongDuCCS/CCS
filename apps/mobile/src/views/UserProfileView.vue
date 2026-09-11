<script setup lang="ts">
// 用户主页：资料 + TA 的帖子 / TA 的文档
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import type { ArticleListItem, DocListItem, PublicUser } from '@/types'
import { parseContacts, formatContact, type ContactItem } from '@/utils/contact'
import { fmtDate, avatarSrc } from '@/utils/format'
import { showToast } from 'vant'
import ArticleCard from '@/components/ArticleCard.vue'
import DocCard from '@/components/DocCard.vue'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const route = useRoute()
const auth = useAuthStore()

const user = ref<PublicUser | null>(null)
const articles = ref<ArticleListItem[]>([])
const docs = ref<DocListItem[]>([])
const contacts = ref<ContactItem[]>([])
const loading = ref(true)
const docsLoading = ref(true)
const error = ref('')
const activeTab = ref(0)

const isSelf = computed(() => !!auth.user && auth.user.username === user.value?.username)

async function load(username: string) {
  loading.value = true
  error.value = ''
  user.value = null
  articles.value = []
  docs.value = []
  contacts.value = []
  try {
    const data = await api.get<{ user: PublicUser; articles: ArticleListItem[] }>(
      `/api/users/${encodeURIComponent(username)}`,
    )
    user.value = data.user
    articles.value = data.articles ?? []
    contacts.value = parseContacts(data.user.contact)
  } catch (e) {
    const status = (e as { status?: number }).status ?? 0
    error.value = status === 404 ? '这位用户不存在' : (e as Error).message || '加载失败'
  } finally {
    loading.value = false
  }
  loadDocs(username)
}

async function loadDocs(username: string) {
  docsLoading.value = true
  try {
    const data = await api.get<{ items: DocListItem[] }>(
      `/api/docs?author=${encodeURIComponent(username)}`,
    )
    docs.value = data.items
  } catch {
    docs.value = []
  } finally {
    docsLoading.value = false
  }
}

async function copyContact(c: ContactItem) {
  const text = c.value
  try {
    await navigator.clipboard?.writeText(text)
    showToast('已复制')
  } catch {
    showToast(text)
  }
}

onMounted(() => {
  const username = String(route.params.username ?? '')
  if (username) load(username)
})

watch(
  () => route.params.username,
  (username) => {
    if (typeof username === 'string' && username) load(username)
  },
)
</script>

<template>
  <div class="page user-page">
    <PageBar :title="user?.nickname ?? '用户主页'" />

    <div v-if="loading" key="loading" class="skel-wrap">
      <div class="skeleton" style="width: 76px; height: 76px; border-radius: 50%; margin: 0 auto 16px"></div>
      <div class="skeleton" style="height: 20px; width: 42%; margin: 0 auto 10px"></div>
      <div class="skeleton" style="height: 13px; width: 60%; margin: 0 auto"></div>
    </div>

    <div v-if="!loading && error" key="error" class="state-wrap">
      <p class="state-title">{{ error }}</p>
      <router-link to="/"><van-button size="small" plain class="state-btn">回首页</van-button></router-link>
    </div>

    <div v-if="!loading && !error && user" key="profile" class="user-main">
      <!-- 资料 -->
      <div class="profile">
        <img v-if="avatarSrc(user.avatar)" :src="user.avatar" class="p-avatar" alt="" />
        <span v-else class="p-avatar p-fallback">{{ user.nickname.slice(0, 1) }}</span>

        <div class="p-line">
          <h1 class="p-name">{{ user.nickname }}</h1>
          <span v-if="user.role === 'admin'" class="role-admin">管理员</span>
        </div>
        <p class="p-username muted num">@{{ user.username }}</p>
        <p v-if="user.signature" class="p-sign">{{ user.signature }}</p>
        <p class="p-joined muted num">加入于 {{ fmtDate(user.created_at) }}</p>

        <div v-if="contacts.length" class="p-contacts">
          <button
            v-for="(c, i) in contacts"
            :key="i"
            class="p-contact press"
            type="button"
            @click="copyContact(c)"
          >
            <Icon name="chat" :size="13" />
            <span class="ellipsis">{{ formatContact(c) }}</span>
            <Icon name="clipboard" :size="12" class="p-copy" />
          </button>
        </div>

        <p v-if="isSelf" class="p-self muted">这是你的主页</p>
      </div>

      <!-- TA 的帖子 / TA 的文档 -->
      <div class="tabs">
        <button class="tab press" :class="{ active: activeTab === 0 }" type="button" @click="activeTab = 0">
          帖子 · {{ articles.length }}
        </button>
        <button class="tab press" :class="{ active: activeTab === 1 }" type="button" @click="activeTab = 1">
          文档 · {{ docs.length }}
        </button>
      </div>

      <div class="list-wrap">
        <div v-if="activeTab === 0" key="posts">
          <div v-if="!articles.length" class="empty">
            <p class="muted">还没有发布过帖子</p>
          </div>
          <div v-else class="list">
            <ArticleCard v-for="a in articles" :key="a.id" :article="a" />
          </div>
        </div>

        <div v-if="activeTab === 1" key="docs">
          <div v-if="docsLoading" class="empty"><span class="spinner"></span></div>
          <div v-else-if="!docs.length" class="empty">
            <p class="muted">还没有创建过文档</p>
          </div>
          <div v-else class="list">
            <DocCard v-for="d in docs" :key="d.id" :doc="d" :show-author="false" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.user-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.skel-wrap {
  padding: 26px 18px;
}

/* 资料 */
.profile {
  text-align: center;
  padding: 24px 22px 18px;
  border-bottom: 1px solid var(--border);
}

.p-avatar {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--card);
  box-shadow: 0 0 0 1px var(--border);
  margin-bottom: 12px;
}

.p-fallback {
  background: var(--bg-soft);
  color: var(--text-2);
  font-weight: 700;
  font-size: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.p-line {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.p-name {
  font-size: 20px;
  font-weight: 800;
}

.p-username {
  margin-top: 3px;
  font-size: 12.5px;
}

.p-sign {
  margin-top: 10px;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--text-2);
  word-break: break-word;
}

.p-joined {
  margin-top: 8px;
  font-size: 11.5px;
}

.p-contacts {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 14px;
}

.p-contact {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-2);
  font-size: 12.5px;
  padding: 6px 12px;
  border-radius: 999px;
}

.p-contact:active {
  border-color: var(--brand);
  color: var(--brand);
}

.p-copy {
  color: var(--text-3);
  flex-shrink: 0;
}

.p-self {
  margin-top: 12px;
  font-size: 11.5px;
}

/* 分段切换 */
.tabs {
  display: flex;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
}

.tab {
  flex: 1;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
  padding: 8px 0;
  border-radius: 999px;
}

.tab.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-brand);
}

.list-wrap {
  padding: 12px 12px 0;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.empty {
  text-align: center;
  padding: 44px 20px;
  font-size: 13px;
}

.state-wrap {
  text-align: center;
  padding: 76px 20px;
}

.state-title {
  font-size: 15.5px;
  font-weight: 700;
  margin-bottom: 6px;
}

.state-btn {
  margin-top: 18px;
  border-color: var(--border-strong);
  color: var(--text);
}
</style>
