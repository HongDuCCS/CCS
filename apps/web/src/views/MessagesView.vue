<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import Icon from '@/components/Icon.vue'
import { generateAvatar } from '@/utils/avatar'

interface NotificationItem {
  id: number
  type: string
  content: string
  read_at: string | null
  created_at: string
  article_id: number | null
  article_title: string | null
  doc_id: number | null
  doc_title: string | null
  actor_name: string | null
  actor_avatar: string | null
}

const router = useRouter()
const items = ref<NotificationItem[]>([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    const data = await api.get<{ items: NotificationItem[] }>('/api/notifications')
    items.value = data.items
    // 进入消息页视为已读
    try {
      await api.post('/api/notifications/read-all')
      const now = new Date().toISOString()
      // 同步本地列表已读态，并通知全局导航铃铛刷新未读数
      items.value = items.value.map((n) => (n.read_at ? n : { ...n, read_at: now }))
      window.dispatchEvent(new CustomEvent('ccs:unread-changed', { detail: { count: 0 } }))
    } catch {
      /* 标记已读失败时保留未读状态，不改动全局未读数 */
    }
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
})

function fmtTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

function openNotification(n: NotificationItem) {
  if (n.doc_id) router.push(`/docs/${n.doc_id}`)
  else if (n.article_id) router.push(`/article/${n.article_id}`)
}

/** 通知文案：按来源（文章/文档）区分 */
function notifyText(n: NotificationItem) {
  if (n.doc_id) return n.type === 'reply' ? '回复了你的文档评论' : '评论了你的文档'
  return n.type === 'reply' ? '回复了你的评论' : '评论了你的文章'
}
</script>

<template>
  <div class="container narrow tool-page">
    <div class="page-head">
      <h1 class="page-title">消息</h1>
      <span class="muted" style="font-size: 13px">已读消息会在每天 0 点后自动清理</span>
    </div>

    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else-if="error" class="alert alert-error">{{ error }}</div>

    <div v-else class="card msg-card">
      <div v-if="!items.length" class="empty" style="padding: 60px 0">
        <Icon name="bell" :size="36" style="opacity: 0.4; margin-bottom: 10px" />
        <p>暂无消息</p>
        <p class="muted" style="font-size: 12.5px">有人评论你的文章时会在这里通知你</p>
      </div>

      <ul v-else class="msg-list">
        <li
          v-for="n in items"
          :key="n.id"
          class="msg-item"
          :class="{ unread: !n.read_at, clickable: !!n.article_id || !!n.doc_id }"
          @click="openNotification(n)"
        >
          <span class="msg-dot" v-if="!n.read_at"></span>
          <img
            :src="n.actor_avatar || generateAvatar(n.actor_name ?? 'ccs')"
            class="msg-avatar"
            alt=""
            loading="lazy"
            decoding="async"
          />
          <div class="msg-body">
            <p class="msg-content">
              <strong>{{ n.actor_name ?? '匿名用户' }}</strong>
              <span>{{ notifyText(n) }}</span>
              <span v-if="n.doc_id" class="msg-article">《{{ n.doc_title ?? '文档' }}》</span>
              <span v-else-if="n.article_title" class="msg-article">《{{ n.article_title }}》</span>
              <span v-else class="muted">（内容已删除）</span>
            </p>
            <p v-if="n.content" class="msg-quote">「{{ n.content }}」</p>
            <span class="muted msg-time">{{ fmtTime(n.created_at) }}</span>
          </div>
          <Icon v-if="n.article_id || n.doc_id" name="chevronRight" :size="15" class="msg-arrow" />
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.narrow {
  max-width: 640px;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.msg-card {
  padding: 10px 18px;
}

.msg-list {
  list-style: none;
}

.msg-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 8px;
  border-radius: 10px;
  position: relative;
}

.msg-item + .msg-item {
  border-top: 1px solid var(--border);
}

.msg-item.clickable {
  cursor: pointer;
}

.msg-item.clickable:hover {
  background: var(--bg-soft);
}

.msg-item.unread {
  background: var(--brand-light);
  margin: 4px 0;
  padding: 16px 8px 16px 18px;
}

.msg-item.unread:hover {
  background: var(--hover);
}

.msg-dot {
  position: absolute;
  left: 4px;
  top: 20px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--brand);
}

.msg-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.msg-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.msg-body {
  flex: 1;
  min-width: 0;
}

.msg-content {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text);
  word-break: break-word;
}

.msg-article {
  color: var(--brand);
  font-weight: 600;
}

.msg-quote {
  font-size: 12.5px;
  color: var(--text-2);
  background: var(--bg-soft);
  border-radius: 7px;
  padding: 5px 10px;
  margin-top: 6px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.msg-time {
  display: block;
  font-size: 12px;
  margin-top: 5px;
}

.msg-arrow {
  flex-shrink: 0;
  color: var(--text-3);
  margin-top: 4px;
}

/* ── 统一工具页风格 ── */
.msg-item {
  border-radius: 0;
}

.msg-item.unread {
  background: transparent;
  margin: 0;
  box-shadow: inset 2px 0 0 var(--accent);
}

.msg-item.clickable:hover {
  background: transparent;
}

.msg-item.clickable:hover .msg-content {
  color: var(--accent);
}

.msg-avatar {
  border-radius: 0;
  border: none;
}

.msg-avatar-fallback {
  display: none;
}

.msg-dot {
  border-radius: 0;
}

.msg-quote {
  background: transparent;
  border-left: 2px solid var(--accent);
  border-radius: 0;
  padding: 4px 0 4px 10px;
}

.msg-time {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.04em;
}

.msg-article {
  color: var(--accent);
}

</style>
