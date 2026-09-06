<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { api } from '@/api'
import type { ArticleListItem } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const items = ref<ArticleListItem[]>([])
const loading = ref(true)
const error = ref('')
const notice = ref('')
const busy = ref<number | null>(null)

// ── 筛选 props（可选：不传 = 不过滤，AdminArticlesView 等其它引用方不受影响） ──
const props = withDefaults(
  defineProps<{
    categories?: string[] | null
    statuses?: string[] | null
  }>(),
  { categories: null, statuses: null },
)

// 核心过滤逻辑：分类之间/状态之间是“或”，分类与状态之间是“且”
const filtered = computed(() =>
  items.value.filter(
    (a) =>
      (!props.categories || props.categories.includes(a.category)) &&
      (!props.statuses || props.statuses.includes(a.status)),
  ),
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ items: ArticleListItem[] }>('/api/admin/articles')
    items.value = data.items
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

async function togglePublish(a: ArticleListItem) {
  busy.value = a.id
  notice.value = ''
  try {
    const publish = a.status !== 'published'
    const res = await api.patch<{ message: string }>(`/api/admin/articles/${a.id}/publish`, {
      publish,
    })
    notice.value = res.message
    await load()
  } catch (e) {
    notice.value = (e as Error).message
  } finally {
    busy.value = null
  }
}

const deleteTarget = ref<ArticleListItem | null>(null)
const deleting = ref(false)

function askRemove(a: ArticleListItem) {
  deleteTarget.value = a
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target) return
  deleting.value = true
  try {
    await api.delete(`/api/articles/${target.id}`)
    deleteTarget.value = null
    notice.value = ''
    await load()
  } catch (e) {
    notice.value = (e as Error).message
    deleteTarget.value = null
  } finally {
    deleting.value = false
  }
}

// ── 长按 1.2 秒删除（ease-out 缓动：由快到慢；松手快速回退） ──
const HOLD_MS = 1200
const holding = ref(false)
const pressProgress = ref(0)
let rafId: number | null = null
let holdStart = 0

function startHold() {
  if (deleting.value) return
  holdStart = performance.now()
  holding.value = true
  const tick = (now: number) => {
    const elapsed = now - holdStart
    const t = Math.min(1, elapsed / HOLD_MS)
    // 四次 ease-out：起步更快、接近满格时放缓
    pressProgress.value = (1 - Math.pow(1 - t, 4)) * 100
    if (t >= 1) {
      stopHold()
      confirmDelete()
      return
    }
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

function stopHold() {
  holding.value = false
  pressProgress.value = 0
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
}

onMounted(load)

onBeforeUnmount(() => {
  if (rafId !== null) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div>
    <div
      v-if="notice"
      class="alert"
      :class="notice.startsWith('已') ? 'alert-success' : 'alert-error'"
    >
      {{ notice }}
    </div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else-if="!items.length" class="empty">还没有文章</div>
    <div v-else-if="!filtered.length" class="empty">没有符合筛选条件的文章</div>

    <div v-else class="card table-wrap" style="padding: 12px">
      <table class="table">
        <thead>
          <tr>
            <th>标题</th>
            <th>分类</th>
            <th>作者</th>
            <th>状态</th>
            <th>更新时间</th>
            <th style="width: 210px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in filtered" :key="a.id">
            <td style="max-width: 260px">
              <router-link :to="`/article/${a.id}`" style="font-weight: 600">{{ a.title }}</router-link>
            </td>
            <td><span class="badge badge-blue">{{ CATEGORY_LABELS[a.category] ?? a.category }}</span></td>
            <td>{{ a.author_name }}</td>
            <td>
              <span class="badge" :class="a.status === 'published' ? 'badge-green' : 'badge-yellow'">
                {{ a.status === 'published' ? '已发布' : '草稿' }}
              </span>
            </td>
            <td class="muted">{{ fmtDate(a.updated_at) }}</td>
            <td>
              <div style="display: flex; gap: 6px; flex-wrap: wrap">
                <router-link :to="`/articles/${a.id}/edit`" class="btn btn-sm">编辑</router-link>
                <button
                  v-if="auth.isAdmin"
                  class="btn btn-sm"
                  :disabled="busy === a.id"
                  @click="togglePublish(a)"
                >
                  {{ a.status === 'published' ? '下架' : '发布' }}
                </button>
                <button class="btn btn-sm btn-danger" @click="askRemove(a)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 删除文章确认弹窗（放在根 div 内部保持单根节点） -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="deleteTarget" class="del-mask" @click.self="deleteTarget = null">
          <div class="del-modal">
            <h3 class="del-title">确定删除这篇文章吗？</h3>
            <p class="del-article">《{{ deleteTarget.title }}》</p>
            <p class="del-warn">
              删除后文章内容及其全部评论将<strong>永久删除，无法恢复</strong>。请确认是否继续操作。
            </p>
            <div class="del-actions">
              <button
                class="btn btn-danger btn-hold"
                :class="{ 'is-holding': holding }"
                :disabled="deleting"
                @pointerdown.prevent="startHold"
                @pointerup="stopHold"
                @pointerleave="stopHold"
                @pointercancel="stopHold"
                @contextmenu.prevent
              >
                <span class="hold-bar" :style="{ width: pressProgress + '%' }"></span>
                <span class="hold-label">长按删除</span>
              </button>
              <button class="btn" :disabled="deleting" @click="deleteTarget = null">取消</button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>
  </div>
</template>

<style scoped>
/* ── 删除确认弹窗 ── */
.del-mask {
  position: fixed;
  inset: 0;
  background: rgba(10, 16, 30, 0.6);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 300;
  padding: 20px;
}

.del-modal {
  width: 100%;
  max-width: 420px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 18px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.35);
  padding: 30px 32px;
  text-align: center;
}

.del-title {
  font-size: 18px;
  font-weight: 800;
  margin-bottom: 8px;
}

.del-article {
  font-size: 14.5px;
  color: var(--text-2);
  margin-bottom: 16px;
  word-break: break-all;
}

.del-warn {
  font-size: 13.5px;
  color: var(--text-2);
  line-height: 1.8;
  background: var(--warning-bg);
  border-radius: 10px;
  padding: 12px 16px;
  margin-bottom: 20px;
}

.del-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
}

/* ── 长按删除按钮 ── */
.btn-hold {
  position: relative;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
}

.hold-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 0%;
  /* 红色进度条（略透明，保证按钮上的文字始终可读） */
  background: var(--danger);
  opacity: 0.5;
  pointer-events: none;
  /* 松手时：快速滑回起点 */
  transition: width 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}

/* 按住期间逐帧驱动进度，必须禁用过渡，保证对数曲线精确 */
.btn-hold.is-holding .hold-bar {
  transition: none;
}

.hold-label {
  position: relative;
  z-index: 1;
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.22s ease;
}

.modal-enter-active .del-modal,
.modal-leave-active .del-modal {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .del-modal {
  transform: translateY(14px) scale(0.96);
  opacity: 0;
}

.modal-leave-to .del-modal {
  transform: translateY(8px) scale(0.97);
  opacity: 0;
}
</style>
