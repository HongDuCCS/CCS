<script setup lang="ts">
// 管理后台 · 邀请码：生成 / 复制 / 删除（字段以后端 invite_codes 表为准）
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { api } from '@/api'
import { fmtDateTime } from '@/utils/format'
import { showConfirmDialog, showFailToast, showSuccessToast, showToast } from 'vant'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

/** GET /api/admin/invite-codes 返回项 */
interface InviteCode {
  code: string
  max_uses: number
  used_count: number
  preset_username: string | null
  preset_nickname: string | null
  created_by: number
  created_at: string
}

const items = ref<InviteCode[]>([])
const loading = ref(true)
const refreshing = ref(false)
const error = ref('')

async function load() {
  try {
    const data = await api.get<{ items: InviteCode[] }>('/api/admin/invite-codes')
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

const totalUsed = computed(() => items.value.reduce((sum, c) => sum + (c.used_count ?? 0), 0))

// ── 状态（后端无过期时间，也无使用者字段：用 已用次数 / 上限 表达） ──
type InviteState = 'unused' | 'used' | 'exhausted'

function stateOf(c: InviteCode): InviteState {
  const used = c.used_count ?? 0
  const max = c.max_uses ?? 1
  if (used <= 0) return 'unused'
  return used >= max ? 'exhausted' : 'used'
}

function stateLabel(c: InviteCode): string {
  const state = stateOf(c)
  if (state === 'unused') return '未使用'
  const used = c.used_count ?? 0
  const max = c.max_uses ?? 1
  return state === 'exhausted' ? `已用完 ${used}/${max}` : `已使用 ${used}/${max}`
}

/** 预置账号文案：昵称（@用户名） */
function presetLabel(c: InviteCode): string {
  const name = c.preset_nickname || c.preset_username || ''
  if (!name) return ''
  return c.preset_nickname && c.preset_username ? `${name}（@${c.preset_username}）` : name
}

// ── 复制 ──
async function copyCode(code: string) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(code)
    showToast('已复制邀请码')
  } catch {
    // 部分 WebView 没有剪贴板权限：直接显示邀请码，让管理员手动抄下来
    showToast(code)
  }
}

// ── 删除 ──
async function removeCode(c: InviteCode) {
  try {
    await showConfirmDialog({
      title: '删除邀请码',
      message: `删除后「${c.code}」将立即失效，无法再用于注册，且不可恢复。`,
      confirmButtonText: '删除',
      confirmButtonColor: 'var(--danger)',
    })
  } catch {
    return
  }
  try {
    await api.delete(`/api/admin/invite-codes/${encodeURIComponent(c.code)}`)
    showSuccessToast('已删除')
    await load()
  } catch (e) {
    showFailToast((e as Error).message || '删除失败')
  }
}

// ── 生成 ──
const genOpen = ref(false)
const genSaving = ref(false)
const form = reactive({
  maxUses: 1,
  code: '',
  preset: false,
  presetUsername: '',
  presetNickname: '',
  presetPassword: '',
})

// 预置账号仅支持一次性邀请码（后端限制 maxUses === 1）
watch(
  () => form.preset,
  (on) => {
    if (on) form.maxUses = 1
  },
)

function openGen() {
  form.maxUses = 1
  form.code = ''
  form.preset = false
  form.presetUsername = ''
  form.presetNickname = ''
  form.presetPassword = ''
  genOpen.value = true
}

function upper(value: string) {
  return value.toUpperCase()
}

async function submitGen() {
  const code = form.code.trim().toUpperCase()
  if (code && !/^[A-Z0-9]{4,20}$/.test(code)) {
    showFailToast('自定义邀请码需为 4-20 位大写字母或数字')
    return
  }

  const body: Record<string, unknown> = { maxUses: form.preset ? 1 : form.maxUses }

  if (code) body.code = code

  if (form.preset) {
    const presetUsername = form.presetUsername.trim().toLowerCase()
    const presetNickname = form.presetNickname.trim()
    const presetPassword = form.presetPassword
    if (!/^[a-z0-9_]{3,20}$/.test(presetUsername)) {
      showFailToast('预置用户名需为 3-20 位字母、数字或下划线')
      return
    }
    if (!presetNickname || presetNickname.length > 30) {
      showFailToast('预置昵称不能为空且不超过 30 字')
      return
    }
    if (presetPassword.length < 6 || presetPassword.length > 64) {
      showFailToast('预置密码长度需为 6-64 位')
      return
    }
    body.presetUsername = presetUsername
    body.presetNickname = presetNickname
    body.presetPassword = presetPassword
  }

  genSaving.value = true
  try {
    const data = await api.post<{ ok: boolean; code: string }>('/api/admin/invite-codes', body)
    genOpen.value = false
    showSuccessToast(`邀请码 ${data.code} 已生成`)
    await load()
  } catch (e) {
    showFailToast((e as Error).message || '生成失败')
  } finally {
    genSaving.value = false
  }
}
</script>

<template>
  <div class="page admin-page">
    <PageBar title="邀请码">
      <template #right>
        <button class="bar-act press" type="button" aria-label="刷新" title="刷新" @click="refresh">
          <span class="bar-act-glyph" :class="{ spin: refreshing }">↻</span>
        </button>
      </template>
    </PageBar>

    <div class="gen-bar">
      <van-button block round type="primary" @click="openGen">
        <Icon name="plus" :size="15" />
        生成邀请码
      </van-button>
    </div>

    <div class="admin-note">
      <span class="num">{{ items.length ? `${items.length} 个邀请码` : '暂无邀请码' }}</span>
      <span v-if="totalUsed" class="num">已被使用 {{ totalUsed }} 次</span>
    </div>

    <van-pull-refresh v-model="refreshing" @refresh="refresh">
      <div v-if="loading && !items.length" key="loading" class="ic-wrap">
        <div class="ic-list">
          <div v-for="i in 4" :key="i" class="ic-card skel">
            <div class="skeleton" style="height: 17px; width: 42%; margin-bottom: 12px"></div>
            <div class="skeleton" style="height: 11px; width: 64%"></div>
          </div>
        </div>
      </div>

      <div v-if="!loading && error" key="error" class="empty-dir">
        <Icon name="clipboard" :size="30" class="empty-ic" />
        <p class="empty-title">{{ error }}</p>
        <p class="muted">只有管理员能查看邀请码</p>
        <button class="state-btn press" type="button" @click="refresh">重新加载</button>
      </div>

      <div v-if="!loading && !error" key="list" class="ic-wrap">
        <ul v-if="items.length" class="ic-list">
          <li v-for="c in items" :key="c.code" class="ic-card">
            <div class="ic-head">
              <span class="ic-code num">{{ c.code }}</span>
              <span class="ic-state" :class="stateOf(c)">{{ stateLabel(c) }}</span>
            </div>

            <p v-if="presetLabel(c)" class="ic-preset ellipsis-1">
              已绑定账号：{{ presetLabel(c) }}
            </p>

            <div class="ic-foot">
              <span class="ic-meta muted num">
                {{ fmtDateTime(c.created_at) }} · 由 #{{ c.created_by }} 生成
              </span>
              <div class="ic-acts">
                <button class="ic-btn press" type="button" @click="copyCode(c.code)">复制</button>
                <button class="ic-btn danger press" type="button" @click="removeCode(c)">删除</button>
              </div>
            </div>
          </li>
        </ul>

        <div v-if="!items.length" class="empty-dir">
          <Icon name="clipboard" :size="30" class="empty-ic" />
          <p class="empty-title">还没有邀请码，点上方生成</p>
          <p class="muted">生成后把它发给要加入社区的同学</p>
        </div>
      </div>
    </van-pull-refresh>

    <van-popup v-model:show="genOpen" round position="bottom" class="sheet-pop">
      <div class="sheet-head">
        <h2>生成邀请码</h2>
        <button class="sheet-close press" type="button" aria-label="关闭" @click="genOpen = false">
          <Icon name="x" :size="16" />
        </button>
      </div>

      <van-cell-group :border="false" class="sheet-card">
        <van-cell title="使用次数" label="最多可被几个人使用；1 为一次性邀请码">
          <template #value>
            <van-stepper v-model="form.maxUses" :min="1" :max="100" integer :disabled="form.preset" />
          </template>
        </van-cell>
        <van-field
          v-model="form.code"
          label="邀请码"
          placeholder="留空自动生成"
          maxlength="20"
          :formatter="upper"
        />
        <van-cell title="预置账号" label="为对方先设好用户名与密码，仅限一次性邀请码">
          <template #value>
            <van-switch v-model="form.preset" size="20px" />
          </template>
        </van-cell>
        <van-field
          v-if="form.preset"
          v-model="form.presetUsername"
          label="用户名"
          placeholder="3-20 位字母、数字或下划线"
          maxlength="20"
        />
        <van-field
          v-if="form.preset"
          v-model="form.presetNickname"
          label="昵称"
          placeholder="不超过 30 字"
          maxlength="30"
        />
        <van-field
          v-if="form.preset"
          v-model="form.presetPassword"
          label="密码"
          type="password"
          placeholder="6-64 位"
          maxlength="64"
        />
      </van-cell-group>

      <p class="sheet-tip muted">
        生成后可在列表里复制邀请码；预置账号的密码请自行记下，列表不回显。
      </p>

      <div class="sheet-actions">
        <van-button block round type="primary" :loading="genSaving" @click="submitGen">
          确认生成
        </van-button>
      </div>
    </van-popup>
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

/* 生成入口 */
.gen-bar {
  padding: 12px 14px;
  background: var(--card);
  border-bottom: 1px solid var(--border);
}

.gen-bar :deep(.van-button__content) {
  gap: 6px;
  letter-spacing: 0.05em;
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

/* 列表 */
.ic-wrap {
  padding: 12px 12px 8px;
}

.ic-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ic-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 13px 14px 11px;
  box-shadow: var(--shadow);
}

.ic-card.skel {
  box-shadow: none;
}

.ic-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ic-code {
  font-family: Consolas, 'Courier New', monospace;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--text);
  word-break: break-all;
}

.ic-state {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  border-radius: 4px;
  padding: 1px 8px;
}

.ic-state.unused {
  color: var(--success);
  background: var(--success-bg);
}

.ic-state.used {
  color: var(--warning);
  background: var(--warning-bg);
}

.ic-state.exhausted {
  color: var(--text-3);
  background: var(--bg-soft);
}

.ic-preset {
  margin-top: 8px;
  font-size: 12.5px;
  color: var(--text-2);
}

.ic-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid var(--border);
}

.ic-meta {
  flex: 1;
  min-width: 0;
  font-size: 11px;
  color: var(--text-3);
}

.ic-acts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.ic-btn {
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--text);
  font-size: 12.5px;
  padding: 4px 15px;
  border-radius: 999px;
}

.ic-btn.danger {
  color: var(--danger);
  border-color: var(--danger);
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

/* 底部弹层 */
.sheet-pop {
  padding-bottom: env(safe-area-inset-bottom);
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px 8px;
}

.sheet-head h2 {
  font-size: 16.5px;
  font-weight: 800;
}

.sheet-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 50%;
  background: var(--bg-soft);
  color: var(--text-2);
}

.sheet-card {
  margin: 10px 14px 0;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}

.sheet-card :deep(.van-cell) {
  padding: 13px 16px;
  background: transparent;
}

.sheet-card :deep(.van-cell + .van-cell) {
  border-top: 1px solid var(--border);
}

.sheet-card :deep(.van-cell__title) {
  font-size: 14.5px;
}

.sheet-card :deep(.van-cell__label) {
  font-size: 11.5px;
  color: var(--text-3);
  line-height: 1.6;
}

.sheet-tip {
  padding: 12px 20px 0;
  font-size: 11.5px;
  line-height: 1.7;
}

.sheet-actions {
  padding: 14px 16px 22px;
}
</style>
