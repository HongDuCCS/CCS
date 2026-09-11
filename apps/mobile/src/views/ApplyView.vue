<script setup lang="ts">
// 申请加入：填写资料 → 提交申请等待管理员审核（凭邀请码可直接注册，见 /invite/:code）
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import { showFailToast, showSuccessToast } from 'vant'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const router = useRouter()

const form = reactive({
  username: '',
  nickname: '',
  password: '',
  password2: '',
  contact: '',
  intro: '',
  fields: '',
  reason: '',
})

const submitting = ref(false)
const done = ref(false)
const error = ref('')

const canSubmit = computed(
  () => form.username.trim() && form.nickname.trim() && form.password.length >= 6 && !submitting.value,
)

async function submit() {
  error.value = ''
  const username = form.username.trim().toLowerCase()
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    error.value = '用户名需为 3-20 位字母、数字或下划线'
    return
  }
  if (!form.nickname.trim()) {
    error.value = '昵称不能为空'
    return
  }
  if (form.password.length < 6 || form.password.length > 64) {
    error.value = '密码长度需为 6-64 位'
    return
  }
  if (form.password !== form.password2) {
    error.value = '两次输入的密码不一致'
    return
  }
  if (form.reason.length > 1000) {
    error.value = '申请理由过长'
    return
  }

  submitting.value = true
  try {
    const res = await api.post<{ ok: boolean; message?: string }>('/api/auth/apply', {
      username,
      nickname: form.nickname.trim(),
      password: form.password,
      contact: form.contact.trim(),
      intro: form.intro.trim(),
      fields: form.fields.trim(),
      reason: form.reason.trim(),
    })
    done.value = true
    showSuccessToast(res.message || '申请已提交')
  } catch (e) {
    error.value = (e as Error).message || '提交失败'
  } finally {
    submitting.value = false
  }
}

function goLogin() {
  router.replace('/login')
}
</script>

<template>
  <div class="page apply-page">
    <PageBar title="申请加入" />

    <!-- 提交成功 -->
    <div v-if="done" key="done" class="done-wrap">
      <span class="done-mark"><Icon name="check" :size="30" /></span>
      <h1 class="done-title">申请已提交</h1>
      <p class="done-text muted">
        管理员会尽快审核你的申请，通过后即可用刚才的用户名和密码登录。<br />
        也可以去消息里等通知。
      </p>
      <button class="done-btn press" type="button" @click="goLogin">去登录</button>
    </div>

    <!-- 表单 -->
    <div v-if="!done" key="form" class="apply-body">
      <div class="intro-card">
        <p class="intro-title">加入洪都共创空间</p>
        <p class="intro-text muted">
          这里是一群高中生折腾计算机科学的地方。填一份简单的申请，管理员审核通过后你就能发帖、写文章、参与共创了。
        </p>
        <router-link class="intro-link press" to="/login">
          已经有账号？去登录
        </router-link>
      </div>

      <div v-if="error" class="alert-error">{{ error }}</div>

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

      <div class="field">
        <label class="field-label">联系方式<span class="muted">（选填）</span></label>
        <input v-model="form.contact" class="input" placeholder="QQ / 微信 / 邮箱，方便管理员联系你" maxlength="100" />
      </div>

      <div class="field">
        <label class="field-label">一句话介绍自己<span class="muted">（选填）</span></label>
        <input v-model="form.intro" class="input" placeholder="比如：高二，喜欢写前端" maxlength="100" />
      </div>

      <div class="field">
        <label class="field-label">擅长 / 感兴趣的领域<span class="muted">（选填）</span></label>
        <input v-model="form.fields" class="input" placeholder="比如：前端、算法、设计，用顿号分隔" maxlength="100" />
      </div>

      <div class="field">
        <label class="field-label">想加入的理由<span class="muted">（选填）</span></label>
        <textarea
          v-model="form.reason"
          class="textarea"
          rows="4"
          maxlength="1000"
          placeholder="想在这里做什么、想学什么，都可以写写"
        ></textarea>
      </div>

      <button class="submit press" type="button" :disabled="!canSubmit" @click="submit">
        {{ submitting ? '提交中…' : '提交申请' }}
      </button>

      <p class="foot-tip muted">
        有邀请码？<router-link to="/login" class="foot-link">在登录页点「我有邀请码」</router-link>，凭码可以直接注册，无需等待审核。
      </p>
    </div>
  </div>
</template>

<style scoped>
.apply-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.apply-body {
  padding: 14px 16px 0;
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.intro-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px;
  box-shadow: var(--shadow);
}

.intro-title {
  font-size: 17px;
  font-weight: 800;
  margin-bottom: 7px;
}

.intro-text {
  font-size: 13px;
  line-height: 1.8;
}

.intro-link {
  display: inline-block;
  margin-top: 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--brand);
}

.alert-error {
  background: var(--danger-bg);
  color: var(--danger);
  border-radius: 10px;
  padding: 10px 13px;
  font-size: 13px;
  line-height: 1.7;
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

.input,
.textarea {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  color: var(--text);
  font-size: 14.5px;
  font-family: inherit;
  outline: none;
  padding: 0 13px;
}

.input {
  height: 44px;
}

.textarea {
  padding: 11px 13px;
  line-height: 1.7;
  resize: none;
}

.input::placeholder,
.textarea::placeholder {
  color: var(--text-3);
}

.input:focus,
.textarea:focus {
  border-color: var(--border-strong);
}

.submit {
  margin-top: 4px;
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
  line-height: 1.8;
  text-align: center;
  padding: 4px 0 8px;
}

.foot-link {
  color: var(--brand);
}

/* 成功态 */
.done-wrap {
  text-align: center;
  padding: 64px 26px 0;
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
  margin-bottom: 18px;
}

.done-title {
  font-size: 20px;
  font-weight: 800;
  margin-bottom: 10px;
}

.done-text {
  font-size: 13px;
  line-height: 1.9;
}

.done-btn {
  margin-top: 26px;
  height: 44px;
  padding: 0 40px;
  border: none;
  border-radius: 12px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 15px;
  font-weight: 700;
}
</style>
