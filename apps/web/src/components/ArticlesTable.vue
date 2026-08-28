<script setup lang="ts">
import { onMounted, ref } from 'vue'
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

async function remove(a: ArticleListItem) {
  if (!confirm(`确定删除文章「${a.title}」吗？`)) return
  notice.value = ''
  try {
    await api.delete(`/api/articles/${a.id}`)
    await load()
  } catch (e) {
    notice.value = (e as Error).message
  }
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
}

onMounted(load)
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
          <tr v-for="a in items" :key="a.id">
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
                <button class="btn btn-sm btn-danger" @click="remove(a)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
