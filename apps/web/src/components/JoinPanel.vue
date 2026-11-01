<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/api'
import Icon from '@/components/Icon.vue'

type Mode = 'invite' | 'apply' | null

const route = useRoute()
const mode = ref<Mode>(null)

// 邀请码流程
const inviteCode = ref('')
const inviteStep = ref<'code' | 'form' | 'confirm'>('code')
const checkInfo = ref<{ preset: boolean; username: string | null; nickname: string | null } | null>(null)

// 账号表单（邀请码未预置时 / 申请加入共用）
const form = ref({
  username: '',
  nickname: '',
  password: '',
  password2: '',
  contact: '',
  intro: '',
  fields: '',
  reason: '',
})

const error = ref('')
const loading = ref(false)
const done = ref(false)
const invited = ref(false)

function choose(m: Exclude<Mode, null>) {
  mode.value = m
  error.value = ''
  if (m === 'invite') {
    inviteStep.value = 'code'
    checkInfo.value = null
    inviteCode.value = ''
  } else {
    form.value = { username: '', nickname: '', password: '', password2: '', contact: '', intro: '', fields: '', reason: '' }
  }
}

// 从邀请函页跳来（/apply?code=XXX）：自动进入邀请码流程并预检
onMounted(() => {
  const code = String(route.query.code ?? '').trim().toUpperCase()
  if (code) {
    choose('invite')
    inviteCode.value = code
    checkInvite()
  }
})

/** 切换到登录 tab（登录/加入合并页使用） */
function switchToLogin() {
  done.value = false
  mode.value = null
}

// ── 邀请码：第一步，预检 ──
async function checkInvite() {
  error.value = ''
  if (!inviteCode.value.trim()) {
    error.value = '请输入邀请码'
    return
  }
  loading.value = true
  try {
    const res = await api.post<{ preset: boolean; username: string | null; nickname: string | null }>(
      '/api/auth/invite/check',
      { code: inviteCode.value },
    )
    checkInfo.value = res
    inviteStep.value = res.preset ? 'confirm' : 'form'
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

// ── 邀请码：第二步，提交注册 ──
async function submitInvite() {
  error.value = ''
  if (!checkInfo.value?.preset) {
    if (!/^[a-z0-9_]{3,20}$/i.test(form.value.username.trim())) {
      error.value = '用户名需为 3-20 位字母、数字或下划线'
      return
    }
    if (!form.value.nickname.trim()) {
      error.value = '请填写昵称'
      return
    }
    if (form.value.password.length < 6) {
      error.value = '密码至少 6 位'
      return
    }
    if (form.value.password !== form.value.password2) {
      error.value = '两次输入的密码不一致'
      return
    }
  }
  loading.value = true
  try {
    const res = await api.post<{ invited?: boolean }>('/api/auth/apply', {
      inviteCode: inviteCode.value.trim().toUpperCase(),
      username: form.value.username.trim(),
      nickname: form.value.nickname.trim(),
      password: form.value.password,
    })
    invited.value = res.invited === true
    done.value = true
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

// ── 申请加入：完整申请表 ──
async function submitApply() {
  error.value = ''
  const f = form.value
  if (!/^[a-z0-9_]{3,20}$/i.test(f.username.trim())) {
    error.value = '用户名需为 3-20 位字母、数字或下划线'
    return
  }
  if (!f.nickname.trim()) {
    error.value = '请填写昵称'
    return
  }
  if (f.password.length < 6) {
    error.value = '密码至少 6 位'
    return
  }
  if (f.password !== f.password2) {
    error.value = '两次输入的密码不一致'
    return
  }
  if (!f.reason.trim()) {
    error.value = '请填写申请理由'
    return
  }
  loading.value = true
  try {
    await api.post('/api/auth/apply', {
      username: f.username.trim(),
      nickname: f.nickname.trim(),
      password: f.password,
      contact: f.contact.trim(),
      intro: f.intro.trim(),
      fields: f.fields.trim(),
      reason: f.reason.trim(),
    })
    invited.value = false
    done.value = true
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div>
    <!-- 成功页 -->
    <div v-if="done" style="text-align: center; padding: 20px 0">
      <h1 class="page-title">{{ invited ? '注册成功 🎉' : '申请已提交 🎉' }}</h1>
      <p style="margin-bottom: 20px">
        <template v-if="invited">
          你已成功加入 CCS！用你的账号密码<strong>直接登录</strong>就可以参与讨论了。
        </template>
        <template v-else>
          你的申请已进入审核队列，管理员审核通过后即可登录。<br />
          审核期间可以先去
          <router-link to="/">逛逛社区动态</router-link>。
        </template>
      </p>
      <div style="display: flex; gap: 10px; justify-content: center">
        <button v-if="invited" class="btn btn-primary" @click="switchToLogin">去登录</button>
        <router-link v-else to="/" class="btn btn-primary">返回首页</router-link>
      </div>
    </div>

    <div v-else>
      <!-- 选择加入方式 -->
      <div v-if="mode === null" class="choose-grid">
        <button class="card choose-card" @click="choose('invite')">
          <span class="choose-icon"><Icon name="pin" :size="26" /></span>
          <span class="choose-title">邀请码加入</span>
          <span class="choose-desc">有管理员发的邀请码？填码快速加入，免审核</span>
          <span class="choose-link">使用邀请码 <Icon name="arrowRight" :size="14" /></span>
        </button>
        <button class="card choose-card" @click="choose('apply')">
          <span class="choose-icon"><Icon name="edit" :size="26" /></span>
          <span class="choose-title">申请加入</span>
          <span class="choose-desc">没有邀请码？填写申请表，等待管理员审核</span>
          <span class="choose-link">填写申请表 <Icon name="arrowRight" :size="14" /></span>
        </button>
      </div>

      <!-- 邀请码加入 -->
      <div v-else-if="mode === 'invite'" class="card flow-card">
        <button class="back" @click="mode = null">← 重新选择方式</button>

        <div v-if="error" class="alert alert-error">{{ error }}</div>

        <!-- 第一步：输入邀请码 -->
        <div v-if="inviteStep === 'code'">
          <h2 class="flow-title">输入邀请码</h2>
          <p class="muted" style="margin-bottom: 16px">请向 CCS 管理员或成员索取邀请码</p>
          <input
            v-model="inviteCode"
            class="input"
            style="text-transform: uppercase; letter-spacing: 3px; font-size: 18px; text-align: center"
            placeholder="输入邀请码"
            maxlength="20"
            @keyup.enter="checkInvite"
          />
          <button class="btn btn-primary" style="width: 100%; margin-top: 14px" :disabled="loading" @click="checkInvite">
            {{ loading ? '验证中…' : '下一步' }}
          </button>
        </div>

        <!-- 第二步：未预置，补填账号信息 -->
        <div v-else-if="inviteStep === 'form'">
          <h2 class="flow-title">完善账号信息</h2>
          <p class="muted" style="margin-bottom: 16px">
            邀请码 <strong class="mono">{{ inviteCode.toUpperCase() }}</strong> 有效，请填写你的账号信息
          </p>
          <div class="form-item">
            <label>用户名 *</label>
            <input v-model="form.username" class="input" placeholder="3-20 位字母、数字或下划线，登录用" />
          </div>
          <div class="form-item">
            <label>昵称 *</label>
            <input v-model="form.nickname" class="input" placeholder="社区里大家怎么称呼你" maxlength="30" />
          </div>
          <div class="form-item">
            <label>密码 *</label>
            <input v-model="form.password" class="input" type="password" placeholder="至少 6 位" />
          </div>
          <div class="form-item">
            <label>确认密码 *</label>
            <input v-model="form.password2" class="input" type="password" placeholder="再输入一次" />
          </div>
          <button class="btn btn-primary" style="width: 100%" :disabled="loading" @click="submitInvite">
            {{ loading ? '注册中…' : '确认加入' }}
          </button>
        </div>

        <!-- 第二步：已预置，确认信息 -->
        <div v-else-if="inviteStep === 'confirm'">
          <h2 class="flow-title">确认账号信息</h2>
          <p class="muted" style="margin-bottom: 16px">
            邀请码 <strong class="mono">{{ inviteCode.toUpperCase() }}</strong> 已绑定以下账号，确认后即可加入
          </p>
          <div class="preset-box">
            <div class="preset-row">
              <span class="preset-label">昵称</span>
              <strong>{{ checkInfo?.nickname }}</strong>
            </div>
            <div class="preset-row">
              <span class="preset-label">用户名</span>
              <span class="mono">{{ checkInfo?.username }}</span>
            </div>
            <p class="muted" style="font-size: 12.5px; margin-top: 10px">
              密码由邀请方设定，请向邀请方确认登录密码
            </p>
          </div>
          <button class="btn btn-primary" style="width: 100%; margin-top: 14px" :disabled="loading" @click="submitInvite">
            {{ loading ? '注册中…' : '确认加入' }}
          </button>
        </div>
      </div>

      <!-- 申请加入 -->
      <div v-else class="card flow-card" style="max-width: 620px">
        <button class="back" @click="mode = null">← 重新选择方式</button>

        <div v-if="error" class="alert alert-error">{{ error }}</div>

        <h2 class="flow-title">填写申请表</h2>
        <p class="muted" style="margin-bottom: 16px">
          提交申请后，管理员会尽快审核。通过后将自动获得成员账号。
        </p>
        <form @submit.prevent="submitApply">
          <div class="form-item">
            <label>用户名 *</label>
            <input v-model="form.username" class="input" placeholder="3-20 位字母、数字或下划线，登录用" />
          </div>
          <div class="form-item">
            <label>昵称 *</label>
            <input v-model="form.nickname" class="input" placeholder="社区里大家怎么称呼你" maxlength="30" />
          </div>
          <div class="form-item">
            <label>密码 *</label>
            <input v-model="form.password" class="input" type="password" placeholder="至少 6 位" />
          </div>
          <div class="form-item">
            <label>确认密码 *</label>
            <input v-model="form.password2" class="input" type="password" placeholder="再输入一次" />
          </div>
          <div class="form-item">
            <label>联系方式</label>
            <input v-model="form.contact" class="input" placeholder="QQ / 微信，方便管理员联系你" />
          </div>
          <div class="form-item">
            <label>自我介绍</label>
            <textarea v-model="form.intro" class="textarea" placeholder="简单介绍一下自己，比如年级、学校" />
          </div>
          <div class="form-item">
            <label>感兴趣的方向</label>
            <input v-model="form.fields" class="input" placeholder="如：编程 / 硬件 / 网络安全 / AI / 运维" />
          </div>
          <div class="form-item">
            <label>申请理由 *</label>
            <textarea
              v-model="form.reason"
              class="textarea"
              style="min-height: 110px"
              placeholder="为什么想加入 CCS？希望在这里获得什么，又能带来什么？"
            />
          </div>
          <button class="btn btn-primary" style="width: 100%" :disabled="loading">
            {{ loading ? '提交中…' : '提交申请' }}
          </button>
        </form>
      </div>

      <!-- 底部规则 -->
      <div v-if="mode === null" class="rules">
        <div class="rule">
          <h3>我们欢迎这样的人</h3>
          <ul>
            <li>对计算机技术有真正的兴趣，愿意花时间钻研</li>
            <li>有互助精神，既愿意请教别人，也愿意帮助别人</li>
            <li>有动手的意愿，不满足于纸上谈兵</li>
          </ul>
        </div>
        <div class="rule warn">
          <h3>请止步的人</h3>
          <ul>
            <li>对技术没有兴趣，只是来"挂个名"</li>
            <li>只索取不付出，从不参与讨论或帮助他人</li>
            <li>对技术本身无感，只喜欢炫耀或装腔作势</li>
          </ul>
        </div>
        <p class="slogan">我们缺的是同路人，不缺观众。</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 选择卡片 */
.choose-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  max-width: 720px;
  margin: 0 auto;
}

.choose-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  border: 1px solid var(--border);
  background: var(--card);
  padding: 26px 24px;
  border-radius: var(--radius);
  transition: all 0.15s;
  font-family: inherit;
}

.choose-card:hover {
  border-color: var(--brand);
  transform: translateY(-2px);
  box-shadow: var(--shadow), 0 8px 24px rgba(37, 99, 235, 0.1);
}

.choose-icon {
  font-size: 28px;
}

.choose-title {
  font-size: 18px;
  font-weight: 700;
}

.choose-desc {
  color: var(--text-2);
  font-size: 13.5px;
}

.choose-link {
  color: var(--brand);
  font-size: 14px;
  font-weight: 600;
  margin-top: 8px;
}

/* 流程卡片 */
.flow-card {
  max-width: 480px;
  margin: 0 auto;
  padding: 26px 28px;
}

.back {
  border: none;
  background: none;
  color: var(--text-3);
  font-size: 13px;
  cursor: pointer;
  padding: 0;
  margin-bottom: 14px;
}

.back:hover {
  color: var(--brand);
}

.flow-title {
  font-size: 18px;
  font-weight: 700;
  margin-bottom: 6px;
}

.preset-box {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 16px 18px;
}

.preset-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 0;
  font-size: 14.5px;
}

.preset-label {
  width: 60px;
  color: var(--text-2);
  font-size: 13px;
}

/* 底部规则 */
.rules {
  max-width: 720px;
  margin: 36px auto 0;
}

.rule {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 22px;
  margin-bottom: 12px;
}

.rule h3 {
  font-size: 14.5px;
  margin-bottom: 8px;
}

.rule ul {
  padding-left: 18px;
  color: var(--text-2);
  font-size: 13.5px;
}

.rule li {
  margin: 4px 0;
}

.rule.warn {
  border-color: #fed7aa;
  background: var(--warning-bg);
}

.rule.warn h3 {
  color: var(--warning);
}

.slogan {
  font-weight: 700;
  color: var(--brand);
  text-align: center;
  margin: 18px 0 8px;
}

/* ── 首页风格统一覆盖 ── */
.choose-grid {
  max-width: 100%;
  gap: 32px;
}

.choose-card {
  border: none;
  border-top: 1px solid var(--border);
  border-radius: 0;
  box-shadow: none;
  background: transparent;
  padding: 18px 0 0;
}

.choose-card:hover {
  border-color: var(--border);
  transform: none;
  box-shadow: none;
}

.choose-card:hover .choose-title {
  color: var(--accent);
}

.choose-icon {
  display: inline-flex;
  color: var(--accent);
}

.choose-title {
  font-size: 20px;
  font-weight: 800;
  color: var(--text);
}

.choose-desc {
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--text-2);
}

.choose-link {
  margin-top: 10px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--accent);
}

.flow-card {
  max-width: 560px;
  margin: 0 auto;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
}

.back {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--text-3);
  margin-bottom: 20px;
}

.back:hover {
  color: var(--accent);
}

.flow-title {
  font-size: 28px;
  font-weight: 900;
  letter-spacing: -0.01em;
  margin-bottom: 8px;
  color: var(--text);
}

.flow-card .muted {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.04em;
  line-height: 1.7;
  color: var(--text-3);
}

.flow-card .form-item label {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
}

.btn-primary {
  border-radius: 0;
  background: transparent;
  border: 1px solid var(--accent);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.btn-primary:hover:not(:disabled) {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--btn-text);
}

.preset-box {
  background: transparent;
  border: none;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  border-radius: 0;
  padding: 16px 0;
}

.preset-row {
  font-family: var(--font-mono);
  font-size: 12px;
}

.preset-label {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  color: var(--text-3);
}

.rules {
  max-width: 100%;
  margin: 56px auto 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}

.rule {
  background: transparent;
  border: none;
  border-top: 1px solid var(--border);
  border-radius: 0;
  padding: 18px 0 0;
  margin: 0;
}

.rule h3 {
  font-size: 15px;
  font-weight: 800;
  margin-bottom: 10px;
}

.rule:not(.warn) h3 {
  color: var(--accent);
}

.rule.warn {
  background: transparent;
  border-color: var(--border);
}

.rule.warn h3 {
  color: var(--danger);
}

.rule ul {
  list-style: none;
  padding-left: 0;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--text-2);
}

.rule li {
  position: relative;
  padding-left: 18px;
}

.rule li::before {
  content: '+';
  position: absolute;
  left: 0;
  font-family: var(--font-mono);
  font-weight: 700;
  color: var(--accent);
}

.rule.warn li::before {
  content: '-';
  color: var(--danger);
}

.slogan {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--text-2);
  text-align: center;
  margin: 24px 0 0;
}

</style>
