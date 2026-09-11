<script setup lang="ts">
// 管理后台 · 文章管理
// 管理员：全部文章，可发布 / 下架；普通成员：只有自己写的文章（后端按角色返回）
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { showConfirmDialog, showFailToast, showToast } from 'vant'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { CATEGORY_LABELS } from '@/types'
import { timeAgo } from '@/utils/format'
import PageBar from '@/components/PageBar.vue'

/** 后台文章列表项（GET /api/admin/articles） */
interface AdminArticleItem {
  id: number
  title: string
  category: string
  status: 'draft' | 'published'
  created_at: string
  updated_at: string
  author_name: string | null
  author_avatar: string | null
}

type FilterKey = 'all' | 'draft' | 'published'

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'draft', label: '草稿' },
  { key: 'published', label: '已发布' },
]

const router = useRouter()
const auth = useAuthStore()

const items = ref<AdminArticleItem[]>([])
const loading = ref(true)
const refreshing = ref(false)
const error = ref('')
const filter = ref<FilterKey>('all')
/** 正在发布 / 下架 / 删除的文章 id（用于禁用按钮，避免重复点击） */
const busyId = ref<number | null>(null)

/** 本地筛选（后端没有筛选参数，一次拿全量） */
const visibleItems = computed(() =>
  filter.value === 'all' ? items.value : items.value.filter((a) => a.status === filter.value),
)

const roleNote = computed(() =>
  auth.isAdmin ? '管理员视角：全部文章，可发布 / 下架' : '这里只显示你自己写的文章',
)

const emptyState = computed(() => {
  if (filter.value === 'draft') return { title: '还没有草稿', desc: '保存为草稿的文章会留在这里' }
  if (filter.value === 'published') return { title: '还没有已发布的文章', desc: '发布之后就会出现在这里' }
  return { title: '还没有文章', desc: '写第一篇，这里就有内容了' }
})

function categoryLabel(key: string): string {
  return CATEGORY_LABELS[key] ?? key ?? '其他'
}

async function load(showSkeleton = false) {
  if (showSkeleton) loading.value = true
  try {
    const data = await api.get<{ items: AdminArticleItem[] }>('/api/admin/articles')
    items.value = data.items ?? []
    error.value = ''
  } catch (e) {
    const message = (e as Error).message || '加载失败'
    // 已有列表时（下拉刷新失败）保留内容只提示；一篇都没有才整页报错
    if (items.value.length) showFailToast(message)
    else error.value = message
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function refresh() {
  refreshing.value = true
  await load()
}

function retry() {
  error.value = ''
  loading.value = true
  load()
}

function switchFilter(key: FilterKey) {
  filter.value = key
}

/** 查看：已发布读正文，草稿直接进编辑 */
function open(item: AdminArticleItem) {
  if (item.status === 'published') router.push(`/article/${item.id}`)
  else router.push(`/write/${item.id}`)
}

function edit(item: AdminArticleItem) {
  router.push(`/write/${item.id}`)
}

/** 发布 / 下架（仅管理员可见） */
async function togglePublish(item: AdminArticleItem) {
  if (busyId.value !== null) return
  const publish = item.status !== 'published'
  busyId.value = item.id
  try {
    const data = await api.patch<{ ok: boolean; message?: string }>(
      `/api/admin/articles/${item.id}/publish`,
      { publish },
    )
    showToast(data.message || (publish ? '已发布' : '已下架'))
    await load()
  } catch (e) {
    showFailToast((e as Error).message || '操作失败')
  } finally {
    busyId.value = null
  }
}

/** 删除（作者或管理员，二次确认） */
async function remove(item: AdminArticleItem) {
  try {
    await showConfirmDialog({
      title: '删除文章',
      message: `确定删除《${item.title || '无标题'}》吗？删除后不可恢复。`,
      confirmButtonText: '删除',
      confirmButtonColor: 'var(--danger)',
    })
  } catch {
    return
  }
  busyId.value = item.id
  try {
    await api.delete(`/api/articles/${item.id}`)
    showToast('已删除')
    await load()
  } catch (e) {
    showFailToast((e as Error).message || '删除失败')
  } finally {
    busyId.value = null
  }
}

onMounted(() => load(true))
</script>

<template>
  <div class="page admin-page">
    <PageBar title="文章管理" />

    <p class="ad-note muted">{{ roleNote }}</p>

    <!-- 全部 / 草稿 / 已发布 -->
    <div class="ad-filter">
      <button
        v-for="f in FILTERS"
        :key="f.key"
        class="ad-pill press"
        :class="{ active: filter === f.key }"
        type="button"
        :aria-pressed="filter === f.key"
        @click="switchFilter(f.key)"
      >
        {{ f.label }}
      </button>
      <span class="ad-count muted num">{{ visibleItems.length }} 篇</span>
    </div>

    <div class="ad-wrap">
      <van-pull-refresh v-model="refreshing" @refresh="refresh">
        <div v-if="loading" key="loading">
          <div v-for="i in 4" :key="i" class="ad-card skel">
            <div class="skeleton" style="height: 15px; width: 68%; margin-bottom: 12px"></div>
            <div class="skeleton" style="height: 12px; width: 44%"></div>
          </div>
        </div>

        <div v-if="!loading && error" key="error" class="ad-state">
          <p class="ad-state-title">加载失败</p>
          <p class="muted">{{ error }}</p>
          <button class="ad-state-btn press" type="button" @click="retry">重新加载</button>
        </div>

        <div v-if="!loading && !error && !visibleItems.length" key="empty" class="ad-state">
          <p class="ad-state-mark">◎</p>
          <p class="ad-state-title">{{ emptyState.title }}</p>
          <p class="muted">{{ emptyState.desc }}</p>
        </div>

        <ul v-if="!loading && !error && visibleItems.length" key="list" class="ad-list">
          <li v-for="a in visibleItems" :key="a.id" class="ad-card press" @click="open(a)">
            <h3 class="ad-title ellipsis-2">{{ a.title || '（无标题）' }}</h3>

            <div class="ad-meta">
              <span class="cat-tag">{{ categoryLabel(a.category) }}</span>
              <span class="ad-st" :class="a.status === 'published' ? 'st-pub' : 'st-draft'">
                {{ a.status === 'published' ? '已发布' : '草稿' }}
              </span>
              <span class="ad-author ellipsis-1">{{ a.author_name || '匿名' }}</span>
              <time class="ad-time num">{{ timeAgo(a.updated_at) }}</time>
            </div>

            <div class="ad-actions" @click.stop>
              <button class="ad-btn press" type="button" @click="open(a)">查看</button>
              <button class="ad-btn press" type="button" @click="edit(a)">编辑</button>
              <button
                v-if="auth.isAdmin"
                class="ad-btn press"
                type="button"
                :disabled="busyId === a.id"
                @click="togglePublish(a)"
              >
                {{ a.status === 'published' ? '下架' : '发布' }}
              </button>
              <button
                class="ad-btn ad-btn-danger press"
                type="button"
                :disabled="busyId === a.id"
                @click="remove(a)"
              >
                删除
              </button>
            </div>
          </li>
        </ul>
      </van-pull-refresh>
    </div>
  </div>
</template>

<style scoped>
.admin-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.ad-note {
  padding: 10px 16px;
  font-size: 11.5px;
  color: var(--text-3);
  background: var(--bg-soft);
  border-bottom: 1px solid var(--border);
}

/* ── 筛选胶囊 ── */
.ad-filter {
  position: sticky;
  top: calc(52px + env(safe-area-inset-top));
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: var(--card);
  border-bottom: 1px solid var(--border);
}

.ad-pill {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
  padding: 6px 14px;
  border-radius: 999px;
}

.ad-pill.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-brand);
}

.ad-count {
  margin-left: auto;
  font-size: 11.5px;
}

.ad-wrap {
  padding: 12px 12px 0;
}

/* ── 列表卡片 ── */
.ad-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ad-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 13px 14px;
  box-shadow: var(--shadow);
  cursor: pointer;
}

.ad-card.skel {
  cursor: default;
}

.ad-title {
  font-size: 15.5px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--text);
  word-break: break-word;
}

.ad-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 8px;
}

.ad-st {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  line-height: 1.8;
}

.st-draft {
  color: var(--warning);
  background: var(--warning-bg);
}

.st-pub {
  color: var(--success);
  background: var(--success-bg);
}

.ad-author {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--text-2);
}

.ad-time {
  flex-shrink: 0;
  font-size: 11.5px;
  color: var(--text-3);
}

/* ── 操作按钮 ── */
.ad-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 11px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.ad-btn {
  flex: 1;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  padding: 7px 0;
  border-radius: 8px;
}

.ad-btn:disabled {
  opacity: 0.45;
}

.ad-btn-danger {
  color: var(--danger);
  background: var(--danger-bg);
  border-color: transparent;
}

/* ── 空态 / 错误态 ── */
.ad-state {
  text-align: center;
  padding: 62px 20px;
}

.ad-state-mark {
  font-size: 30px;
  color: var(--text-3);
  margin-bottom: 10px;
}

.ad-state-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 6px;
}

.ad-state-btn {
  margin-top: 18px;
  border: 1px solid var(--border-strong);
  background: var(--card);
  color: var(--text);
  font-size: 13px;
  padding: 8px 24px;
  border-radius: 8px;
}
</style>
