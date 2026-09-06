<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '@/api'
import type { AdminUser } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

const items = ref<AdminUser[]>([])
const loading = ref(true)
const error = ref('')
const notice = ref('')

// ── 弹窗状态 ──
const modalOpen = ref(false)
const editing = ref<AdminUser | null>(null)
const form = ref({
  username: '',
  nickname: '',
  role: 'member' as 'admin' | 'member',
  status: 'active' as 'active' | 'banned',
  avatar: '',
  signature: '',
  contact: '',
})
const avatarInput = ref<HTMLInputElement | null>(null)
const avatarUploading = ref(false)
const userArticles = ref<{ id: number; title: string; category: string; status: string; updated_at: string }[]>([])
const articlesLoading = ref(false)
const modalError = ref('')
const modalNotice = ref('')
const saving = ref(false)
const resetPasswords = ref<Record<number, string>>({})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ items: AdminUser[] }>('/api/admin/users')
    items.value = data.items
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

// ── 弹窗 ──
function openModal(u: AdminUser) {
  if (u.id === auth.user?.id) {
    notice.value = '不能在这里修改自己的账号，请到「账号设置」中修改'
    return
  }
  editing.value = u
  form.value = {
    username: u.username,
    nickname: u.nickname,
    role: u.role,
    status: u.status,
    avatar: u.avatar ?? '',
    signature: u.signature ?? '',
    contact: u.contact ?? '',
  }
  modalError.value = ''
  modalNotice.value = ''
  modalOpen.value = true
  loadUserArticles(u.id)
}

async function onPickAvatar(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  avatarUploading.value = true
  modalError.value = ''
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? '上传失败')
    form.value.avatar = data.url
    modalNotice.value = '头像已上传，点击「保存修改」生效'
  } catch (e) {
    modalError.value = (e as Error).message
  } finally {
    avatarUploading.value = false
  }
}

function closeModal() {
  modalOpen.value = false
  editing.value = null
  userArticles.value = []
}

async function loadUserArticles(id: number) {
  articlesLoading.value = true
  try {
    const data = await api.get<{ items: any[] }>(`/api/admin/users/${id}/articles`)
    userArticles.value = data.items
  } catch (e) {
    modalError.value = (e as Error).message
  } finally {
    articlesLoading.value = false
  }
}

async function saveAccount() {
  if (!editing.value) return
  modalError.value = ''
  modalNotice.value = ''
  saving.value = true
  try {
    await api.patch(`/api/admin/users/${editing.value.id}`, { ...form.value })
    modalNotice.value = '账号信息已更新'
    await load()
    if (editing.value) {
      const fresh = items.value.find((i) => i.id === editing.value!.id)
      if (fresh) editing.value = fresh
    }
  } catch (e) {
    modalError.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

async function resetPassword() {
  if (!editing.value) return
  if (!confirm(`确定重置「${editing.value.nickname}」的密码吗？重置后对方需要重新登录。`)) return
  modalError.value = ''
  modalNotice.value = ''
  try {
    const res = await api.post<{ newPassword: string }>(
      `/api/admin/users/${editing.value.id}/reset-password`,
    )
    resetPasswords.value = { [editing.value.id]: res.newPassword }
  } catch (e) {
    modalError.value = (e as Error).message
  }
}

async function removeUser() {
  if (!editing.value) return
  if (!confirm(`确定删除成员「${editing.value.nickname}」吗？该账号及其所有文章都会被删除，不可恢复。`)) return
  modalError.value = ''
  try {
    await api.delete(`/api/admin/users/${editing.value.id}`)
    closeModal()
    await load()
  } catch (e) {
    modalError.value = (e as Error).message
  }
}

async function removeArticle(aid: number, title: string) {
  if (!confirm(`确定删除文章「${title}」吗？`)) return
  modalError.value = ''
  try {
    await api.delete(`/api/articles/${aid}`)
    if (editing.value) await loadUserArticles(editing.value.id)
  } catch (e) {
    modalError.value = (e as Error).message
  }
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN')
}

onMounted(load)
</script>

<template>
  <div>
    <div v-if="notice" class="alert alert-success">{{ notice }}</div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div
      v-for="(pwd, id) in resetPasswords"
      :key="id"
      class="alert alert-success"
      style="word-break: break-all"
    >
      已将成员密码重置为：<strong class="mono">{{ pwd }}</strong>（仅显示这一次，请妥善转告对方）
    </div>

    <p class="muted" style="margin-bottom: 12px">
      💡 双击任意一行，可在弹出的窗口中修改账号信息和查看该账号的所有内容。
    </p>

    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else class="card table-wrap" style="padding: 12px">
      <table class="table">
        <thead>
          <tr>
            <th>昵称</th>
            <th>用户名</th>
            <th>角色</th>
            <th>状态</th>
            <th>加入时间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="u in items"
            :key="u.id"
            class="user-row"
            :class="{ self: u.id === auth.user?.id }"
            :title="u.id === auth.user?.id ? '这是你自己，请到账号设置中修改' : '双击编辑'"
            @dblclick="openModal(u)"
          >
            <td><strong>{{ u.nickname }}</strong></td>
            <td class="mono">{{ u.username }}</td>
            <td>
              <span class="badge" :class="u.role === 'admin' ? 'badge-blue' : 'badge-gray'">
                {{ u.role === 'admin' ? '管理员' : '成员' }}
              </span>
            </td>
            <td>
              <span class="badge" :class="u.status === 'active' ? 'badge-green' : 'badge-red'">
                {{ u.status === 'active' ? '正常' : '已禁用' }}
              </span>
            </td>
            <td class="muted">{{ fmtDate(u.created_at) }}</td>
            <td>
              <button class="btn btn-sm" @click.stop="openModal(u)">编辑</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 账号编辑弹窗 -->
    <teleport to="body">
      <div v-if="modalOpen && editing" class="modal-mask" @click.self="closeModal">
        <div class="modal">
          <div class="modal-head">
            <h3>账号管理 · {{ editing.nickname }}</h3>
            <button class="modal-close" @click="closeModal">✕</button>
          </div>

          <div v-if="modalError" class="alert alert-error">{{ modalError }}</div>
          <div v-if="modalNotice" class="alert alert-success">{{ modalNotice }}</div>

          <div class="modal-body">
            <div class="avatar-edit">
              <img v-if="form.avatar" :src="form.avatar" class="avatar-preview" alt="" loading="lazy" decoding="async" />
              <span v-else class="avatar-preview avatar-fallback">
                {{ form.nickname.slice(0, 1) || '?' }}
              </span>
              <div>
                <button class="btn btn-sm" type="button" :disabled="avatarUploading" @click="avatarInput?.click()">
                  {{ avatarUploading ? '上传中…' : '更换头像' }}
                </button>
                <input ref="avatarInput" type="file" accept="image/*" hidden @change="onPickAvatar" />
                <p class="hint" style="font-size: 12px; margin-top: 4px">本地上传，不超过 5MB</p>
              </div>
            </div>

            <div class="form-grid">
              <div class="form-item">
                <label>用户名</label>
                <input v-model="form.username" class="input" placeholder="3-20 位字母、数字或下划线" />
              </div>
              <div class="form-item">
                <label>昵称</label>
                <input v-model="form.nickname" class="input" placeholder="昵称" maxlength="30" />
              </div>
              <div class="form-item">
                <label>角色</label>
                <select v-model="form.role" class="select">
                  <option value="member">成员</option>
                  <option value="admin">管理员</option>
                </select>
              </div>
              <div class="form-item">
                <label>状态</label>
                <select v-model="form.status" class="select">
                  <option value="active">正常</option>
                  <option value="banned">已禁用</option>
                </select>
              </div>
            </div>

            <div class="form-item">
              <label>签名</label>
              <input v-model="form.signature" class="input" placeholder="一句话介绍" maxlength="200" />
            </div>
            <div class="form-item">
              <label>联系方式</label>
              <input v-model="form.contact" class="input" placeholder="QQ / 微信 / 邮箱" maxlength="200" />
            </div>

            <div class="modal-actions">
              <button class="btn btn-primary" :disabled="saving" @click="saveAccount">
                {{ saving ? '保存中…' : '保存修改' }}
              </button>
              <button class="btn" @click="resetPassword">重置密码</button>
              <button class="btn btn-danger" @click="removeUser">删除账号</button>
            </div>

            <div class="articles-sec">
              <h4>TA 的文章（{{ userArticles.length }}）</h4>
              <div v-if="articlesLoading" class="loading" style="padding: 24px 0">
                <span class="spinner"></span>
              </div>
              <div v-else-if="!userArticles.length" class="empty" style="padding: 24px 0">
                这个账号还没有文章
              </div>
              <ul v-else class="article-list">
                <li v-for="a in userArticles" :key="a.id" class="article-row">
                  <router-link
                    :to="`/article/${a.id}`"
                    class="article-link"
                    target="_blank"
                  >
                    {{ a.title }}
                  </router-link>
                  <span class="badge badge-blue" style="margin-left: 8px">
                    {{ CATEGORY_LABELS[a.category] ?? a.category }}
                  </span>
                  <span class="badge" :class="a.status === 'published' ? 'badge-green' : 'badge-yellow'">
                    {{ a.status === 'published' ? '已发布' : '草稿' }}
                  </span>
                  <span class="muted" style="margin-left: auto">{{ fmtDate(a.updated_at) }}</span>
                  <button class="btn btn-sm btn-danger" @click="removeArticle(a.id, a.title)">
                    删除
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </teleport>
  </div>
</template>

<style scoped>
.user-row {
  cursor: pointer;
}

.user-row:hover td {
  background: var(--hover);
}

.user-row.self {
  opacity: 0.55;
  cursor: not-allowed;
}

/* 弹窗 */
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 20px;
}

.modal {
  background: var(--card);
  border-radius: 14px;
  width: 100%;
  max-width: 620px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
}

@media (max-width: 640px) {
  .modal {
    max-height: 92vh;
    border-radius: 12px;
  }

  .modal-mask {
    padding: 10px;
    align-items: flex-end;
  }
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 22px;
}

.modal-head h3 {
  font-size: 16px;
  font-weight: 700;
}

.modal-close {
  border: none;
  background: none;
  font-size: 16px;
  color: var(--text-3);
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
}

.modal-close:hover {
  background: var(--bg);
  color: var(--text);
}

.modal-body {
  padding: 18px 22px 22px;
  overflow-y: auto;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
}

@media (max-width: 560px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
}

.avatar-edit {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
}

.avatar-preview {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.modal-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 14px;
  margin-top: 6px;
}

.articles-sec {
  margin-top: 18px;
  padding-top: 14px;
}

.articles-sec h4 {
  font-size: 14px;
  margin-bottom: 8px;
}

.article-list {
  list-style: none;
  max-height: 260px;
  overflow-y: auto;
}

.article-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 13.5px;
}

.article-row:hover {
  background: var(--bg);
}

.article-link {
  font-weight: 600;
  color: var(--text);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.article-link:hover {
  color: var(--brand);
  text-decoration: none;
}

/* 窄屏：弹窗行允许换行，标题独立成行 */
@media (max-width: 640px) {
  .article-row {
    flex-wrap: wrap;
    row-gap: 6px;
  }

  .article-link {
    max-width: none;
    width: 100%;
    white-space: normal;
  }

  .article-row .muted {
    margin-left: 0;
  }
}
</style>
