<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import type { NotificationItem } from '@/types'
import { timeAgo, avatarSrc } from '@/utils/format'
import PageBar from '@/components/PageBar.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import Icon from '@/components/Icon.vue'

const router = useRouter()

const items = ref<NotificationItem[]>([])
const loading = ref(true)
const refreshing = ref(false)
const error = ref('')

async function load() {
  try {
    const data = await api.get<{ items: NotificationItem[] }>('/api/notifications')
    items.value = data.items
    // 进入消息页视为全部已读；只有接口成功后才在本地标记并清零导航角标
    try {
      await api.post('/api/notifications/read-all')
      const readAt = new Date().toISOString()
      items.value = items.value.map((n) => (n.read_at ? n : { ...n, read_at: readAt }))
      window.dispatchEvent(new CustomEvent('ccs:unread-changed', { detail: { count: 0 } }))
      error.value = ''
    } catch (e) {
      error.value = (e as Error).message
    }
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function refresh() {
  refreshing.value = true
  await load()
}

onMounted(load)

/** 评论 / 回复 的类型描述（文章与文档分别措辞） */
function labelOf(n: NotificationItem): string {
  if (n.doc_id) return n.type === 'reply' ? '回复了你的文档评论' : '评论了你的文档'
  return n.type === 'reply' ? '回复了你的评论' : '评论了你的文章'
}

/** 通知目标（文档 / 文章） */
function targetOf(n: NotificationItem): string {
  if (n.doc_id) return `/docs/${n.doc_id}`
  if (n.article_id) return `/article/${n.article_id}`
  return ''
}

function openNotification(n: NotificationItem) {
  const target = targetOf(n)
  if (target) router.push(target)
}
</script>

<template>
  <div class="page msg-page">
    <PageBar title="消息">
      <template #right><ThemeToggle /></template>
    </PageBar>

    <div class="msg-head-note">
      有人评论你的帖子或文档时会在这里通知 · 已读消息每天 0 点后自动清理
    </div>

    <van-pull-refresh v-model="refreshing" @refresh="refresh">
      <div v-if="loading" class="msg-list">
        <div v-for="i in 4" :key="i" class="skel-row">
          <div class="skeleton" style="width: 40px; height: 40px; border-radius: 50%"></div>
          <div style="flex: 1; display: flex; flex-direction: column; gap: 8px; padding-top: 2px">
            <div class="skeleton" style="height: 13px; width: 84%"></div>
            <div class="skeleton" style="height: 11px; width: 46%"></div>
          </div>
        </div>
      </div>

      <div v-else-if="error" class="empty-dir">
        <p class="empty-mark">◎</p>
        <p class="muted">{{ error }}</p>
        <button class="retry-btn press" type="button" @click="refresh">重试</button>
      </div>

      <div v-else-if="!items.length" class="empty-dir">
        <p class="empty-mark">◎</p>
        <p class="empty-title">暂无来信</p>
        <p class="muted">有人评论你的帖子或文档时会在这里通知你</p>
      </div>

      <ul v-else class="msg-list">
        <li
          v-for="n in items"
          :key="n.id"
          class="msg-item press"
          :class="{ clickable: !!targetOf(n) }"
          @click="openNotification(n)"
        >
          <span v-if="!n.read_at" class="unread-dot" aria-label="未读"></span>
          <img
            v-if="avatarSrc(n.actor_avatar)"
            :src="avatarSrc(n.actor_avatar)"
            class="m-avatar"
            alt=""
            loading="lazy"
          />
          <span v-else class="m-avatar m-fallback">{{ n.actor_name?.slice(0, 1) ?? '?' }}</span>
          <div class="m-main">
            <p class="m-content">
              <strong>{{ n.actor_name ?? '匿名用户' }}</strong>
              <span>{{ labelOf(n) }}</span>
              <span v-if="n.doc_id" class="m-article">《{{ n.doc_title ?? '文档' }}》</span>
              <span v-else-if="n.article_id" class="m-article">《{{ n.article_title ?? '帖子' }}》</span>
              <span v-else class="muted">（内容已删除）</span>
            </p>
            <p v-if="n.content" class="m-quote">「{{ n.content }}」</p>
            <time class="m-time muted num">{{ timeAgo(n.created_at) }}</time>
          </div>
          <Icon v-if="targetOf(n)" name="chevronRight" :size="14" class="m-arrow" />
        </li>
      </ul>
    </van-pull-refresh>
  </div>
</template>

<style scoped>
.msg-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.msg-head-note {
  padding: 10px 16px;
  font-size: 11.5px;
  color: var(--text-3);
  background: var(--bg-soft);
  border-bottom: 1px solid var(--border);
}

.msg-list {
  list-style: none;
  padding: 0 22px;
}

.skel-row {
  display: flex;
  gap: 12px;
  padding: 17px 0;
  border-bottom: 1px solid var(--border);
}

.msg-item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 17px 0;
  border-bottom: 1px solid var(--border);
}

.msg-item.clickable {
  cursor: pointer;
}

.unread-dot {
  position: absolute;
  top: 22px;
  left: -13px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--brand);
}

.m-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.m-fallback {
  background: var(--bg-soft);
  color: var(--text-2);
  font-weight: 700;
  font-size: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.m-main {
  flex: 1;
  min-width: 0;
}

.m-content {
  font-size: 13.5px;
  line-height: 1.7;
  word-break: break-word;
}

.m-content strong {
  color: var(--text);
  margin-right: 3px;
}

.m-article {
  color: var(--text);
}

.m-quote {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--text-2);
  background: var(--bg-soft);
  border-radius: 8px;
  padding: 7px 11px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.m-time {
  display: block;
  margin-top: 7px;
  font-size: 11px;
  letter-spacing: 0.06em;
}

.m-arrow {
  color: var(--text-3);
  margin-top: 14px;
  flex-shrink: 0;
}

/* 空态 */
.empty-dir {
  text-align: center;
  padding: 70px 20px;
}

.empty-mark {
  font-size: 32px;
  color: var(--text-3);
  margin-bottom: 12px;
}

.empty-title {
  font-size: 17px;
  font-weight: 800;
  margin-bottom: 8px;
}

.retry-btn {
  margin-top: 18px;
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--text);
  font-size: 13px;
  letter-spacing: 0.1em;
  padding: 8px 22px;
  border-radius: 3px;
}
</style>
