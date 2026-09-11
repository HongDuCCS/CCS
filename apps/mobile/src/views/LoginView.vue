<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { showSuccessToast, showFailToast } from 'vant'
import PageBar from '@/components/PageBar.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const form = reactive({ username: '', password: '' })
const submitting = ref(false)

async function onSubmit() {
  if (!form.username.trim() || !form.password) {
    showFailToast('请输入用户名和密码')
    return
  }
  submitting.value = true
  try {
    await auth.login(form.username.trim(), form.password)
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

      <p class="login-foot muted">还不是成员？请移步桌面网页版「申请加入」</p>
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
  margin-top: 34px;
  font-size: 12px;
  line-height: 1.9;
}
</style>
