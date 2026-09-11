<script setup lang="ts">
// 管理后台 · 申请审核：按状态筛选入站申请，二次确认后通过 / 拒绝
import { computed, onMounted, ref } from 'vue'
import { showToast, showFailToast, showConfirmDialog } from 'vant'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { fmtDateTime, timeAgo } from '@/utils/format'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

type AppStatus = 'pending' | 'approved' | 'rejected'

interface ApplicationItem {
  id: number
  username: string
  nickname: string
  contact: string
  intro: string
  fields: string
  reason: string
  status: AppStatus
  created_at: string
  reviewed_at: string | null
}

const auth = useAuthStore()

const TABS: { key: AppStatus; label: string }[] = [
  { key: 'pending', label: '待审核' },
  { key: 'approved', label: '已通过' },
  { key: 'rejected', label: '已拒绝' },
]

/** 状态标签配色：待审用 warning、已通过 success、已拒绝 danger */
const TAGS: Record<AppStatus, { text: string; cls: string }> = {
  pending: { text: '待审核', cls: 'tag-warning' },
  approved: { text: '已通过', cls: 'tag-success' },
  rejected: { text: '已拒绝', cls: 'tag-danger' },
}

const status = ref<AppStatus>('pending')
const items = ref<ApplicationItem[]>([])
const loading = ref(true)
const refreshing = ref(false)
const error = ref('')
/** 正在提交的申请 id（按钮期内禁用与置灰） */
const actingId = ref(0)

const statusLabel = computed(() => TAGS[status.value].text)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ items: ApplicationItem[] }>(
      `/api/admin/applications?status=${status.value}`,
    )
    items.value = data.items ?? []
  } catch (e) {
    error.value = (e as Error).message || '申请列表加载失败'
    items.value = []
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function refresh() {
  refreshing.value = true
  await load()
}

function switchTab(key: AppStatus) {
  if (status.value === key || loading.value) return
  status.value = key
  load()
}

onMounted(load)

/** 擅长领域：后端可能存字符串（句读分隔）或 JSON 数组，都归一成数组 */
function fieldList(raw: string | null): string[] {
  if (!raw) return []
  const text = String(raw).trim()
  if (!text) return []
  if (text.startsWith('[')) {
    try {
      const arr = JSON.parse(text)
      if (Array.isArray(arr)) return arr.map((v) => String(v).trim()).filter(Boolean).slice(0, 8)
    } catch {
      /* 不是合法 JSON 就按分隔符拆 */
    }
  }
  return text
    .split(/[,，、;；/|\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8)
}

function dateText(iso: string | null): string {
  if (!iso) return ''
  return fmtDateTime(iso)
}

function toastText(res: { message?: string } | undefined, fallback: string): string {
  return res?.message || fallback
}

/** 空态文案随筛选状态区分 */
const emptyText = computed(() => {
  if (status.value === 'approved') return { title: '暂无已通过的申请', desc: '通过后的申请会留在这里备查' }
  if (status.value === 'rejected') return { title: '暂无已拒绝的申请', desc: '好消息：还没有人被拒之门外' }
  return { title: '暂无待审核申请', desc: '新的入站申请会出现在这里' }
})

async function approve(a: ApplicationItem) {
  try {
    await showConfirmDialog({
      title: '通过申请',
      message: `确认通过「${a.nickname}」的申请？\n通过后会自动为其创建账号 @${a.username}`,
      confirmButtonText: '通过',
      cancelButtonText: '再想想',
    })
  } catch {
    return
  }
  actingId.value = a.id
  try {
    const res = await api.post<{ message?: string }>(`/api/admin/applications/${a.id}/approve`)
    showToast(toastText(res, '已通过申请'))
    await load()
  } catch (e) {
    showFailToast((e as Error).message || '操作失败')
    await load()
  } finally {
    actingId.value = 0
  }
}

async function reject(a: ApplicationItem) {
  try {
    await showConfirmDialog({
      title: '拒绝申请',
      message: `确认拒绝「${a.nickname}」的申请？\n拒绝后该账号不会被创建`,
      confirmButtonText: '拒绝',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  actingId.value = a.id
  try {
    // 后端拒绝接口无需 body，成功只返回 ok
    const res = await api.post<{ message?: string }>(`/api/admin/applications/${a.id}/reject`)
    showToast(toastText(res, '已拒绝该申请'))
    await load()
  } catch (e) {
    showFailToast((e as Error).message || '操作失败')
    await load()
  } finally {
    actingId.value = 0
  }
}
</script>

<template>
  <div class="page admin-page">
    <PageBar title="申请审核" />

    <div v-if="!auth.isAdmin" key="denied" class="state-box">
      <p class="state-mark">◎</p>
      <p class="state-title">这里需要管理员身份</p>
      <p class="muted">当前账号没有后台权限，请联系管理员开通</p>
      <router-link class="state-btn press" to="/profile">回到「我的」</router-link>
    </div>

    <div v-if="auth.isAdmin" class="filter-bar">
      <button
        v-for="t in TABS"
        :key="t.key"
        class="scope-item press"
        :class="{ active: status === t.key }"
        type="button"
        @click="switchTab(t.key)"
      >
        {{ t.label }}
      </button>
      <span class="filter-count num">{{ items.length }} 条</span>
    </div>

    <div v-if="auth.isAdmin" class="pull-wrap">
      <van-pull-refresh v-model="refreshing" @refresh="refresh">
        <div v-if="loading" key="loading" class="card-list">
          <div v-for="i in 3" :key="i" class="app-card">
            <div class="skeleton" style="height: 14px; width: 44%"></div>
            <div class="skeleton" style="height: 11px; width: 30%; margin-top: 12px"></div>
            <div class="skeleton" style="height: 11px; width: 86%; margin-top: 14px"></div>
            <div class="skeleton" style="height: 11px; width: 70%; margin-top: 8px"></div>
          </div>
        </div>

        <div v-if="!loading && error" key="error" class="state-box">
          <p class="state-mark">◎</p>
          <p class="state-title">列表没能加载出来</p>
          <p class="muted">{{ error }}</p>
          <button class="state-btn press" type="button" @click="load">重新加载</button>
        </div>

        <div v-if="!loading && !error && !items.length" key="empty" class="state-box">
          <p class="state-mark">◎</p>
          <p class="state-title">{{ emptyText.title }}</p>
          <p class="muted">{{ emptyText.desc }}</p>
        </div>

        <div v-if="!loading && !error && items.length" key="list" class="card-list">
          <article v-for="a in items" :key="a.id" class="app-card">
            <div class="app-head">
              <span class="app-avatar">{{ (a.nickname || a.username || '?').slice(0, 1) }}</span>
              <div class="app-who">
                <p class="app-name ellipsis-1">{{ a.nickname || '未填写昵称' }}</p>
                <p class="app-username num ellipsis-1">@{{ a.username }}</p>
              </div>
            </div>

            <div class="line">
              <span class="line-label">联系方式</span>
              <span class="line-value">{{ a.contact || '未填写' }}</span>
            </div>

            <div v-if="a.intro" class="line block">
              <span class="line-label">自我介绍</span>
              <span class="line-value multi">{{ a.intro }}</span>
            </div>

            <div v-if="fieldList(a.fields).length" class="line block">
              <span class="line-label">擅长领域</span>
              <span class="line-value tags">
                <span v-for="f in fieldList(a.fields)" :key="f" class="cat-tag">{{ f }}</span>
              </span>
            </div>

            <div v-if="a.reason" class="line block">
              <span class="line-label">申请理由</span>
              <span class="line-value multi">{{ a.reason }}</span>
            </div>

            <div class="app-meta">
              <span class="cat-tag" :class="TAGS[a.status].cls">{{ TAGS[a.status].text }}</span>
              <time
                v-if="a.status === 'pending'"
                class="muted num"
                :title="dateText(a.created_at)"
              >
                申请于 {{ timeAgo(a.created_at) }}
              </time>
              <time v-else class="muted num" :title="dateText(a.created_at)">
                处理于 {{ timeAgo(a.reviewed_at) }}
              </time>
            </div>

            <div v-if="a.status === 'pending'" class="app-actions">
              <button
                class="act-btn reject press"
                type="button"
                :disabled="actingId !== 0"
                @click="reject(a)"
              >
                <van-loading v-if="actingId === a.id" size="13" />
                <span v-else>拒绝</span>
              </button>
              <button
                class="act-btn approve press"
                type="button"
                :disabled="actingId !== 0"
                @click="approve(a)"
              >
                <van-loading v-if="actingId === a.id" size="13" color="var(--on-brand)" />
                <span v-else>通过</span>
              </button>
            </div>
          </article>

          <p class="list-foot muted">
            <Icon name="clipboard" :size="12" />
            共 {{ items.length }} 条{{ statusLabel }}申请
            <span v-if="auth.isAdmin"> · 以管理员身份处理</span>
          </p>
        </div>
      </van-pull-refresh>
    </div>
  </div>
</template>

<style scoped>
.admin-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

/* ── 筛选胶囊 ── */
.filter-bar {
  position: sticky;
  top: 52px;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: var(--card);
  border-bottom: 1px solid var(--border);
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

.filter-count {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--text-3);
}

.pull-wrap {
  padding: 12px 14px 0;
  min-height: 60vh;
}

/* ── 申请卡片 ── */
.card-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.app-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 14px 13px 12px;
}

.app-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 11px;
  border-bottom: 1px solid var(--border);
}

.app-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--bg-soft);
  color: var(--text-2);
  font-size: 15px;
  font-weight: 700;
}

.app-who {
  flex: 1;
  min-width: 0;
}

.app-name {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text);
}

.app-username {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--text-3);
}

/* ── 字段行 ── */
.line {
  display: flex;
  gap: 10px;
  padding-top: 9px;
  font-size: 12.5px;
  line-height: 1.7;
}

.line.block {
  display: block;
}

.line-label {
  flex-shrink: 0;
  color: var(--text-3);
  letter-spacing: 0.04em;
}

.line.block .line-label {
  display: block;
  margin-bottom: 4px;
}

.line-value {
  color: var(--text);
  word-break: break-word;
  min-width: 0;
}

.line-value.multi {
  display: block;
  color: var(--text-2);
  white-space: pre-wrap;
}

.line-value.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.app-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 11px;
  font-size: 11px;
}

/* ── 状态标签配色 ── */
.tag-warning {
  background: var(--warning-bg);
  border-color: var(--warning-bg);
  color: var(--warning);
}

.tag-success {
  background: var(--success-bg);
  border-color: var(--success-bg);
  color: var(--success);
}

.tag-danger {
  background: var(--danger-bg);
  border-color: var(--danger-bg);
  color: var(--danger);
}

/* ── 操作按钮 ── */
.app-actions {
  display: flex;
  gap: 10px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

.act-btn {
  flex: 1;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 600;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--card);
  color: var(--text);
  transition: background-color 0.15s ease, opacity 0.12s ease;
}

.act-btn.approve {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-brand);
}

.act-btn.reject {
  color: var(--danger);
  border-color: var(--danger-bg);
  background: var(--danger-bg);
}

.act-btn:disabled {
  opacity: 0.55;
}

/* ── 列表脚注 ── */
.list-foot {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 11.5px;
  padding: 14px 0 4px;
}

/* ── 错误 / 空态 ── */
.state-box {
  text-align: center;
  padding: 60px 16px 20px;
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
