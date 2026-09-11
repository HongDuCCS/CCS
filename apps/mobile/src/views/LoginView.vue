<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { persistCookies } from '@/plugins/cookieSync'
import { showSuccessToast, showFailToast } from 'vant'
import PageBar from '@/components/PageBar.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const form = reactive({ username: localStorage.getItem('ccs-last-username') ?? '', password: '' })
const submitting = ref(false)

// 邀请码入口（登录页直接输入邀请码即可进入邀请函页）
const inviteOpen = ref(false)
const inviteCode = ref('')

function goInvite() {
  const code = inviteCode.value.trim().toUpperCase()
  if (!code) {
    showFailToast('请输入邀请码')
    return
  }
  router.push(`/invite/${encodeURIComponent(code)}`)
}

async function onSubmit() {
  if (!form.username.trim() || !form.password) {
    showFailToast('请输入用户名和密码')
    return
  }
  submitting.value = true
  try {
    await auth.login(form.username.trim(), form.password)
    // 记住用户名（密码不落本地），并把会话 cookie 落盘，避免 App 重开掉登录
    localStorage.setItem('ccs-last-username', form.username.trim())
    void persistCookies()
    showSuccessToast(`欢迎回来，${auth.user?.nickname ?? ''}`)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    router.replace(redirect)
  } catch (e) {
    showFailToast((e as Error).message || '登录失败')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="page login-page">
    <PageBar title="登录" />

    <div class="login-body">
      <div class="login-brand">
        <div class="login-logo">洪都</div>
        <h1 class="login-title">欢迎回来</h1>
        <p class="login-slogan">HONGDU CO-CREATE SPACE · 登录后继续阅读与评论</p>
      </div>

      <van-form class="login-form" @submit="onSubmit">
        <div class="field-block">
          <label class="field-label" for="f-username">用户名</label>
          <input
            id="f-username"
            v-model="form.username"
            class="field-input"
            type="text"
            autocomplete="username"
            placeholder="你的用户名"
          />
        </div>
        <div class="field-block">
          <label class="field-label" for="f-password">密码</label>
          <input
            id="f-password"
            v-model="form.password"
            class="field-input"
            type="password"
            autocomplete="current-password"
            placeholder="••••••••"
          />
        </div>

        <button class="login-btn press" type="submit" :disabled="submitting">
          {{ submitting ? '登入中…' : '登 录' }}
        </button>
      </van-form>

      <div class="login-alt">
        <button class="alt-btn press" type="button" @click="router.push('/apply')">申请加入</button>
        <button class="alt-btn press" type="button" @click="inviteOpen = !inviteOpen">我有邀请码</button>
      </div>

      <div v-if="inviteOpen" class="invite-row">
        <input
          v-model="inviteCode"
          class="invite-input num"
          placeholder="输入邀请码，如 CCS2026"
          maxlength="20"
          @keyup.enter="goInvite"
        />
        <button class="invite-go press" type="button" @click="goInvite">进入</button>
      </div>

      <p class="login-foot muted">凭邀请码加入无需审核，直接成为社区成员</p>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.login-body {
  padding: 44px 30px 30px;
  max-width: 420px;
  margin: 0 auto;
}

.login-brand {
  text-align: center;
  margin-bottom: 40px;
}

.login-logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-indent: 0.06em;
  border-radius: 14px;
  margin-bottom: 20px;
}

.login-title {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--text);
}

.login-slogan {
  margin-top: 8px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--text-3);
}

/* 下框线式输入 */
.login-form {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.field-block {
  display: flex;
  flex-direction: column;
}

.field-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
  margin-bottom: 6px;
}

.field-input {
  border: none;
  border-bottom: 1px solid var(--border-strong);
  background: transparent;
  height: 44px;
  font-size: 16px;
  letter-spacing: 0.02em;
  color: var(--text);
  outline: none;
  padding: 0 2px;
}

.field-input::placeholder {
  color: var(--text-3);
}

.field-input:focus {
  border-bottom-color: var(--text);
}

.login-btn {
  margin-top: 10px;
  height: 46px;
  border: none;
  border-radius: 12px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-indent: 0.08em;
}

.login-btn:disabled {
  opacity: 0.6;
}

.login-foot {
  text-align: center;
  margin-top: 20px;
  font-size: 12px;
  line-height: 1.9;
}

/* 申请加入 / 邀请码 */
.login-alt {
  display: flex;
  gap: 10px;
  margin-top: 22px;
}

.alt-btn {
  flex: 1;
  height: 42px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: transparent;
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
}

.invite-row {
  display: flex;
  gap: 10px;
  margin-top: 12px;
}

.invite-input {
  flex: 1;
  min-width: 0;
  height: 42px;
  padding: 0 13px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  color: var(--text);
  font-size: 14.5px;
  letter-spacing: 0.08em;
  font-family: inherit;
  outline: none;
}

.invite-input:focus {
  border-color: var(--border-strong);
}

.invite-go {
  flex-shrink: 0;
  padding: 0 20px;
  height: 42px;
  border: none;
  border-radius: 12px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 14px;
  font-weight: 700;
}
</style>
