<script setup lang="ts">
// 评论区（文章与文档共用）：支持回复（树形）、删除、底部固定输入条
// - postUrl：发表评论地址（如 /api/articles/1/comments）
// - deleteBase：删除评论地址前缀（如 /api/comments）
// - authorUsername：内容作者，可删除自己内容下的任意评论
import { computed, nextTick, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { avatarSrc, timeAgo } from '@/utils/format'
import type { Comment } from '@/types'
import { showConfirmDialog, showFailToast, showSuccessToast, showToast } from 'vant'
import Icon from '@/components/Icon.vue'

const props = withDefaults(
  defineProps<{
    items: Comment[]
    postUrl: string
    deleteBase: string
    authorUsername?: string
    loading?: boolean
    placeholder?: string
  }>(),
  { loading: false, placeholder: '友善评论，理性发言…' },
)

const emit = defineEmits<{ (e: 'refresh'): void }>()

const route = useRoute()
const auth = useAuthStore()

const text = ref('')
const posting = ref(false)
const replyTo = ref<Comment | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

const topComments = computed(() => props.items.filter((c) => c.parent_id === null))

/** 某条顶层评论下的全部回复（含对回复的回复，按时间展开） */
function repliesOf(rootId: number): Comment[] {
  const chain = new Map<number | null, Comment[]>()
  for (const c of props.items) {
    if (!chain.has(c.parent_id)) chain.set(c.parent_id, [])
    chain.get(c.parent_id)!.push(c)
  }
  const out: Comment[] = []
  const stack = [rootId]
  while (stack.length) {
    const pid = stack.pop()!
    for (const c of chain.get(pid) ?? []) {
      out.push(c)
      stack.push(c.id)
    }
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

function parentOf(c: Comment): Comment | null {
  if (!c.parent_id) return null
  return props.items.find((x) => x.id === c.parent_id) ?? null
}

function canDelete(c: Comment): boolean {
  if (!auth.user) return false
  if (auth.isAdmin) return true
  if (auth.user.username === c.username) return true
  return !!props.authorUsername && auth.user.username === props.authorUsername
}

function startReply(c: Comment) {
  replyTo.value = c
  nextTick(() => inputRef.value?.focus())
}

async function submit() {
  const content = text.value.trim()
  if (!content || posting.value) return
  posting.value = true
  const isReply = !!replyTo.value
  try {
    await api.post(props.postUrl, { content, parent_id: replyTo.value?.id ?? null })
    text.value = ''
    replyTo.value = null
    showSuccessToast(isReply ? '已回复' : '评论已发布')
    emit('refresh')
  } catch (e) {
    showFailToast((e as Error).message || '发表失败')
  } finally {
    posting.value = false
  }
}

async function remove(c: Comment) {
  try {
    await showConfirmDialog({
      title: '删除评论',
      message: '确定删除这条评论吗？',
      confirmButtonText: '删除',
      confirmButtonColor: 'var(--danger)',
    })
  } catch {
    return
  }
  try {
    await api.delete(`${props.deleteBase}/${c.id}`)
    showToast('已删除')
    emit('refresh')
  } catch (e) {
    showFailToast((e as Error).message || '删除失败')
  }
}
</script>

<template>
  <section class="comments">
    <h2 class="comments-title">评论 <span class="num">· {{ items.length }}</span></h2>

    <div v-if="loading" class="skel-wrap">
      <div v-for="i in 2" :key="i" class="skeleton" style="height: 44px; margin: 12px 0"></div>
    </div>

    <p v-else-if="!items.length" class="no-comment muted">还没有评论，来抢沙发</p>

    <ul v-else class="comment-list">
      <li v-for="c in topComments" :key="c.id" class="comment-item">
        <img v-if="avatarSrc(c.avatar)" :src="avatarSrc(c.avatar)" class="c-avatar" alt="" loading="lazy" />
        <span v-else class="c-avatar c-fallback">{{ c.nickname.slice(0, 1) }}</span>
        <div class="c-main">
          <div class="c-head">
            <router-link :to="`/user/${c.username}`" class="c-name">{{ c.nickname }}</router-link>
            <time class="c-time muted num">{{ timeAgo(c.created_at) }}</time>
            <button v-if="auth.isLoggedIn" class="c-act press" type="button" @click="startReply(c)">回复</button>
            <button v-if="canDelete(c)" class="c-act c-del press" type="button" @click="remove(c)">删除</button>
          </div>
          <p class="c-content">{{ c.content }}</p>

          <ul v-if="repliesOf(c.id).length" class="reply-list">
            <li v-for="r in repliesOf(c.id)" :key="r.id" class="comment-item reply">
              <img v-if="avatarSrc(r.avatar)" :src="avatarSrc(r.avatar)" class="c-avatar sm" alt="" loading="lazy" />
              <span v-else class="c-avatar sm c-fallback">{{ r.nickname.slice(0, 1) }}</span>
              <div class="c-main">
                <div class="c-head">
                  <router-link :to="`/user/${r.username}`" class="c-name">{{ r.nickname }}</router-link>
                  <time class="c-time muted num">{{ timeAgo(r.created_at) }}</time>
                  <button v-if="auth.isLoggedIn" class="c-act press" type="button" @click="startReply(r)">回复</button>
                  <button v-if="canDelete(r)" class="c-act c-del press" type="button" @click="remove(r)">删除</button>
                </div>
                <p class="c-content">
                  <template v-if="parentOf(r)">
                    回复
                    <router-link :to="`/user/${parentOf(r)!.username}`" class="reply-at">@{{ parentOf(r)!.nickname }}</router-link>
                    ：
                  </template>
                  {{ r.content }}
                </p>
              </div>
            </li>
          </ul>
        </div>
      </li>
    </ul>

    <!-- 底部输入条（放在根节点内，保持组件单根） -->
    <div class="composer">
    <div v-if="auth.isLoggedIn" class="composer-inner">
      <img v-if="avatarSrc(auth.user?.avatar)" :src="auth.user!.avatar!" class="me-avatar" alt="" />
      <span v-else class="me-avatar me-fallback">{{ (auth.user?.nickname ?? '我').slice(0, 1) }}</span>
      <div class="composer-box">
        <div v-if="replyTo" class="reply-target">
          <span>回复 @{{ replyTo.nickname }}</span>
          <button class="reply-cancel press" type="button" aria-label="取消回复" @click="replyTo = null">
            <Icon name="x" :size="12" />
          </button>
        </div>
        <input
          ref="inputRef"
          v-model="text"
          class="composer-input"
          type="text"
          maxlength="500"
          enterkeyhint="send"
          :placeholder="replyTo ? `回复 @${replyTo.nickname}…` : placeholder"
          @keydown.enter="submit"
        />
      </div>
      <button class="composer-send press" type="button" :disabled="!text.trim() || posting" @click="submit">
        {{ replyTo ? '回复' : '发送' }}
      </button>
    </div>
    <router-link v-else class="composer-login" :to="{ name: 'login', query: { redirect: route.fullPath } }">
      登录后参与评论
    </router-link>
    </div>
  </section>
</template>

<style scoped>
.comments {
  margin: 30px 0 10px;
}

.comments-title {
  font-size: 16px;
  font-weight: 800;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
}

.comments-title .num {
  font-size: 13px;
  color: var(--text-3);
  font-weight: 600;
}

.skel-wrap {
  padding: 12px 0;
}

.no-comment {
  text-align: center;
  padding: 26px 0 6px;
  font-size: 13px;
}

.comment-list,
.reply-list {
  list-style: none;
}

.reply-list {
  margin-top: 10px;
  padding-left: 10px;
  border-left: 2px solid var(--border);
}

.comment-item {
  display: flex;
  gap: 11px;
  padding: 15px 0;
  border-bottom: 1px solid var(--border);
}

.comment-item.reply {
  padding: 9px 0;
  border-bottom: none;
}

.comment-item:last-child {
  border-bottom: none;
}

.c-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.c-avatar.sm {
  width: 28px;
  height: 28px;
}

.c-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 600;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.c-main {
  flex: 1;
  min-width: 0;
}

.c-head {
  display: flex;
  align-items: baseline;
  gap: 9px;
}

.c-name {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text);
}

.c-time {
  font-size: 11px;
}

.c-act {
  border: none;
  background: transparent;
  color: var(--text-3);
  font-size: 12px;
  padding: 2px 4px;
}

.c-act:active {
  color: var(--brand);
}

.c-del {
  margin-left: auto;
}

.c-del:active {
  color: var(--danger);
}

.c-content {
  margin-top: 4px;
  font-size: 14.5px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.reply-at {
  color: var(--brand);
  font-weight: 600;
}

/* 底部输入条 */
.composer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  background: var(--card);
  border-top: 1px solid var(--border);
  padding: 8px 12px calc(8px + env(safe-area-inset-bottom));
}

.composer-inner {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.composer-box {
  flex: 1;
  min-width: 0;
}

.reply-target {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-3);
  padding: 0 4px 4px;
}

.reply-cancel {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: var(--bg-soft);
  color: var(--text-2);
  width: 16px;
  height: 16px;
  border-radius: 50%;
}

.me-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.me-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 600;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.composer-input {
  width: 100%;
  height: 36px;
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 0 14px;
  background: var(--bg);
  color: var(--text);
  font-size: 14px;
  font-family: inherit;
  outline: none;
}

.composer-input:focus {
  border-color: var(--text);
  background: var(--card);
}

.composer-send {
  border: none;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 13px;
  font-weight: 600;
  height: 34px;
  padding: 0 17px;
  border-radius: 17px;
  flex-shrink: 0;
}

.composer-send:disabled {
  opacity: 0.35;
}

.composer-login {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
  border: 1px solid var(--border-strong);
  border-radius: 20px;
  color: var(--text-2);
  font-size: 14px;
  font-weight: 600;
}
</style>
