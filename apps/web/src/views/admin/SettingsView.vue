<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import type { ContactItem } from '@/utils/contact'
import { parseContacts, serializeContacts } from '@/utils/contact'
import Icon from '@/components/Icon.vue'
import { generateAvatar } from '@/utils/avatar'

const auth = useAuthStore()

// ── 左侧导航 ──
const activeSection = ref<'profile' | 'contacts' | 'security'>('profile')

// ── 基本信息（默认禁用，点修改后编辑） ──
const username = ref(auth.user?.username ?? '')
const nickname = ref(auth.user?.nickname ?? '')
const signature = ref(auth.user?.signature ?? '')
const avatar = ref(auth.user?.avatar ?? '')
const editingField = ref<null | 'username' | 'nickname' | 'signature'>(null)
const notice = ref('')
const error = ref('')
const saving = ref(false)
const avatarInput = ref<HTMLInputElement | null>(null)
const avatarUploading = ref(false)

const fieldRefs = {
  username: ref<HTMLInputElement | null>(null),
  nickname: ref<HTMLInputElement | null>(null),
  signature: ref<HTMLInputElement | null>(null),
}

function startEdit(field: 'username' | 'nickname' | 'signature') {
  error.value = ''
  notice.value = ''
  editingField.value = field
  nextTick(() => {
    const el = fieldRefs[field].value as HTMLInputElement | null
    el?.focus()
  })
}

async function confirmEdit(field: 'username' | 'nickname' | 'signature') {
  error.value = ''
  notice.value = ''
  if (field === 'username' && !/^[a-z0-9_]{3,20}$/i.test(username.value.trim())) {
    error.value = '用户名需为 3-20 位字母、数字或下划线'
    return
  }
  if (field === 'nickname' && !nickname.value.trim()) {
    error.value = '昵称不能为空'
    return
  }
  saving.value = true
  try {
    await auth.updateProfile(
      nickname.value.trim(),
      username.value.trim().toLowerCase(),
      avatar.value,
      signature.value.trim(),
      serializeContacts(contacts.value),
    )
    notice.value = field === 'username' ? '用户名已更新，下次登录请使用新用户名' : '已保存'
    editingField.value = null
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

function cancelEdit() {
  // 恢复为已保存的值
  if (auth.user) {
    username.value = auth.user.username
    nickname.value = auth.user.nickname
    signature.value = auth.user.signature ?? ''
  }
  editingField.value = null
  error.value = ''
}

async function onPickAvatar(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  avatarUploading.value = true
  error.value = ''
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? '上传失败')
    avatar.value = data.url
    // 立即保存头像
    await auth.updateProfile(
      nickname.value.trim(),
      username.value.trim().toLowerCase(),
      avatar.value,
      signature.value.trim(),
      serializeContacts(contacts.value),
    )
    notice.value = '头像已更新'
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    avatarUploading.value = false
  }
}

// ── 联系方式（表格编辑） ──
const contacts = ref<ContactItem[]>(parseContacts(auth.user?.contact ?? ''))

async function saveContacts() {
  error.value = ''
  notice.value = ''
  saving.value = true
  try {
    await auth.updateProfile(
      nickname.value.trim(),
      username.value.trim().toLowerCase(),
      avatar.value,
      signature.value.trim(),
      serializeContacts(contacts.value),
    )
    notice.value = '联系方式已保存'
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

// ── 修改密码弹窗 ──
const oldPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const pwdError = ref('')
const pwdNotice = ref('')
const pwdSaving = ref(false)
const pwdModalOpen = ref(false)

function openPasswordModal() {
  oldPassword.value = ''
  newPassword.value = ''
  confirmPassword.value = ''
  pwdError.value = ''
  pwdNotice.value = ''
  pwdModalOpen.value = true
}

function closePasswordModal() {
  if (pwdSaving.value) return
  pwdModalOpen.value = false
}

function onPwdKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && pwdModalOpen.value) closePasswordModal()
}

async function savePassword() {
  pwdError.value = ''
  pwdNotice.value = ''
  if (!oldPassword.value) {
    pwdError.value = '请输入原密码'
    return
  }
  if (newPassword.value.length < 6) {
    pwdError.value = '新密码至少 6 位'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    pwdError.value = '两次输入的新密码不一致'
    return
  }
  pwdSaving.value = true
  try {
    await api.post('/api/auth/change-password', {
      oldPassword: oldPassword.value,
      newPassword: newPassword.value,
    })
    pwdNotice.value = '密码已修改，下次登录请使用新密码'
    oldPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    setTimeout(() => closePasswordModal(), 800)
  } catch (e) {
    pwdError.value = (e as Error).message
  } finally {
    pwdSaving.value = false
  }
}

onMounted(() => window.addEventListener('keydown', onPwdKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onPwdKeydown))
</script>

<template>
  <div class="container tool-page">
    <div class="page-head">
      <h1 class="page-title">账号设置</h1>
      <router-link :to="`/user/${auth.user?.username}`" class="back-link">
        返回我的资料
      </router-link>
    </div>

    <div class="settings-layout">
      <!-- 左 1/4：设置导航大纲 -->
      <aside class="card side-nav">
        <button
          class="nav-item"
          :class="{ active: activeSection === 'profile' }"
          type="button"
          @click="activeSection = 'profile'"
        >
          <Icon name="user" :size="16" />
          基本信息
        </button>
        <button
          class="nav-item"
          :class="{ active: activeSection === 'contacts' }"
          type="button"
          @click="activeSection = 'contacts'"
        >
          <Icon name="phone" :size="16" />
          联系方式
        </button>
        <button
          class="nav-item"
          :class="{ active: activeSection === 'security' }"
          type="button"
          @click="activeSection = 'security'"
        >
          <Icon name="settings" :size="16" />
          账号安全
        </button>
      </aside>

      <!-- 右 3/4 -->
      <main class="settings-main">
        <div v-if="error" class="alert alert-error">{{ error }}</div>
        <div v-if="notice" class="alert alert-success">{{ notice }}</div>

        <!-- 基本信息 -->
        <div v-if="activeSection === 'profile'" class="card">
          <h2 class="sec-title">基本信息</h2>

          <!-- 头像 -->
          <div class="field-row avatar-row">
            <span class="field-label">头像</span>
            <img
              :src="avatar || generateAvatar(auth.user?.username ?? 'ccs')"
              class="avatar-preview"
              alt="头像预览"
              loading="lazy"
              decoding="async"
            />
            <div class="avatar-actions">
              <button class="btn btn-sm" type="button" :disabled="avatarUploading" @click="avatarInput?.click()">
                {{ avatarUploading ? '上传中…' : avatar ? '更换头像' : '上传头像' }}
              </button>
              <input ref="avatarInput" type="file" accept="image/*" hidden @change="onPickAvatar" />
              <p class="hint">支持 JPG / PNG / GIF，不超过 5MB，上传后立即生效</p>
            </div>
          </div>

          <!-- 昵称 -->
          <div class="field-row">
            <span class="field-label">昵称</span>
            <input
              :ref="(el) => (fieldRefs.nickname.value = el as any)"
              v-model="nickname"
              class="input"
              :disabled="editingField !== 'nickname'"
              maxlength="30"
            />
            <template v-if="editingField !== 'nickname'">
              <button class="btn btn-sm" type="button" @click="startEdit('nickname')">修改</button>
            </template>
            <template v-else>
              <button class="btn btn-sm btn-primary" type="button" :disabled="saving" @click="confirmEdit('nickname')">
                确定
              </button>
              <button class="btn btn-sm" type="button" @click="cancelEdit">取消</button>
            </template>
          </div>

          <!-- 签名 -->
          <div class="field-row">
            <span class="field-label">签名</span>
            <input
              :ref="(el) => (fieldRefs.signature.value = el as any)"
              v-model="signature"
              class="input"
              :disabled="editingField !== 'signature'"
              maxlength="200"
            />
            <template v-if="editingField !== 'signature'">
              <button class="btn btn-sm" type="button" @click="startEdit('signature')">修改</button>
            </template>
            <template v-else>
              <button class="btn btn-sm btn-primary" type="button" :disabled="saving" @click="confirmEdit('signature')">
                确定
              </button>
              <button class="btn btn-sm" type="button" @click="cancelEdit">取消</button>
            </template>
          </div>

          <div class="info-row">
            <span class="field-label">角色</span>
            <span class="badge" :class="auth.isAdmin ? 'badge-blue' : 'badge-gray'">
              {{ auth.isAdmin ? '管理员' : '成员' }}
            </span>
          </div>
        </div>

        <!-- 账号安全 -->
        <div v-else-if="activeSection === 'security'" class="card">
          <h2 class="sec-title">账号安全</h2>

          <!-- 用户名 -->
          <div class="field-row">
            <span class="field-label">用户名</span>
            <input
              :ref="(el) => (fieldRefs.username.value = el as any)"
              v-model="username"
              class="input"
              :disabled="editingField !== 'username'"
              maxlength="20"
            />
            <template v-if="editingField !== 'username'">
              <button class="btn btn-sm" type="button" @click="startEdit('username')">修改</button>
            </template>
            <template v-else>
              <button class="btn btn-sm btn-primary" type="button" :disabled="saving" @click="confirmEdit('username')">
                确定
              </button>
              <button class="btn btn-sm" type="button" @click="cancelEdit">取消</button>
            </template>
          </div>
          <p v-if="editingField === 'username'" class="field-hint">
            修改后下次登录请使用新用户名（当前会话不受影响）
          </p>

          <!-- 修改密码 -->
          <div class="field-row">
            <span class="field-label">密码</span>
            <button class="btn btn-sm" type="button" @click="openPasswordModal">
              <Icon name="settings" :size="15" />
              修改密码
            </button>
            <span class="muted" style="font-size: 12.5px">定期更换密码有助于账号安全</span>
          </div>
        </div>

        <!-- 联系方式 -->
        <div v-else class="card">
          <h2 class="sec-title">联系方式</h2>
          <div class="contact-table-wrap">
            <table class="table contact-table">
              <thead>
                <tr>
                  <th style="width: 30%">平台</th>
                  <th>内容</th>
                  <th style="width: 52px"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(c, i) in contacts" :key="i">
                  <td>
                    <input v-model="c.platform" class="input" placeholder="如：QQ / 微信 / 邮箱" maxlength="30" />
                  </td>
                  <td>
                    <input v-model="c.value" class="input" placeholder="如：123456 / abc123" maxlength="100" />
                  </td>
                  <td>
                    <button class="btn btn-sm btn-danger" type="button" title="删除这一行" @click="contacts.splice(i, 1)">
                      <Icon name="x" :size="14" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="contact-actions">
            <button class="btn btn-sm add-contact" type="button" @click="contacts.push({ platform: '', value: '' })">
              <Icon name="plus" :size="14" />
              添加一行
            </button>
            <button class="btn btn-sm btn-primary" type="button" :disabled="saving" @click="saveContacts">
              {{ saving ? '保存中…' : '保存联系方式' }}
            </button>
          </div>
          <p class="hint">展示为「平台：内容」，显示在你的个人资料中</p>
        </div>
      </main>
    </div>

    <!-- 修改密码弹窗 -->
    <teleport to="body">
      <div v-if="pwdModalOpen" class="pwd-mask" @click.self="closePasswordModal">
        <div class="pwd-modal">
          <div class="pwd-head">
            <h3>修改密码</h3>
            <button class="pwd-close" type="button" title="关闭（Esc）" @click="closePasswordModal">
              <Icon name="x" :size="18" />
            </button>
          </div>

          <form @submit.prevent="savePassword">
            <div v-if="pwdError" class="alert alert-error">{{ pwdError }}</div>
            <div v-if="pwdNotice" class="alert alert-success">{{ pwdNotice }}</div>

            <div class="form-item">
              <label>原密码</label>
              <input v-model="oldPassword" class="input" type="password" autocomplete="current-password" />
            </div>
            <div class="form-item">
              <label>新密码</label>
              <input v-model="newPassword" class="input" type="password" autocomplete="new-password" placeholder="至少 6 位" />
            </div>
            <div class="form-item">
              <label>确认新密码</label>
              <input
                v-model="confirmPassword"
                class="input"
                type="password"
                autocomplete="new-password"
                placeholder="再输入一次"
              />
            </div>

            <div class="pwd-actions">
              <button class="btn btn-primary" type="submit" :disabled="pwdSaving">
                {{ pwdSaving ? '修改中…' : '确认修改' }}
              </button>
              <button class="btn" type="button" :disabled="pwdSaving" @click="closePasswordModal">
                取消
              </button>
            </div>
          </form>
        </div>
      </div>
    </teleport>
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.back-link {
  font-size: 13.5px;
  color: var(--text-2);
}

.back-link:hover {
  color: var(--brand);
}

/* ── 布局：左 1/4 导航 + 右 3/4 内容 ── */
.settings-layout {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 40px;
  align-items: start;
}

.side-nav {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0 20px 0 0;
  position: sticky;
  top: 66px;
  border-right: 1px solid var(--border);
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 9px 0;
  border: none;
  border-bottom: 1px solid var(--border);
  background: none;
  border-radius: 0;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--text-2);
  cursor: pointer;
  text-align: left;
}

.nav-item:hover {
  background: transparent;
  color: var(--accent);
}

.nav-item.active {
  background: transparent;
  color: var(--accent);
  font-weight: 700;
  box-shadow: inset 2px 0 0 var(--accent);
  padding-left: 10px;
}

.settings-main {
  min-width: 0;
}

.settings-main .card {
  padding: 18px 0 0;
}

.sec-title {
  font-size: 18px;
  font-weight: 800;
  margin-bottom: 18px;
  color: var(--text);
}

/* ── 字段行：标签 + 禁用输入框 + 修改/确定 ── */
.field-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.field-label {
  width: 70px;
  flex-shrink: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-3);
}

.field-row .input {
  flex: 1;
  min-width: 180px;
}

.field-row .input:disabled {
  background: var(--bg-soft);
  color: var(--text-2);
  cursor: not-allowed;
  opacity: 0.85;
}

.field-hint {
  font-size: 12.5px;
  color: var(--text-3);
  margin: -8px 0 12px 82px;
}

.info-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.avatar-row {
  align-items: flex-start;
}

.avatar-preview {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--border);
  flex-shrink: 0;
}

.avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-actions {
  flex: 1;
  min-width: 180px;
}

/* ── 联系方式表格 ── */
.contact-table-wrap {
  border: 1px solid var(--border);
  border-radius: 10px;
  /* 窄屏表格超宽时可横向滚动（不要裁掉删除列） */
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  margin-bottom: 12px;
}

.contact-table {
  margin: 0;
}

.contact-table th,
.contact-table td {
  padding: 8px;
}

.contact-table .input {
  padding: 7px 10px;
  font-size: 13.5px;
}

.contact-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.add-contact {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--brand);
  border-color: var(--border);
}

/* ── 修改密码弹窗 ── */
.pwd-mask {
  position: fixed;
  inset: 0;
  background: rgba(10, 16, 30, 0.55);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
  padding: 20px;
}

.pwd-modal {
  width: 100%;
  max-width: 400px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.25);
  padding: 22px 24px;
}

.pwd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.pwd-head h3 {
  font-size: 16px;
  font-weight: 700;
}

.pwd-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: none;
  background: none;
  color: var(--text-3);
  border-radius: 7px;
  cursor: pointer;
}

.pwd-close:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.pwd-actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}

/* ── 统一工具页风格 ── */
.avatar-preview {
  border-radius: 0;
  border: none;
}

.side-nav {
  padding: 0;
  border-right: 1px solid var(--border);
}

</style>
