<script setup lang="ts">
// 管理后台：全部文档（管理员可见）
// 列表展示所有文档（含作者/更新时间），支持关键词过滤、删除、打开阅读/编辑
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import Icon from '@/components/Icon.vue'

interface AdminDoc {
  id: number
  title: string
  summary: string
  cover: string
  author_name: string
  author_username: string
  updated_at: string
}

const router = useRouter()
const items = ref<AdminDoc[]>([])
const loading = ref(true)
const error = ref('')
const notice = ref('')
const q = ref('')
const page = ref(1)
const total = ref(0)
const PAGE_SIZE = 20
let timer: ReturnType<typeof setTimeout> | null = null

async function load(reset = true) {
  if (reset) {
    page.value = 1
    items.value = []
  }
  loading.value = true
  error.value = ''
  try {
    // 全部顶层「文档」（搜索命中文档标题/概括或其内部文件正文）
    const keyword = q.value.trim()
    const data = await api.get<{ items: AdminDoc[]; total: number }>(
      `/api/docs?feed=1&page=${page.value}&pageSize=${PAGE_SIZE}${keyword ? `&q=${encodeURIComponent(keyword)}` : ''}`,
    )
    items.value = reset ? data.items : [...items.value, ...data.items]
    total.value = data.total
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function onSearch() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => load(true), 250)
}

function loadMore() {
  page.value += 1
  load(false)
}

async function removeDoc(d: AdminDoc) {
  if (!confirm(`确定删除文档「${d.title}」吗？文档内全部文件与文件夹会一起删除，此操作不可恢复。`)) return
  error.value = ''
  try {
    await api.delete(`/api/docs/${d.id}`)
    notice.value = `已删除「${d.title}」`
    setTimeout(() => (notice.value = ''), 2500)
    await load(true)
  } catch (e) {
    error.value = (e as Error).message
  }
}

function openDoc(d: AdminDoc) {
  router.push(`/docs/${d.id}`)
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
}

onMounted(load)
</script>

<template>
  <div>
    <div v-if="notice" class="alert alert-success">{{ notice }}</div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <div style="display: flex; gap: 10px; align-items: center; margin-bottom: 14px; flex-wrap: wrap">
      <input
        v-model="q"
        class="input"
        style="max-width: 300px"
        placeholder="搜索文档标题、概括、正文…"
        @input="onSearch"
      />
      <span class="muted" style="font-size: 13px">共 {{ total }} 篇文档 · 删除会连同文档内全部文件与文件夹一起删除</span>
    </div>

    <div v-if="loading && !items.length" class="loading"><span class="spinner"></span></div>
    <div v-else-if="!items.length" class="empty">还没有任何文档</div>

    <div v-else class="card table-wrap" style="padding: 12px">
      <table class="table">
        <thead>
          <tr>
            <th>文档</th>
            <th style="width: 130px">作者</th>
            <th style="width: 170px">更新时间</th>
            <th style="width: 150px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in items" :key="d.id">
            <td>
              <div style="display: flex; align-items: center; gap: 10px; min-width: 0">
                <img
                  v-if="d.cover"
                  :src="d.cover"
                  style="width: 52px; height: 36px; object-fit: cover; border-radius: 6px; flex-shrink: 0; border: 1px solid var(--border)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <div style="min-width: 0">
                  <div class="doc-title" :title="d.title">{{ d.title }}</div>
                  <div v-if="d.summary" class="muted doc-summary">{{ d.summary }}</div>
                </div>
              </div>
            </td>
            <td>
              <router-link :to="`/user/${d.author_username}`" class="author-link">{{ d.author_name }}</router-link>
            </td>
            <td class="muted">{{ fmtDate(d.updated_at) }}</td>
            <td>
              <div style="display: flex; gap: 6px">
                <button class="btn btn-sm" @click="openDoc(d)">查看</button>
                <button class="btn btn-sm btn-danger" @click="removeDoc(d)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="items.length < total" style="text-align: center; padding: 14px 0 6px">
        <button class="btn btn-sm" @click="loadMore">加载更多（{{ items.length }}/{{ total }}）</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.doc-title {
  font-weight: 600;
  font-size: 14px;
  max-width: 380px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.doc-summary {
  font-size: 12px;
  max-width: 380px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 2px;
}

.author-link {
  color: var(--text-2);
  font-size: 13px;
}

.author-link:hover {
  color: var(--brand);
}
</style>
