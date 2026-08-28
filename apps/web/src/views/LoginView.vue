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
    router.push((route.query.redirect as string) || `/user/${auth.user?.username}`)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="container narrow">
    <div class="card">
      <h1 class="page-title">成员登录</h1>
      <p class="muted" style="margin-bottom: 20px">
        CCS 采用邀请制，只有申请通过审核或被邀请的成员才能登录。
      </p>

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
        <button class="btn btn-primary" style="width: 100%" :disabled="loading">
          {{ loading ? '登录中…' : '登 录' }}
        </button>
      </form>

      <p class="muted" style="margin-top: 16px; text-align: center">
        还不是成员？
        <router-link to="/apply">加入 CCS</router-link>
      </p>
    </div>
  </div>
</template>

<style scoped>
.narrow {
  max-width: 420px;
}
</style>
