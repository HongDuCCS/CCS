<script setup lang="ts">
// 我的文章：自己写的全部文章（含投稿中/草稿），可编辑、删除、查看
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { CATEGORY_LABELS } from '@/types'
import { timeAgo } from '@/utils/format'
import { showConfirmDialog, showFailToast, showToast } from 'vant'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

interface MyArticle {
  id: number
  title: string
  category: string
  status: 'draft' | 'published'
  created_at: string
  updated_at: string
  author_name: string
  author_avatar: string | null
}

const router = useRouter()
const auth = useAuthStore()

const items = ref<MyArticle[]>([])
const loading = ref(true)
const refreshing = ref(false)
const error = ref('')
const filter = ref<'all' | 'draft' | 'published'>('all')
const busyId = ref<number | null>(null)

const filtered = computed(() =>
  filter.value === 'all' ? items.value : items.value.filter((a) => a.status === filter.value),
)

const draftCount = computed(() => items.value.filter((a) => a.status === 'draft').length)

function categoryLabel(key: string) {
  return CATEGORY_LABELS[key] ?? key
}

async function load() {
  error.value = ''
  try {
    const data = await api.get<{ items: MyArticle[] }>('/api/admin/articles')
    items.value = data.items ?? []
  } catch (e) {
    error.value = (e as Error).message || '加载失败'
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function refresh() {
  refreshing.value = true
  await load()
}

function openItem(a: MyArticle) {
  if (a.status === 'published') router.push(`/article/${a.id}`)
  else router.push(`/write/${a.id}`)
}

async function removeArticle(a: MyArticle) {
  try {
    await showConfirmDialog({
      title: '删除文章',
      message: `确定删除「${a.title}」吗？此操作不可恢复。`,
      confirmButtonText: '删除',
      confirmButtonColor: 'var(--danger)',
    })
  } catch {
    return
  }
  busyId.value = a.id
  try {
    await api.delete(`/api/articles/${a.id}`)
    showToast('已删除')
    await load()
  } catch (e) {
    showFailToast((e as Error).message || '删除失败')
  } finally {
    busyId.value = null
  }
}

onMounted(load)
</script>

<template>
  <div class="page my-articles-page">
    <PageBar title="我的文章">
      <template #right>
        <button class="bar-new press" type="button" @click="router.push('/write')">
          <Icon name="plus" :size="16" />
        </button>
      </template>
    </PageBar>

    <div v-if="loading" key="loading" class="list-wrap">
      <div v-for="i in 4" :key="i" class="skel-card">
        <div class="skeleton" style="height: 15px; width: 68%; margin-bottom: 10px"></div>
        <div class="skeleton" style="height: 11px; width: 40%"></div>
      </div>
    </div>

    <div v-if="!loading && error" key="error" class="state-wrap">
      <p class="state-title">{{ error }}</p>
      <button class="state-btn press" type="button" @click="refresh">重新加载</button>
    </div>

    <div v-if="!loading && !error" key="content">
      <div class="scope-bar">
        <button class="scope-item press" :class="{ active: filter === 'all' }" type="button" @click="filter = 'all'">
          全部 {{ items.length }}
        </button>
        <button class="scope-item press" :class="{ active: filter === 'draft' }" type="button" @click="filter = 'draft'">
          草稿 {{ draftCount }}
        </button>
        <button
          class="scope-item press"
          :class="{ active: filter === 'published' }"
          type="button"
          @click="filter = 'published'"
        >
          已发布 {{ items.length - draftCount }}
        </button>
      </div>

      <van-pull-refresh v-model="refreshing" @refresh="refresh">
        <div v-if="!filtered.length" key="empty" class="state-wrap">
          <p class="state-title">
            {{ filter === 'draft' ? '没有草稿' : filter === 'published' ? '还没有已发布的文章' : '还没有写过文章' }}
          </p>
          <p class="muted">
            {{ auth.isAdmin ? '点右上角 + 写一篇' : '点右上角 + 投稿，管理员审核通过后就会展示出来' }}
          </p>
          <button class="state-btn press" type="button" @click="router.push('/write')">写一篇</button>
        </div>

        <ul v-else key="list" class="art-list">
          <li v-for="a in filtered" :key="a.id" class="art-item" @click="openItem(a)">
            <div class="art-main">
              <div class="art-head">
                <span class="cat-tag">{{ categoryLabel(a.category) }}</span>
                <span class="status-tag" :class="a.status === 'published' ? 'ok' : 'draft'">
                  {{ a.status === 'published' ? '已发布' : '待审核' }}
                </span>
                <span class="muted num art-time">{{ timeAgo(a.updated_at) }}</span>
              </div>
              <h3 class="art-title ellipsis-2">{{ a.title }}</h3>
            </div>
            <div class="art-actions" @click.stop>
              <button class="act press" type="button" @click="router.push(`/write/${a.id}`)">
                <Icon name="edit" :size="13" /> 编辑
              </button>
              <button class="act danger press" type="button" :disabled="busyId === a.id" @click="removeArticle(a)">
                <Icon name="trash" :size="13" /> 删除
              </button>
            </div>
          </li>
        </ul>
      </van-pull-refresh>
    </div>
  </div>
</template>

<style scoped>
.my-articles-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.bar-new {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--brand);
}

.list-wrap {
  padding: 14px 14px 0;
}

.skel-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 15px 14px;
  margin-bottom: 10px;
}

.scope-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}

.scope-item {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  padding: 6px 13px;
  border-radius: 999px;
}

.scope-item.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-brand);
}

.art-list {
  list-style: none;
  padding: 12px 14px 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.art-item {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 13px 14px;
}

.art-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 7px;
}

.status-tag {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 4px;
}

.status-tag.ok {
  background: var(--success-bg);
  color: var(--success);
}

.status-tag.draft {
  background: var(--warning-bg);
  color: var(--warning);
}

.art-time {
  margin-left: auto;
  font-size: 11.5px;
}

.art-title {
  font-size: 15.5px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--text);
}

.art-actions {
  display: flex;
  gap: 8px;
  margin-top: 11px;
  padding-top: 11px;
  border-top: 1px solid var(--border);
}

.act {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-2);
  font-size: 12.5px;
  padding: 5px 12px;
  border-radius: 8px;
}

.act.danger {
  margin-left: auto;
  color: var(--danger);
  border-color: var(--danger-bg);
}

.act:disabled {
  opacity: 0.5;
}

.state-wrap {
  text-align: center;
  padding: 60px 20px;
}

.state-title {
  font-size: 15.5px;
  font-weight: 700;
  margin-bottom: 6px;
}

.state-btn {
  margin-top: 16px;
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--text);
  font-size: 13px;
  padding: 8px 22px;
  border-radius: 8px;
}
</style>
