<script setup lang="ts">
// 管理后台 · 概览：站点统计 + 功能入口
// 仅管理员可达（路由守卫在校验，这里再兜一层）
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { fmtDate } from '@/utils/format'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

interface AdminStats {
  users: number
  admins: number
  pending_applications: number
  articles: number
  pending_articles: number
  published_articles: number
}

/** 功能入口用的图标名（对应 Icon.vue 里的字段） */
type IconName = 'fileText' | 'clipboard' | 'users' | 'lock'

interface Entry {
  to: string
  label: string
  desc: string
  icon: IconName
  badge?: number
}

const auth = useAuthStore()

const stats = ref<AdminStats | null>(null)
const loading = ref(true)
const error = ref('')
const loadedAt = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ stats: AdminStats }>('/api/admin/stats')
    stats.value = data.stats
    loadedAt.value = new Date().toISOString()
  } catch (e) {
    error.value = (e as Error).message || '统计信息加载失败'
    stats.value = null
  } finally {
    loading.value = false
  }
}

onMounted(load)

/** 数字兜底显示：未加载出来时给 0，避免模板里出现 undefined */
function pick(key: keyof AdminStats): number {
  return stats.value?.[key] ?? 0
}

const pendingApplications = computed(() => pick('pending_applications'))

const cards = computed(() => [
  { key: 'users', label: '成员数', value: pick('users'), hint: '包含管理员' },
  { key: 'admins', label: '管理员', value: pick('admins'), hint: '拥有后台权限' },
  {
    key: 'pending_applications',
    label: '待审申请',
    value: pick('pending_applications'),
    hint: '等待你处理',
  },
  { key: 'articles', label: '文章总数', value: pick('articles'), hint: '含草稿' },
  { key: 'pending_articles', label: '待审文章', value: pick('pending_articles'), hint: '草稿状态' },
  {
    key: 'published_articles',
    label: '已发布文章',
    value: pick('published_articles'),
    hint: '对外可见',
  },
])

const entries = computed<Entry[]>(() => [
  {
    to: '/admin/articles',
    label: '文章管理',
    desc: '审核、编辑与删除帖子',
    icon: 'fileText',
    badge: pick('pending_articles'),
  },
  {
    to: '/admin/applications',
    label: '申请审核',
    desc: '处理入站申请，通过后自动建号',
    icon: 'clipboard',
    badge: pendingApplications.value,
  },
  {
    to: '/admin/users',
    label: '成员管理',
    desc: '修改昵称、角色与账号状态',
    icon: 'users',
  },
  {
    to: '/admin/invites',
    label: '邀请码',
    desc: '生成与查看注册邀请码',
    icon: 'lock',
  },
])

/** 角标数字上限 99+ */
function badgeText(n: number): string {
  return n > 99 ? '99+' : String(n)
}

function fmtNum(n: number): string {
  return n.toLocaleString('zh-CN')
}
</script>

<template>
  <div class="page admin-page">
    <PageBar title="管理后台" />

    <div v-if="!auth.isAdmin" key="denied" class="admin-body">
      <div class="state-box">
        <p class="state-mark">◎</p>
        <p class="state-title">这里需要管理员身份</p>
        <p class="muted">当前账号没有后台权限，请联系管理员开通</p>
        <router-link class="state-btn press" to="/profile">回到「我的」</router-link>
      </div>
    </div>

    <div v-if="auth.isAdmin && loading" key="loading" class="admin-body">
      <div class="stat-grid">
        <div v-for="i in 6" :key="i" class="stat-card">
          <div class="skeleton" style="height: 11px; width: 52%"></div>
          <div class="skeleton" style="height: 22px; width: 68%; margin-top: 12px"></div>
          <div class="skeleton" style="height: 10px; width: 42%; margin-top: 16px"></div>
        </div>
      </div>
      <div v-for="i in 4" :key="`e${i}`" class="skel-row">
        <div class="skeleton" style="height: 46px; width: 100%; border-radius: var(--radius)"></div>
      </div>
    </div>

    <div v-if="auth.isAdmin && !loading && error" key="error" class="admin-body">
      <div class="state-box">
        <p class="state-mark">◎</p>
        <p class="state-title">统计信息没能加载出来</p>
        <p class="muted">{{ error }}</p>
        <button class="state-btn press" type="button" @click="load">重新加载</button>
      </div>
    </div>

    <div v-if="auth.isAdmin && !loading && !error" key="content" class="admin-body">
        <div class="admin-hello">
          <p class="hello-title">你好，{{ auth.user?.nickname ?? '管理员' }}</p>
          <p class="hello-note muted">
            这里是 {{ fmtDate(loadedAt) || '今天' }} 的站点概况，下面的数据来自实时统计
          </p>
        </div>

        <div class="sec-head">
          <h2 class="sec-title">站点概览</h2>
          <span v-if="loadedAt" class="sec-note num">刚刚更新</span>
        </div>

        <div class="stat-grid">
          <div v-for="c in cards" :key="c.key" class="stat-card">
            <p class="stat-label muted">{{ c.label }}</p>
            <p class="stat-value num">{{ fmtNum(c.value) }}</p>
            <p class="stat-hint">{{ c.hint }}</p>
          </div>
        </div>

        <div class="sec-head">
          <h2 class="sec-title">管理功能</h2>
        </div>

        <nav class="entry-list">
          <router-link v-for="e in entries" :key="e.to" :to="e.to" class="entry-row press">
            <span class="entry-ic">
              <Icon :name="e.icon" :size="17" />
            </span>
            <span class="entry-main">
              <span class="entry-label">{{ e.label }}</span>
              <span class="entry-desc muted">{{ e.desc }}</span>
            </span>
            <span v-if="e.badge" class="entry-badge num">{{ badgeText(e.badge) }}</span>
            <Icon name="chevronRight" :size="14" class="entry-arrow" />
          </router-link>
        </nav>

        <p class="admin-foot muted">
          以上均为管理员专属功能，操作会直接影响到社区成员与内容，处理前请再确认一次
        </p>
    </div>
  </div>
</template>

<style scoped>
.admin-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.admin-body {
  padding: 14px 16px 0;
}

/* ── 抬头 ── */
.admin-hello {
  padding: 2px 2px 16px;
}

.hello-title {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 0.01em;
  color: var(--text);
}

.hello-note {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
}

/* ── 分区标题 ── */
.sec-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 2px 10px;
}

.sec-title {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--text-2);
}

.sec-note {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-3);
}

/* ── 统计卡片（两列网格） ── */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.stat-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 13px 13px 11px;
  min-height: 84px;
  display: flex;
  flex-direction: column;
}

.stat-label {
  font-size: 11.5px;
  letter-spacing: 0.04em;
}

.stat-value {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.15;
  color: var(--text);
  letter-spacing: 0.01em;
}

.stat-hint {
  margin-top: auto;
  padding-top: 8px;
  font-size: 10.5px;
  color: var(--text-3);
}

/* ── 功能入口 ── */
.entry-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.entry-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  color: var(--text);
}

.entry-ic {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 9px;
  background: var(--bg-soft);
  color: var(--text-2);
}

.entry-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.entry-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.entry-desc {
  font-size: 11.5px;
  line-height: 1.5;
}

.entry-badge {
  flex-shrink: 0;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--danger);
  color: var(--on-brand);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.entry-arrow {
  flex-shrink: 0;
  color: var(--text-3);
}

/* ── 骨架 ── */
.skel-row {
  padding-top: 9px;
}

/* ── 底部说明 ── */
.admin-foot {
  margin-top: 18px;
  padding: 14px 2px 4px;
  font-size: 11.5px;
  line-height: 1.75;
  border-top: 1px solid var(--border);
}

/* ── 错误态 ── */
.state-box {
  text-align: center;
  padding: 56px 16px 20px;
}

.state-mark {
  font-size: 30px;
  color: var(--text-3);
  margin-bottom: 12px;
}

.state-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 7px;
}

.state-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 18px;
  padding: 8px 24px;
  border: 1px solid var(--border-strong);
  background: var(--card);
  color: var(--text);
  font-size: 13px;
  border-radius: 8px;
}
</style>
