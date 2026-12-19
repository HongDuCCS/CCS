<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

// 只接受站内绝对路径，拒绝协议相对地址（//）与反斜杠，避免跳转到站外
function safeRedirect(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return null
  if (!raw.startsWith('/') || raw.startsWith('//')) return null
  if (raw.includes('\\') || /%5c/i.test(raw)) return null
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null
  return raw
}

async function submit() {
  error.value = ''
  if (!username.value.trim() || !password.value) {
    error.value = '请输入用户名和密码'
    return
  }
  loading.value = true
  try {
    await auth.login(username.value.trim(), password.value)
    // 默认进入个人资料页；有来源跳转时优先跟随
    router.push(safeRedirect(route.query.redirect) || `/user/${auth.user?.username}`)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="container login-page">
    <header class="login-head">
      <span class="kicker">/// MEMBER LOGIN</span>
      <h1 class="login-title">
        <span class="prompt">></span>
        成员登录
      </h1>
      <p class="login-sub">CCS 采用邀请制，只有申请通过审核或被邀请的成员才能登录。</p>
    </header>

    <div class="login-body">
      <div v-if="error" class="alert alert-error">{{ error }}</div>

      <form @submit.prevent="submit">
        <div class="form-item">
          <label>用户名</label>
          <input v-model="username" class="input" placeholder="你的用户名" autocomplete="username" />
        </div>
        <div class="form-item">
          <label>密码</label>
          <input
            v-model="password"
            class="input"
            type="password"
            placeholder="你的密码"
            autocomplete="current-password"
          />
        </div>
        <button class="login-submit" :disabled="loading">
          {{ loading ? '登录中…' : '登 录' }}
        </button>
      </form>

      <p class="login-alt">
        还不是成员？
        <router-link to="/apply">加入 CCS -></router-link>
      </p>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  max-width: 760px;
  padding-top: 14px;
}

.login-head {
  padding-bottom: 28px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 36px;
}

.kicker {
  display: block;
  margin-bottom: 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--accent);
}

.login-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 44px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--text);
  margin-bottom: 16px;
}

.login-title .prompt {
  font-family: var(--font-mono);
  font-size: 30px;
  font-weight: 700;
  color: var(--accent);
}

.login-sub {
  max-width: 56ch;
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-2);
}

.login-body {
  max-width: 420px;
}

.login-body label {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.login-submit {
  width: 100%;
  margin-top: 8px;
  padding: 12px 16px;
  border: 1px solid var(--accent);
  background: transparent;
  color: var(--accent);
  border-radius: 0;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.14em;
  cursor: pointer;
}

.login-submit:hover:not(:disabled) {
  background: var(--accent);
  color: var(--btn-text);
}

.login-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.login-alt {
  margin-top: 20px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--text-3);
}

.login-alt a {
  color: var(--accent);
  font-weight: 700;
}
</style>
