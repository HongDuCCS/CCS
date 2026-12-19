<script setup lang="ts">
// 文档卡片流（下拉刷新 + 触底加载）：文档中心与「分类 → 文档」栏共用
import { onMounted, ref, watch } from 'vue'
import { api } from '@/api'
import type { DocListItem } from '@/types'
import DocCard from '@/components/DocCard.vue'

const props = withDefaults(
  defineProps<{
    /** 只看某个用户创建的文档（传用户名）；为空则看全部 */
    author?: string
    emptyText?: string
    emptyHint?: string
  }>(),
  { author: '', emptyText: '还没有文档', emptyHint: '第一篇文档正在路上' },
)

const PAGE_SIZE = 10
const items = ref<DocListItem[]>([])
const total = ref(0)
const page = ref(1)
const finished = ref(false)
const loading = ref(false)
const refreshing = ref(false)
const error = ref('')
const loadError = ref(false)

let requestSeq = 0
// Vant 触发 load 前会把 v-model:loading 置 true，需用独立序号判断请求是否在途
let loadingSeq = 0

async function fetchPage(p: number, reset: boolean, seq: number) {
  const author = props.author
  // 指定作者：后端 author 分支一次返回该用户全部文档（不分页）
  if (author) {
    const data = await api.get<{ items: DocListItem[] }>(
      `/api/docs?author=${encodeURIComponent(author)}`,
    )
    if (seq !== requestSeq) return
    items.value = reset ? data.items : [...items.value, ...data.items]
    total.value = data.items.length
    finished.value = true
    page.value = 2
    return
  }
  const params = new URLSearchParams({ feed: '1', page: String(p), pageSize: String(PAGE_SIZE) })
  const data = await api.get<{ items: DocListItem[]; total: number }>(`/api/docs?${params.toString()}`)
  if (seq !== requestSeq) return
  if (reset) {
    items.value = []
    total.value = data.total ?? 0
  }
  items.value.push(...data.items)
  finished.value = data.items.length === 0 || items.value.length >= (data.total ?? 0)
  page.value = p + 1
}

async function load(reset = true) {
  const seq = ++requestSeq
  refreshing.value = false
  loadingSeq = seq
  loading.value = true
  error.value = ''
  loadError.value = false
  if (reset) page.value = 1
  try {
    await fetchPage(1, reset, seq)
  } catch (e) {
    if (seq === requestSeq) error.value = (e as Error).message || '加载失败'
  } finally {
    if (loadingSeq === seq) {
      loadingSeq = 0
      loading.value = false
    }
  }
}

async function loadMore() {
  if (finished.value || refreshing.value || loadingSeq !== 0) {
    if (finished.value || refreshing.value) loading.value = false
    return
  }
  const seq = ++requestSeq
  loadingSeq = seq
  loading.value = true
  loadError.value = false
  try {
    await fetchPage(page.value, false, seq)
  } catch {
    if (seq === requestSeq) loadError.value = true
  } finally {
    if (loadingSeq === seq) {
      loadingSeq = 0
      loading.value = false
    }
  }
}

async function refresh() {
  refreshing.value = true
  finished.value = false
  error.value = ''
  loadError.value = false
  const seq = ++requestSeq
  loadingSeq = seq
  loading.value = true
  page.value = 1
  try {
    await fetchPage(1, true, seq)
  } catch (e) {
    if (seq === requestSeq) error.value = (e as Error).message || '刷新失败'
  } finally {
    if (loadingSeq === seq) {
      loadingSeq = 0
      loading.value = false
    }
    if (seq === requestSeq) refreshing.value = false
  }
}

defineExpose({ refresh, load })

watch(
  () => props.author,
  () => {
    finished.value = false
    items.value = []
    total.value = 0
    error.value = ''
    loadError.value = false
    page.value = 1
    load(true)
  },
)

onMounted(() => load(true))
</script>

<template>
  <div class="doc-feed">
    <van-pull-refresh v-model="refreshing" @refresh="refresh">
      <div v-if="loading && !items.length" key="loading">
        <div v-for="i in 4" :key="i" class="skel-card">
          <div class="skeleton" style="height: 15px; width: 62%; margin-bottom: 10px"></div>
          <div class="skeleton" style="height: 12px; width: 88%"></div>
        </div>
      </div>

      <div v-if="!loading && error" key="error" class="feed-state">
        <p class="muted">{{ error }}</p>
        <button class="state-btn press" type="button" @click="refresh">重新加载</button>
      </div>

      <div v-if="!loading && !error && !items.length" key="empty" class="feed-state">
        <p class="state-title">{{ emptyText }}</p>
        <p class="muted">{{ emptyHint }}</p>
      </div>

      <div v-if="!error && (!loading || items.length)" key="list">
        <div class="doc-list">
          <DocCard v-for="d in items" :key="d.id" :doc="d" />
        </div>
        <van-list
          v-model:loading="loading"
          v-model:error="loadError"
          :finished="finished"
          finished-text="— 没有更多了 —"
          error-text="加载失败，点击重试"
          @load="loadMore"
        />
      </div>
    </van-pull-refresh>
  </div>
</template>

<style scoped>
.doc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skel-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 15px 14px;
  margin-bottom: 10px;
}

.feed-state {
  text-align: center;
  padding: 46px 20px;
}

.state-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 6px;
}

.state-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 18px;
  border: 1px solid var(--border-strong);
  background: var(--card);
  color: var(--text);
  font-size: 13px;
  padding: 8px 24px;
  border-radius: 8px;
}
</style>
