<script setup lang="ts">
// 文档中心：顶层「文档」卡片流（全部 / 我的）
// 每篇文档都是独立的，点进去是它的内部文件与文件夹
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import type { DocListItem } from '@/types'
import DocCard from '@/components/DocCard.vue'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const route = useRoute()
const auth = useAuthStore()

const PAGE_SIZE = 10
const scope = ref<'all' | 'mine'>('all')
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

const isMine = computed(() => scope.value === 'mine')

async function fetchPage(p: number, reset: boolean, seq: number) {
  // 我的文档：后端 author 分支一次返回该用户全部文档（不分页）
  if (isMine.value && auth.user) {
    const data = await api.get<{ items: DocListItem[] }>(
      `/api/docs?author=${encodeURIComponent(auth.user.username)}`,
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
  if (!auth.isLoggedIn && isMine.value) {
    scope.value = 'all'
  }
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

function switchScope(s: 'all' | 'mine') {
  if (scope.value === s) return
  scope.value = s
  finished.value = false
  items.value = []
  total.value = 0
  error.value = ''
  loadError.value = false
  page.value = 1
  load(true)
}

watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (!loggedIn && scope.value === 'mine') switchScope('all')
  },
)

// 同路由 query 变化（如 /docs?mine=1 → /docs）：即使未重建组件也重新加载
watch(
  () => route.query.mine,
  (mine) => {
    if (mine === '1' && auth.isLoggedIn) switchScope('mine')
    else switchScope('all')
  },
)

onMounted(() => {
  if (route.query.mine === '1' && auth.isLoggedIn) scope.value = 'mine'
  load(true)
})
</script>

<template>
  <div class="page docs-page">
    <PageBar title="文档" show-search show-theme />

    <!-- 全部 / 我的 -->
    <div class="scope-bar">
      <button class="scope-item press" :class="{ active: scope === 'all' }" type="button" @click="switchScope('all')">
        全部文档
      </button>
      <button
        v-if="auth.isLoggedIn"
        class="scope-item press"
        :class="{ active: scope === 'mine' }"
        type="button"
        @click="switchScope('mine')"
      >
        我的文档
      </button>
      <span class="scope-count muted num">{{ total }} 篇</span>
    </div>

    <div class="docs-wrap">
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

          <div v-if="!items.length" class="feed-state">
            <p class="state-title">{{ isMine ? '你还没有创建文档' : '还没有文档' }}</p>
            <p class="muted">{{ isMine ? '在桌面网页版「文档中心」新建一篇试试' : '第一篇文档正在路上' }}</p>
            <router-link v-if="isMine" class="state-btn press link" to="/docs">看看大家的文档</router-link>
          </div>
        </div>
      </van-pull-refresh>

      <p class="docs-note muted">
        <Icon name="fileText" :size="12" />
        每篇文档独立成册：里面有它自己的文件与文件夹
      </p>
    </div>
  </div>
</template>

<style scoped>
.docs-page {
  height: 100%;
  overflow: hidden;
  background: var(--bg);
  display: flex;
  flex-direction: column;
}

.scope-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
  flex-shrink: 0;
}

.scope-item {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
  padding: 6px 14px;
  border-radius: 999px;
}

.scope-item.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-brand);
}

.scope-count {
  margin-left: auto;
  font-size: 11.5px;
}

.docs-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 12px 12px calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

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

.state-btn.link:hover {
  text-decoration: none;
}

.docs-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 11.5px;
  padding: 22px 0 6px;
}
</style>
