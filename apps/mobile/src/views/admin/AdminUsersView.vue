<script setup lang="ts">
// 管理后台 · 成员管理：本地筛选、角色/状态调整、重置密码、删除账号
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import type { AdminUser } from '@/types'
import { avatarSrc, fmtDate } from '@/utils/format'
import { showConfirmDialog, showDialog, showFailToast, showSuccessToast, type ActionSheetAction } from 'vant'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const auth = useAuthStore()

const items = ref<AdminUser[]>([])
const loading = ref(true)
const refreshing = ref(false)
const error = ref('')
const keyword = ref('')
const acting = ref(false)

async function load() {
  try {
    const data = await api.get<{ items: AdminUser[] }>('/api/admin/users')
    items.value = data.items ?? []
    error.value = ''
  } catch (e) {
    const status = (e as { status?: number }).status ?? 0
    error.value =
      status === 401 || status === 403 ? '需要管理员权限' : (e as Error).message || '加载失败'
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function refresh() {
  if (refreshing.value) return
  refreshing.value = true
  await load()
}

onMounted(load)

/** 本地筛选：昵称或用户名，输入即过滤，不请求后端 */
const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return items.value
  return items.value.filter(
    (u) =>
      (u.nickname ?? '').toLowerCase().includes(kw) || (u.username ?? '').toLowerCase().includes(kw),
  )
})

const adminCount = computed(() => items.value.filter((u) => u.role === 'admin').length)

const searching = computed(() => keyword.value.trim().length > 0)

function isSelf(u: AdminUser): boolean {
  return !!auth.user && auth.user.id === u.id
}

/** 无头像时的首字占位 */
function initial(name?: string): string {
  return (name || '?').slice(0, 1)
}

// ── 单项操作：底部操作表 ──
type UserAction = 'role' | 'status' | 'reset' | 'delete'
interface SheetAction extends ActionSheetAction {
  value: UserAction
}

const sheetOpen = ref(false)
const active = ref<AdminUser | null>(null)

function openSheet(u: AdminUser) {
  // 自己的账号不给管理操作（后端同样禁止修改自己）
  if (isSelf(u)) return
  active.value = u
  sheetOpen.value = true
}

const sheetTitle = computed(() => active.value?.nickname ?? '')
const sheetDesc = computed(() => (active.value ? `@${active.value.username}` : ''))

const sheetActions = computed<SheetAction[]>(() => {
  const u = active.value
  if (!u) return []
  const banned = u.status === 'banned'
  const statusAction: SheetAction = {
    name: banned ? '解除封禁' : '封禁账号',
    subname: banned ? '恢复该成员的登录权限' : '封禁后立即退出登录且无法再登录',
    value: 'status',
  }
  if (!banned) statusAction.color = 'var(--danger)'
  return [
    {
      name: u.role === 'admin' ? '取消管理员' : '设为管理员',
      subname: u.role === 'admin' ? '收回内容管理权限' : '可管理成员、内容与邀请码',
      value: 'role',
    },
    statusAction,
    {
      name: '重置密码',
      subname: '生成随机新密码，对方会被强制退出登录',
      value: 'reset',
    },
    {
      name: '删除账号',
      subname: '连同其帖子与评论一并删除，不可恢复',
      color: 'var(--danger)',
      value: 'delete',
    },
  ]
})

function onSelect(action: SheetAction) {
  const u = active.value
  if (!u || acting.value) return
  if (action.value === 'role') setRole(u)
  else if (action.value === 'status') setStatus(u)
  else if (action.value === 'reset') resetPassword(u)
  else removeUser(u)
}

/** 设为管理员 / 取消管理员 */
async function setRole(u: AdminUser) {
  const next = u.role === 'admin' ? 'member' : 'admin'
  acting.value = true
  try {
    await api.patch(`/api/admin/users/${u.id}`, { role: next })
    u.role = next
    showSuccessToast(next === 'admin' ? '已设为管理员' : '已取消管理员')
  } catch (e) {
    showFailToast((e as Error).message || '操作失败')
  } finally {
    acting.value = false
  }
}

/** 封禁 / 解封 */
async function setStatus(u: AdminUser) {
  const banned = u.status === 'banned'
  const next = banned ? 'active' : 'banned'
  if (!banned) {
    try {
      await showConfirmDialog({
        title: '封禁账号',
        message: `封禁后「${u.nickname}」将无法登录，已登录的会话也会立即失效。确定封禁吗？`,
        confirmButtonText: '封禁',
        confirmButtonColor: 'var(--danger)',
      })
    } catch {
      return
    }
  }
  acting.value = true
  try {
    await api.patch(`/api/admin/users/${u.id}`, { status: next })
    u.status = next
    showSuccessToast(banned ? '已解除封禁' : '已封禁')
  } catch (e) {
    showFailToast((e as Error).message || '操作失败')
  } finally {
    acting.value = false
  }
}

/** 重置密码：新密码只返回一次，用对话框展示供复制 */
async function resetPassword(u: AdminUser) {
  acting.value = true
  try {
    const data = await api.post<{ ok: boolean; newPassword: string }>(
      `/api/admin/users/${u.id}/reset-password`,
    )
    showDialog({
      title: '新密码（仅显示一次）',
      message: `「${u.nickname}」的新密码：\n\n${data.newPassword}\n\n请立刻复制并发给对方，关闭后无法再次查看。`,
      confirmButtonText: '我知道了',
    })
  } catch (e) {
    showFailToast((e as Error).message || '重置失败')
  } finally {
    acting.value = false
  }
}

/** 删除账号：二次确认后不可恢复 */
async function removeUser(u: AdminUser) {
  try {
    await showConfirmDialog({
      title: '删除账号',
      message: `将永久删除「${u.nickname}」（@${u.username}），该账号发布的内容也会一并消失，且不可恢复。`,
      confirmButtonText: '删除',
      confirmButtonColor: 'var(--danger)',
    })
  } catch {
    return
  }
  acting.value = true
  try {
    await api.delete(`/api/admin/users/${u.id}`)
    items.value = items.value.filter((x) => x.id !== u.id)
    showSuccessToast('已删除')
  } catch (e) {
    showFailToast((e as Error).message || '删除失败')
  } finally {
    acting.value = false
  }
}
</script>

<template>
  <div class="page admin-page">
    <PageBar title="成员管理">
      <template #right>
        <button class="bar-act press" type="button" aria-label="刷新" title="刷新" @click="refresh">
          <span class="bar-act-glyph" :class="{ spin: refreshing }">↻</span>
        </button>
      </template>
    </PageBar>

    <div class="admin-search">
      <van-search v-model="keyword" placeholder="搜索昵称或用户名" shape="round" />
    </div>

    <div class="admin-note">
      <span class="num">{{ searching ? `筛出 ${filtered.length} 位` : `共 ${items.length} 位成员` }}</span>
      <span v-if="adminCount" class="num">管理员 {{ adminCount }}</span>
    </div>

    <van-pull-refresh v-model="refreshing" @refresh="refresh">
      <div v-if="loading && !items.length" key="loading" class="u-wrap">
        <div class="u-list">
          <div v-for="i in 4" :key="i" class="u-card skel">
            <div class="skel-top">
              <div class="skeleton" style="width: 42px; height: 42px; border-radius: 50%"></div>
              <div class="skel-lines">
                <div class="skeleton" style="height: 13px; width: 78%"></div>
                <div class="skeleton" style="height: 11px; width: 46%"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="!loading && error" key="error" class="empty-dir">
        <Icon name="users" :size="30" class="empty-ic" />
        <p class="empty-title">{{ error }}</p>
        <p class="muted">只有管理员能查看成员列表</p>
        <button class="state-btn press" type="button" @click="refresh">重新加载</button>
      </div>

      <div v-if="!loading && !error" key="list" class="u-wrap">
        <ul v-if="filtered.length" class="u-list">
          <li v-for="u in filtered" :key="u.id" class="u-card">
            <div class="u-top">
              <img
                v-if="avatarSrc(u.avatar)"
                :src="avatarSrc(u.avatar)"
                class="u-avatar"
                alt=""
                loading="lazy"
              />
              <span v-if="!avatarSrc(u.avatar)" class="u-avatar u-fallback">{{
                initial(u.nickname)
              }}</span>

              <div class="u-main">
                <div class="u-name-row">
                  <span class="u-name ellipsis-1">{{ u.nickname }}</span>
                  <span v-if="u.role === 'admin'" class="role-admin">管理员</span>
                  <span v-if="u.role !== 'admin'" class="cat-tag">成员</span>
                </div>
                <p class="u-sub muted num ellipsis-1">@{{ u.username }}</p>
                <p v-if="u.signature" class="u-sign ellipsis-1">{{ u.signature }}</p>
              </div>
            </div>

            <div class="u-foot">
              <span class="u-join muted num">加入于 {{ fmtDate(u.created_at) || '—' }}</span>
              <span v-if="u.status === 'banned'" class="u-state banned">已封禁</span>
              <span v-if="u.status !== 'banned'" class="u-state active">正常</span>
              <span v-if="isSelf(u)" class="u-self">这是你自己</span>
              <button v-if="!isSelf(u)" class="u-manage press" type="button" @click="openSheet(u)">
                管理
              </button>
            </div>
          </li>
        </ul>

        <div v-if="!filtered.length" class="empty-dir">
          <Icon name="users" :size="30" class="empty-ic" />
          <p class="empty-title">{{ searching ? '没有找到匹配的成员' : '还没有成员' }}</p>
          <p class="muted">
            {{ searching ? '换个昵称或用户名试试' : '有成员通过审核后就会出现在这里' }}
          </p>
        </div>
      </div>
    </van-pull-refresh>

    <van-action-sheet
      v-model:show="sheetOpen"
      :actions="sheetActions"
      :title="sheetTitle"
      :description="sheetDesc"
      cancel-text="取消"
      close-on-click-action
      class="admin-sheet"
      @select="onSelect"
    />
  </div>
</template>

<style scoped>
.admin-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

/* 顶栏刷新 */
.bar-act {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text);
}

.bar-act-glyph {
  display: inline-block;
  font-size: 18px;
  line-height: 1;
}

.bar-act-glyph.spin {
  animation: bar-spin 0.8s linear infinite;
}

@keyframes bar-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 搜索 */
.admin-search {
  background: var(--card);
  border-bottom: 1px solid var(--border);
}

.admin-search :deep(.van-search) {
  padding: 8px 12px;
  background: var(--card);
}

.admin-search :deep(.van-search__content) {
  background: var(--bg-soft);
  border-radius: 999px;
  padding-left: 12px;
}

.admin-search :deep(.van-field__control) {
  color: var(--text);
  font-size: 14px;
}

.admin-note {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 16px;
  font-size: 11.5px;
  color: var(--text-3);
  background: var(--bg-soft);
  border-bottom: 1px solid var(--border);
}

.u-wrap {
  padding: 12px 12px 8px;
}

.u-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.u-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 13px 14px 11px;
  box-shadow: var(--shadow);
}

.u-top {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.u-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.u-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-size: 16px;
  font-weight: 700;
}

.u-main {
  flex: 1;
  min-width: 0;
}

.u-name-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.u-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--text);
  min-width: 0;
}

.u-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-3);
}

.u-sign {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--text-2);
}

.u-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid var(--border);
}

.u-join {
  font-size: 11.5px;
  margin-right: auto;
}

.u-state {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  border-radius: 4px;
  padding: 1px 7px;
  flex-shrink: 0;
}

.u-state.active {
  color: var(--success);
  background: var(--success-bg);
}

.u-state.banned {
  color: var(--danger);
  background: var(--danger-bg);
}

.u-self {
  font-size: 11px;
  color: var(--text-3);
  border: 1px dashed var(--border-strong);
  border-radius: 999px;
  padding: 1px 9px;
  flex-shrink: 0;
}

.u-manage {
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--text);
  font-size: 12.5px;
  padding: 4px 15px;
  border-radius: 999px;
  flex-shrink: 0;
}

/* 骨架 */
.skel {
  box-shadow: none;
}

.skel-top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.skel-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 空态 / 失败 */
.empty-dir {
  text-align: center;
  padding: 64px 22px;
}

.empty-ic {
  color: var(--text-3);
  margin-bottom: 12px;
}

.empty-title {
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

/* 操作表 */
.admin-sheet :deep(.van-action-sheet__item) {
  font-size: 15px;
}
</style>
