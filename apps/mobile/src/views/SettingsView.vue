<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore, type ThemeMode } from '@/stores/theme'
import { avatarSrc } from '@/utils/format'
import { contactsToText, textToContacts, serializeContacts } from '@/utils/contact'
import { showSuccessToast, showFailToast, showConfirmDialog, showDialog, showToast } from 'vant'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const router = useRouter()
const auth = useAuthStore()
const theme = useThemeStore()

const themeModeLabel = computed(
  () => ({ system: '跟随系统', light: '纸张 · 浅色', dark: '暖墨夜色' })[theme.mode],
)

// ── 外观设置 ──
const themeSheetOpen = ref(false)
const themeActions = [
  { name: '跟随系统', value: 'system' as ThemeMode },
  { name: '纸张 · 浅色', value: 'light' as ThemeMode },
  { name: '暖墨夜色', value: 'dark' as ThemeMode },
]

function pickTheme(action: { value: ThemeMode }) {
  theme.setMode(action.value)
  themeSheetOpen.value = false
}

// ── 编辑资料 ──
const editOpen = ref(false)
const saving = ref(false)
const editForm = reactive({
  nickname: '',
  signature: '',
  contact: '',
})

function openEdit() {
  if (!auth.user) return
  editForm.nickname = auth.user.nickname
  editForm.signature = auth.user.signature ?? ''
  // 联系方式在库里是 [{platform,value}] 的 JSON，这里转成「平台：内容」多行文本编辑
  editForm.contact = contactsToText(auth.user.contact)
  editOpen.value = true
}

async function saveProfile() {
  const nickname = editForm.nickname.trim()
  if (!nickname) {
    showFailToast('昵称不能为空')
    return
  }
  saving.value = true
  try {
    await auth.updateProfile(
      nickname,
      auth.user!.username,
      auth.user!.avatar ?? '',
      editForm.signature.trim(),
      serializeContacts(textToContacts(editForm.contact)),
    )
    showSuccessToast('已保存')
    editOpen.value = false
  } catch (e) {
    showFailToast((e as Error).message || '保存失败')
  } finally {
    saving.value = false
  }
}

// ── 修改密码 ──
const pwdOpen = ref(false)
const pwdSaving = ref(false)
const pwdForm = reactive({ oldPassword: '', newPassword: '', confirm: '' })

function openPwd() {
  pwdForm.oldPassword = ''
  pwdForm.newPassword = ''
  pwdForm.confirm = ''
  pwdOpen.value = true
}

async function savePassword() {
  if (pwdForm.newPassword.length < 6) {
    showFailToast('新密码至少 6 位')
    return
  }
  if (pwdForm.newPassword !== pwdForm.confirm) {
    showFailToast('两次输入的新密码不一致')
    return
  }
  pwdSaving.value = true
  try {
    await api.post('/api/auth/change-password', {
      oldPassword: pwdForm.oldPassword,
      newPassword: pwdForm.newPassword,
    })
    showSuccessToast('密码已修改')
    pwdOpen.value = false
  } catch (e) {
    showFailToast((e as Error).message || '修改失败')
  } finally {
    pwdSaving.value = false
  }
}

// ── 退出登录 ──
async function logout() {
  try {
    await showConfirmDialog({
      title: '退出登录',
      message: '确定要退出当前账号吗？',
      confirmButtonText: '退出',
      confirmButtonColor: 'var(--danger)',
    })
  } catch {
    return
  }
  await auth.logout()
  showToast('已退出登录')
  router.replace('/')
}

// ── 关于 ──
function showAbout() {
  showDialog({
    title: '洪都共创空间 · CCS',
    message:
      '高中生自发组织的计算机科学互助社区。\n以技术会友，以共创致远。\n\n写作与后台管理请在桌面网页版使用。',
    confirmButtonText: '知道了',
  })
}
</script>

<template>
  <div class="page settings-page">
    <PageBar title="设置" />

    <!-- 账号区 -->
    <div v-if="auth.isLoggedIn" class="acct-row">
      <img
        v-if="avatarSrc(auth.user?.avatar)"
        :src="auth.user!.avatar!"
        class="acct-avatar"
        alt=""
      />
      <span v-else class="acct-avatar acct-fallback">{{ (auth.user?.nickname ?? '我').slice(0, 1) }}</span>
      <div class="acct-info">
        <span class="acct-name">{{ auth.user?.nickname }}</span>
        <span class="acct-sub muted">@{{ auth.user?.username }}</span>
      </div>
      <span class="acct-state">已登录</span>
    </div>
    <div v-else class="acct-row guest">
      <Icon name="user" :size="20" class="acct-guest-ic" />
      <span class="acct-name">未登录</span>
      <van-button size="small" round plain class="acct-login-btn" to="/login">去登录</van-button>
    </div>

    <!-- 分组：外观与资料 -->
    <van-cell-group :border="false" class="cell-card">
      <van-cell title="外观" :value="themeModeLabel" @click="themeSheetOpen = true">
        <template #icon><Icon :name="theme.isDark ? 'moon' : 'sun'" :size="17" class="cell-ic" /></template>
        <template #right-icon><Icon name="chevronRight" :size="15" class="cell-arrow" /></template>
      </van-cell>
      <van-cell v-if="auth.isLoggedIn" title="编辑资料" @click="openEdit">
        <template #icon><Icon name="user" :size="17" class="cell-ic" /></template>
        <template #right-icon><Icon name="chevronRight" :size="15" class="cell-arrow" /></template>
      </van-cell>
      <van-cell v-if="auth.isLoggedIn" title="修改密码" @click="openPwd">
        <template #icon><Icon name="lock" :size="17" class="cell-ic" /></template>
        <template #right-icon><Icon name="chevronRight" :size="15" class="cell-arrow" /></template>
      </van-cell>
    </van-cell-group>

    <van-cell-group :border="false" class="cell-card">
      <van-cell title="关于 CCS" @click="showAbout">
        <template #icon><Icon name="book" :size="17" class="cell-ic" /></template>
        <template #right-icon><Icon name="chevronRight" :size="15" class="cell-arrow" /></template>
      </van-cell>
    </van-cell-group>

    <div v-if="auth.isLoggedIn" class="logout-wrap">
      <van-button block plain type="danger" class="logout-btn" @click="logout">
        退出登录
      </van-button>
    </div>

    <!-- 外观选择 -->
    <van-action-sheet
      v-model:show="themeSheetOpen"
      :actions="themeActions"
      cancel-text="取消"
      close-on-click-action
      @select="pickTheme"
    />

    <!-- 编辑资料 -->
    <van-popup v-model:show="editOpen" round position="bottom" class="sheet-pop">
      <div class="sheet-head">
        <h2>编辑资料</h2>
        <button class="sheet-close press" type="button" aria-label="关闭" @click="editOpen = false">
          <Icon name="x" :size="16" />
        </button>
      </div>
      <van-form @submit="saveProfile">
        <van-cell-group inset>
          <van-field
            v-model="editForm.nickname"
            name="nickname"
            label="昵称"
            placeholder="你的昵称"
            maxlength="20"
            :rules="[{ required: true, message: '昵称不能为空' }]"
          />
          <van-field
            v-model="editForm.signature"
            name="signature"
            label="签名"
            type="textarea"
            rows="2"
            autosize
            maxlength="80"
            show-word-limit
            placeholder="一句话介绍自己"
          />
          <van-field
            v-model="editForm.contact"
            name="contact"
            label="联系方式"
            type="textarea"
            rows="2"
            autosize
            maxlength="300"
            placeholder="每行一条，如：QQ：123456"
          />
        </van-cell-group>
        <div class="sheet-actions">
          <van-button block round type="primary" native-type="submit" :loading="saving">
            保存
          </van-button>
        </div>
      </van-form>
    </van-popup>

    <!-- 修改密码 -->
    <van-popup v-model:show="pwdOpen" round position="bottom" class="sheet-pop">
      <div class="sheet-head">
        <h2>修改密码</h2>
        <button class="sheet-close press" type="button" aria-label="关闭" @click="pwdOpen = false">
          <Icon name="x" :size="16" />
        </button>
      </div>
      <van-form @submit="savePassword">
        <van-cell-group inset>
          <van-field
            v-model="pwdForm.oldPassword"
            name="oldPassword"
            label="原密码"
            type="password"
            placeholder="当前密码"
            :rules="[{ required: true, message: '请输入原密码' }]"
          />
          <van-field
            v-model="pwdForm.newPassword"
            name="newPassword"
            label="新密码"
            type="password"
            placeholder="6-64 位新密码"
            :rules="[{ required: true, message: '请输入新密码' }]"
          />
          <van-field
            v-model="pwdForm.confirm"
            name="confirm"
            label="确认"
            type="password"
            placeholder="再次输入新密码"
            :rules="[{ required: true, message: '请再次输入新密码' }]"
          />
        </van-cell-group>
        <div class="sheet-actions">
          <van-button block round type="primary" native-type="submit" :loading="pwdSaving">
            确认修改
          </van-button>
        </div>
      </van-form>
    </van-popup>
  </div>
</template>

<style scoped>
.settings-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

/* 账号行 */
.acct-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 12px 14px 4px;
  padding: 15px 16px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.acct-row.guest {
  justify-content: flex-start;
}

.acct-avatar {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.acct-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 700;
  font-size: 19px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.acct-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.acct-name {
  font-size: 16px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.acct-sub {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.acct-state {
  font-size: 11px;
  color: var(--success);
  border: 1px solid currentColor;
  border-radius: 999px;
  padding: 1px 9px;
  flex-shrink: 0;
  opacity: 0.85;
}

.acct-guest-ic {
  color: var(--text-3);
}

.acct-login-btn {
  margin-left: auto;
  border-color: var(--border-strong);
  color: var(--text);
  font-size: 12.5px;
}

/* 分组 */
.cell-card {
  margin: 16px 14px 0;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  box-shadow: var(--shadow);
}

.cell-card :deep(.van-cell) {
  padding: 15px 16px;
  background: transparent;
}

.cell-card :deep(.van-cell + .van-cell) {
  border-top: 1px solid var(--border);
}

.cell-card :deep(.van-cell__title),
.cell-card :deep(.van-cell__value) {
  font-size: 14.5px;
}

.cell-card :deep(.van-cell__value) {
  color: var(--text-3);
  font-size: 13px;
}

.cell-ic {
  color: var(--text-2);
  margin-right: 2px;
}

.cell-arrow {
  color: var(--text-3);
}

/* 退出 */
.logout-wrap {
  margin: 26px 14px 0;
}

.logout-btn {
  border-color: var(--border-strong);
  color: var(--text-2);
  font-size: 14px;
  border-radius: 12px;
}

.logout-btn:active {
  border-color: var(--danger);
  color: var(--danger);
}

/* 弹层 */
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

.sheet-actions {
  padding: 14px 16px 22px;
}
</style>
