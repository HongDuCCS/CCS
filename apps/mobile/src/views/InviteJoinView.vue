<script setup lang="ts">
// 邀请函 / 邀请码加入：/invite/:code
// - 展示邀请人与邀请码；管理员预置的账号只需一键接受（表单字段由后端预置覆盖）
// - 普通邀请码需要填用户名 / 昵称 / 密码
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import { avatarSrc } from '@/utils/format'
import { showFailToast, showSuccessToast } from 'vant'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

interface InviteInfo {
  code: string
  preset: boolean
  preset_username: string | null
  preset_nickname: string | null
  inviter_name: string
  inviter_avatar: string | null
  created_at: string
}

const route = useRoute()
const router = useRouter()
const code = String(route.params.code ?? '').toUpperCase()

const info = ref<InviteInfo | null>(null)
const loading = ref(true)
const error = ref('')
const submitting = ref(false)
const done = ref(false)
const formError = ref('')

const form = reactive({ username: '', nickname: '', password: '', password2: '' })

const canSubmit = computed(() => {
  if (info.value?.preset) return true
  return !!form.username.trim() && !!form.nickname.trim() && form.password.length >= 6
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<InviteInfo>(`/api/invites/${encodeURIComponent(code)}`)
    info.value = data
  } catch (e) {
    error.value = (e as Error).message || '邀请链接无效'
  } finally {
    loading.value = false
  }
}

async function accept() {
  formError.value = ''
  if (!info.value) return
  if (!info.value.preset) {
    const username = form.username.trim().toLowerCase()
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      formError.value = '用户名需为 3-20 位字母、数字或下划线'
      return
    }
    if (!form.nickname.trim()) {
      formError.value = '昵称不能为空'
      return
    }
    if (form.password.length < 6 || form.password.length > 64) {
      formError.value = '密码长度需为 6-64 位'
      return
    }
    if (form.password !== form.password2) {
      formError.value = '两次输入的密码不一致'
      return
    }
  }

  submitting.value = true
  try {
    const res = await api.post<{ ok: boolean; message?: string }>('/api/auth/apply', {
      inviteCode: info.value.code,
      username: form.username.trim().toLowerCase(),
      nickname: form.nickname.trim(),
      password: form.password,
    })
    done.value = true
    showSuccessToast(res.message || '加入成功')
  } catch (e) {
    formError.value = (e as Error).message || '加入失败'
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page invite-page">
    <PageBar title="邀请函" />

    <!-- 加载中 -->
    <div v-if="loading" key="loading" class="skel-wrap">
      <div class="skeleton" style="height: 150px; border-radius: 14px; margin-bottom: 16px"></div>
      <div class="skeleton" style="height: 44px; margin-bottom: 12px"></div>
      <div class="skeleton" style="height: 44px"></div>
    </div>

    <!-- 无效 / 已用完 -->
    <div v-if="!loading && error" key="error" class="state-wrap">
      <span class="state-mark">◎</span>
      <p class="state-title">{{ error }}</p>
      <p class="muted">可以找发送人再要一份，或者直接提交加入申请</p>
      <router-link to="/apply"><van-button size="small" plain class="state-btn">去申请加入</van-button></router-link>
    </div>

    <!-- 加入成功 -->
    <div v-if="!loading && !error && done" key="done" class="state-wrap">
      <span class="done-mark"><Icon name="check" :size="30" /></span>
      <p class="state-title">已加入洪都共创空间</p>
      <p class="muted">现在可以用你的账号登录了</p>
      <button class="state-btn solid press" type="button" @click="router.replace('/login')">去登录</button>
    </div>

    <!-- 邀请函 + 表单 -->
    <div v-if="!loading && !error && !done && info" key="invite" class="invite-body">
      <div class="invite-card">
        <p class="card-kicker">邀请函</p>
        <div class="inviter">
          <img
            v-if="avatarSrc(info.inviter_avatar)"
            :src="avatarSrc(info.inviter_avatar)"
            class="iv-avatar"
            alt=""
            loading="lazy"
          />
          <span v-else class="iv-avatar iv-fallback">{{ info.inviter_name.slice(0, 1) }}</span>
          <div class="iv-info">
            <p class="iv-name">{{ info.inviter_name }}</p>
            <p class="iv-sub muted">邀请你加入洪都共创空间</p>
          </div>
        </div>
        <div class="code-box">
          <span class="code-label muted">邀请码</span>
          <span class="code-value num">{{ info.code }}</span>
        </div>
      </div>

      <div v-if="formError" class="alert-error">{{ formError }}</div>

      <!-- 预置账号：一键接受 -->
      <div v-if="info.preset" class="preset-card">
        <p class="preset-title">这份邀请已经为你准备好了账号</p>
        <p class="preset-line">
          用户名：<b class="num">{{ info.preset_username }}</b>
        </p>
        <p class="preset-line">
          昵称：<b>{{ info.preset_nickname }}</b>
        </p>
        <p class="preset-tip muted">密码请向发送邀请的人索取，接受邀请后直接登录即可。</p>
      </div>

      <!-- 自填账号 -->
      <div v-else class="fields">
        <div class="field">
          <label class="field-label">用户名<span class="req">*</span></label>
          <input v-model="form.username" class="input" placeholder="3-20 位字母、数字或下划线" maxlength="20" />
        </div>
        <div class="field">
          <label class="field-label">昵称<span class="req">*</span></label>
          <input v-model="form.nickname" class="input" placeholder="展示在社区里的名字" maxlength="30" />
        </div>
        <div class="field">
          <label class="field-label">密码<span class="req">*</span></label>
          <input v-model="form.password" class="input" type="password" placeholder="6-64 位" maxlength="64" />
        </div>
        <div class="field">
          <label class="field-label">确认密码<span class="req">*</span></label>
          <input v-model="form.password2" class="input" type="password" placeholder="再输入一次" maxlength="64" />
        </div>
      </div>

      <button class="submit press" type="button" :disabled="!canSubmit || submitting" @click="accept">
        {{ submitting ? '处理中…' : '接受邀请并加入' }}
      </button>

      <p class="foot-tip muted">
        凭邀请码加入无需审核，直接成为社区成员。
      </p>
    </div>
  </div>
</template>

<style scoped>
.invite-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.skel-wrap {
  padding: 16px;
}

.invite-body {
  padding: 14px 16px 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.invite-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 18px 16px 16px;
  box-shadow: var(--shadow);
}

.card-kicker {
  font-size: 11px;
  letter-spacing: 0.22em;
  color: var(--text-3);
  text-transform: uppercase;
  margin-bottom: 12px;
}

.inviter {
  display: flex;
  align-items: center;
  gap: 11px;
}

.iv-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.iv-fallback {
  background: var(--brand);
  color: var(--on-brand);
  font-weight: 700;
  font-size: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.iv-name {
  font-size: 15.5px;
  font-weight: 700;
}

.iv-sub {
  font-size: 12px;
  margin-top: 2px;
}

.code-box {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--border-strong);
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.code-label {
  font-size: 12px;
}

.code-value {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.14em;
}

.preset-card {
  background: var(--bg-soft);
  border-radius: var(--radius);
  padding: 14px;
}

.preset-title {
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 8px;
}

.preset-line {
  font-size: 13.5px;
  line-height: 1.9;
}

.preset-tip {
  margin-top: 8px;
  font-size: 11.5px;
  line-height: 1.7;
}

.fields {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field-label {
  display: block;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
  margin-bottom: 6px;
}

.req {
  color: var(--danger);
  margin-left: 3px;
}

.input {
  width: 100%;
  height: 44px;
  padding: 0 13px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  color: var(--text);
  font-size: 14.5px;
  font-family: inherit;
  outline: none;
}

.input::placeholder {
  color: var(--text-3);
}

.input:focus {
  border-color: var(--border-strong);
}

.alert-error {
  background: var(--danger-bg);
  color: var(--danger);
  border-radius: 10px;
  padding: 10px 13px;
  font-size: 13px;
  line-height: 1.7;
}

.submit {
  height: 46px;
  border: none;
  border-radius: 12px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 15px;
  font-weight: 700;
}

.submit:disabled {
  opacity: 0.5;
}

.foot-tip {
  font-size: 11.5px;
  text-align: center;
  padding-bottom: 6px;
}

/* 状态页 */
.state-wrap {
  text-align: center;
  padding: 70px 26px 0;
}

.state-mark {
  display: block;
  font-size: 30px;
  color: var(--text-3);
  margin-bottom: 12px;
}

.done-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 62px;
  height: 62px;
  border-radius: 50%;
  background: var(--success-bg);
  color: var(--success);
  margin-bottom: 16px;
}

.state-title {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 8px;
  line-height: 1.6;
}

.state-btn {
  margin-top: 20px;
  border-color: var(--border-strong);
  color: var(--text);
  padding: 9px 26px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  background: transparent;
}

.state-btn.solid {
  background: var(--brand);
  border: none;
  color: var(--on-brand);
}
</style>
