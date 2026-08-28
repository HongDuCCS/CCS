<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '@/api'
import type { AdminStats } from '@/types'

const stats = ref<AdminStats | null>(null)
const error = ref('')

onMounted(async () => {
  try {
    const data = await api.get<{ stats: AdminStats }>('/api/admin/stats')
    stats.value = data.stats
  } catch (e) {
    error.value = (e as Error).message
  }
})

const cards = [
  { key: 'pending_applications', label: '待审核申请', to: '/admin/applications', tone: 'blue' },
  { key: 'pending_articles', label: '待发布文章', to: '/admin/articles', tone: 'yellow' },
  { key: 'published_articles', label: '已发布文章', to: '/admin/articles', tone: 'green' },
  { key: 'users', label: '社区成员', to: '/admin/users', tone: 'gray' },
  { key: 'admins', label: '管理员', to: '/admin/users', tone: 'gray' },
  { key: 'articles', label: '文章总数', to: '/admin/articles', tone: 'gray' },
] as const
</script>

<template>
  <div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <div v-if="stats" class="stats-grid">
      <router-link v-for="card in cards" :key="card.key" :to="card.to" class="stat card">
        <div class="stat-num">{{ stats[card.key] }}</div>
        <div class="stat-label">{{ card.label }}</div>
      </router-link>
    </div>
    <div v-else class="loading"><span class="spinner"></span></div>
  </div>
</template>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 14px;
}

.stat {
  display: block;
  padding: 20px 18px;
  text-align: center;
  transition: transform 0.15s, box-shadow 0.15s;
}

.stat:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow), 0 8px 24px rgba(37, 99, 235, 0.08);
  text-decoration: none;
}

.stat-num {
  font-size: 28px;
  font-weight: 800;
  color: var(--brand);
  line-height: 1.3;
}

.stat-label {
  color: var(--text-2);
  font-size: 13px;
  margin-top: 4px;
}
</style>
