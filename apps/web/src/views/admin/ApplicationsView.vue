<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '@/api'
import type { Application } from '@/types'

const status = ref('pending')
const items = ref<Application[]>([])
const loading = ref(true)
const error = ref('')
const busy = ref<number | null>(null)
const notice = ref('')

const tabs = [
  { key: 'pending', label: '待审核' },
  { key: 'approved', label: '已通过' },
  { key: 'rejected', label: '已拒绝' },
]

const statusBadge: Record<string, { text: string; cls: string }> = {
  pending: { text: '待审核', cls: 'badge-yellow' },
  approved: { text: '已通过', cls: 'badge-green' },
  rejected: { text: '已拒绝', cls: 'badge-red' },
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ items: Application[] }>(
      `/api/admin/applications${status.value ? `?status=${status.value}` : ''}`,
    )
    items.value = data.items
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

async function act(id: number, action: 'approve' | 'reject') {
  busy.value = id
  notice.value = ''
  try {
    const res = await api.post<{ message?: string }>(
      `/api/admin/applications/${id}/${action}`,
    )
    notice.value = res.message ?? (action === 'approve' ? '已通过' : '已拒绝')
    await load()
  } catch (e) {
    notice.value = (e as Error).message
  } finally {
    busy.value = null
  }
}

function fmtDate(iso: string | null) {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
}

onMounted(load)
</script>

<template>
  <div>
    <div v-if="notice" class="alert alert-success">{{ notice }}</div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <div class="tabs" style="margin-bottom: 14px">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: status === t.key }"
        @click="status = t.key; load()"
      >
        {{ t.label }}
      </button>
    </div>

    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else-if="!items.length" class="empty">暂无{{ tabs.find((t) => t.key === status)?.label }}申请</div>

    <div v-else class="apply-list">
      <div v-for="a in items" :key="a.id" class="card apply-item">
        <div class="apply-head">
          <div>
            <strong class="name">{{ a.nickname }}</strong>
            <span class="mono muted" style="margin-left: 8px">@{{ a.username }}</span>
            <span class="badge" :class="statusBadge[a.status].cls" style="margin-left: 10px">
              {{ statusBadge[a.status].text }}
            </span>
          </div>
          <span class="muted">申请于 {{ fmtDate(a.created_at) }}</span>
        </div>

        <div class="apply-body">
          <p v-if="a.intro" class="line"><b>自我介绍：</b>{{ a.intro }}</p>
          <p v-if="a.fields" class="line"><b>技术方向：</b>{{ a.fields }}</p>
          <p v-if="a.contact" class="line"><b>联系方式：</b>{{ a.contact }}</p>
          <p class="line reason"><b>申请理由：</b>{{ a.reason }}</p>
        </div>

        <div v-if="a.status === 'pending'" class="apply-actions">
          <button
            class="btn btn-sm btn-primary"
            :disabled="busy === a.id"
            @click="act(a.id, 'approve')"
          >
            {{ busy === a.id ? '处理中…' : '通过并加入' }}
          </button>
          <button
            class="btn btn-sm btn-danger"
            :disabled="busy === a.id"
            @click="act(a.id, 'reject')"
          >
            拒绝
          </button>
        </div>
        <p v-else class="muted" style="font-size: 12.5px">处理于 {{ fmtDate(a.reviewed_at) }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tabs {
  display: flex;
  gap: 8px;
}

.tab {
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-2);
  padding: 6px 18px;
  border-radius: 999px;
  font-size: 13.5px;
  cursor: pointer;
}

.tab.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--btn-text);
  font-weight: 600;
}

.apply-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.apply-item {
  padding: 18px 20px;
}

.apply-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.name {
  font-size: 16px;
}

.apply-body {
  font-size: 13.5px;
  color: var(--text-2);
  background: var(--bg-soft);
  border-radius: 8px;
  padding: 12px 14px;
}

.line {
  margin: 4px 0;
}

.reason {
  color: var(--text);
}

.apply-actions {
  margin-top: 14px;
  display: flex;
  gap: 10px;
}
</style>
