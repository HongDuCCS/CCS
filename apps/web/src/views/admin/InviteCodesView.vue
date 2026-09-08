<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '@/api'

interface InviteCode {
  code: string
  max_uses: number
  used_count: number
  preset_username: string | null
  preset_nickname: string | null
  created_at: string
}

const items = ref<InviteCode[]>([])
const loading = ref(true)
const error = ref('')
const notice = ref('')

// 生成表单
const showForm = ref(false)
const form = ref({
  code: '',
  maxUses: 1,
  presetUsername: '',
  presetNickname: '',
  presetPassword: '',
})
const formError = ref('')
const creating = ref(false)
const generated = ref<{ code: string; message: string } | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ items: InviteCode[] }>('/api/admin/invite-codes')
    items.value = data.items
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function openForm() {
  form.value = { code: '', maxUses: 1, presetUsername: '', presetNickname: '', presetPassword: '' }
  formError.value = ''
  generated.value = null
  showForm.value = true
}

async function create() {
  formError.value = ''
  const f = form.value
  const hasPreset = !!(f.presetUsername || f.presetNickname || f.presetPassword)
  if (hasPreset && Number(f.maxUses) !== 1) {
    formError.value = '预置账号仅限使用次数为 1 的邀请码'
    return
  }
  if (hasPreset) {
    if (!f.presetUsername.trim() || !f.presetNickname.trim() || !f.presetPassword) {
      formError.value = '预置账号需要同时填写用户名、昵称和密码'
      return
    }
  }
  creating.value = true
  try {
    const res = await api.post<{ code: string; message: string }>('/api/admin/invite-codes', {
      code: f.code.trim() || undefined,
      maxUses: Number(f.maxUses),
      presetUsername: f.presetUsername.trim() || undefined,
      presetNickname: f.presetNickname.trim() || undefined,
      presetPassword: f.presetPassword || undefined,
    })
    generated.value = { code: res.code, message: res.message }
    await load()
  } catch (e) {
    formError.value = (e as Error).message
  } finally {
    creating.value = false
  }
}

async function remove(code: string) {
  if (!confirm(`确定删除邀请码「${code}」吗？删除后该邀请码立即失效。`)) return
  error.value = ''
  try {
    await api.delete(`/api/admin/invite-codes/${code}`)
    await load()
  } catch (e) {
    error.value = (e as Error).message
  }
}

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    notice.value = `已复制邀请码 ${code}`
  } catch {
    notice.value = `复制失败，请手动复制：${code}`
  }
  setTimeout(() => (notice.value = ''), 2500)
}

/** 打开邀请函页 */
function openInvite(code: string) {
  window.open(`/invite/${code}`, '_blank', 'noopener')
}

/** 复制邀请函链接 */
async function copyInviteLink(code: string) {
  const url = `${location.origin}/invite/${code}`
  try {
    await navigator.clipboard.writeText(url)
    notice.value = `邀请函链接已复制：${url}`
  } catch {
    notice.value = `复制失败，邀请函地址：${url}`
  }
  setTimeout(() => (notice.value = ''), 3500)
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

    <div style="margin-bottom: 14px; display: flex; gap: 10px; align-items: center">
      <button class="btn btn-primary" @click="openForm">＋ 生成邀请码</button>
      <span class="muted">邀请码用完自动删除；填写邀请码注册的用户默认为成员，无需审核</span>
    </div>

    <!-- 生成表单 -->
    <div v-if="showForm" class="card" style="margin-bottom: 16px">
      <h3 class="sec-title">生成邀请码</h3>
      <div v-if="formError" class="alert alert-error">{{ formError }}</div>

      <div v-if="generated" class="alert alert-success">
        <p>{{ generated.message }}</p>
        <p style="margin-top: 6px">
          邀请码：<strong class="mono" style="font-size: 20px; letter-spacing: 2px">{{ generated.code }}</strong>
          <button class="btn btn-sm" style="margin-left: 10px" @click="copyCode(generated.code)">
            复制
          </button>
        </p>
        <p style="margin-top: 6px">
          <button class="btn btn-sm" @click="openInvite(generated.code)">打开邀请函</button>
          <button class="btn btn-sm" style="margin-left: 8px" @click="copyInviteLink(generated.code)">
            复制邀请函链接
          </button>
        </p>
      </div>

      <form @submit.prevent="create">
        <div class="row">
          <div class="form-item" style="flex: 1">
            <label>自定义邀请码（留空自动生成）</label>
            <input
              v-model="form.code"
              class="input"
              placeholder="4-20 位大写字母或数字，如 CCS2026"
              maxlength="20"
            />
          </div>
          <div class="form-item" style="flex: 0 0 160px">
            <label>使用次数 *</label>
            <input v-model.number="form.maxUses" class="input" type="number" min="1" max="100" />
          </div>
        </div>

        <p class="muted" style="margin: -6px 0 14px; font-size: 13px">
          可选：预置账号信息（<strong>仅使用次数为 1 时可用</strong>）。填写后，被邀请人只需输入邀请码即可注册，账号信息以此为准。
        </p>
        <div class="row">
          <div class="form-item" style="flex: 1">
            <label>预置用户名</label>
            <input
              v-model="form.presetUsername"
              class="input"
              placeholder="如 zhangsan"
              :disabled="form.maxUses !== 1"
            />
          </div>
          <div class="form-item" style="flex: 1">
            <label>预置昵称</label>
            <input
              v-model="form.presetNickname"
              class="input"
              placeholder="如 张三"
              :disabled="form.maxUses !== 1"
            />
          </div>
          <div class="form-item" style="flex: 1">
            <label>预置密码</label>
            <input
              v-model="form.presetPassword"
              class="input"
              type="password"
              placeholder="至少 6 位"
              :disabled="form.maxUses !== 1"
            />
          </div>
        </div>

        <div style="display: flex; gap: 10px">
          <button class="btn btn-primary" :disabled="creating">
            {{ creating ? '生成中…' : '生成邀请码' }}
          </button>
          <button class="btn" type="button" @click="showForm = false">收起</button>
        </div>
      </form>
    </div>

    <!-- 列表 -->
    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else-if="!items.length" class="empty">还没有邀请码，点击上方「生成邀请码」创建</div>
    <div v-else class="card table-wrap" style="padding: 12px">
      <table class="table">
        <thead>
          <tr>
            <th>邀请码</th>
            <th>已用 / 次数</th>
            <th>预置账号</th>
            <th>创建时间</th>
            <th style="width: 140px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in items" :key="c.code">
            <td>
              <strong class="mono" style="letter-spacing: 1px">{{ c.code }}</strong>
              <button class="btn btn-sm" style="margin-left: 8px" @click="copyCode(c.code)">复制</button>
            </td>
            <td>
              <span class="badge" :class="c.used_count >= c.max_uses ? 'badge-red' : 'badge-blue'">
                {{ c.used_count }} / {{ c.max_uses }}
              </span>
            </td>
            <td>
              <template v-if="c.preset_username">
                {{ c.preset_nickname }} <span class="mono muted">@{{ c.preset_username }}</span>
              </template>
              <span v-else class="muted">无（自助填写）</span>
            </td>
            <td class="muted">{{ fmtDate(c.created_at) }}</td>
            <td>
              <div style="display: flex; flex-direction: column; gap: 6px">
                <button class="btn btn-sm" @click="openInvite(c.code)">邀请函</button>
                <button class="btn btn-sm" @click="copyInviteLink(c.code)">复制链接</button>
                <button class="btn btn-sm btn-danger" @click="remove(c.code)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.sec-title {
  font-size: 15px;
  font-weight: 700;
  margin-bottom: 14px;
}

.row {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}
</style>
