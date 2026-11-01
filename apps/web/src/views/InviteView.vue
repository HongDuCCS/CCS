<script setup lang="ts">
// 邀请函页：展示邀请码的公开页面，供转发给被邀请人
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/api'
import Icon from '@/components/Icon.vue'
import { generateAvatar } from '@/utils/avatar'

interface InviteInfo {
  code: string
  preset: boolean
  preset_username: string | null
  preset_nickname: string | null
  inviter_name: string
  inviter_avatar: string | null
  created_at: string | null
}

const route = useRoute()
const info = ref<InviteInfo | null>(null)
const loading = ref(true)
const error = ref('')
const copied = ref(false)
const copyError = ref(false)

const code = computed(() => String(route.params.code ?? '').toUpperCase())

const applyUrl = computed(() => `/apply?code=${encodeURIComponent(code.value)}`)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<InviteInfo>(`/api/invites/${encodeURIComponent(code.value)}`)
    info.value = data
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

async function copyCode() {
  copied.value = false
  copyError.value = false
  try {
    await navigator.clipboard.writeText(code.value)
    copied.value = true
  } catch {
    copyError.value = true
  }
  setTimeout(() => {
    copied.value = false
    copyError.value = false
  }, 2000)
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
}

onMounted(load)
</script>

<template>
  <div class="container">
    <!-- 加载中 -->
    <div v-if="loading" class="loading"><span class="spinner"></span></div>

    <!-- 失效 -->
    <div v-else-if="error" class="invite-invalid">
      <div class="card invite-invalid-card">
        <span class="invite-invalid-icon"><Icon name="x" :size="30" /></span>
        <h1>这份邀请暂时用不了</h1>
        <p class="muted">{{ error }}</p>
        <router-link to="/" class="btn btn-primary">返回首页</router-link>
      </div>
    </div>

    <!-- 邀请函 -->
    <div v-else-if="info" class="invite-wrap">
      <div class="card invite-card">
        <!-- 顶部饰条 -->
        <div class="invite-accent"></div>

        <div class="invite-head">
          <p class="invite-kicker">INVITATION · 邀请函</p>
          <p v-if="info.created_at" class="invite-kicker-date">{{ fmtDate(info.created_at) }}</p>
        </div>

        <!-- 社区名 -->
        <h1 class="invite-title">洪都共创空间</h1>
        <p class="invite-subtitle">HONGDU CO-CREATE SPACE · CCS</p>

        <!-- 正文 -->
        <div class="invite-body">
          <p class="invite-salute">
            诚挚邀请你加入
            <strong>洪都共创空间</strong>
          </p>
          <p class="invite-text">
            以技术会友，以共创致远。这里是一群热爱计算机科学的高中生组成的互助社区——
            交流技术、分享项目、共同成长。
          </p>

          <!-- 发送人 -->
          <div class="invite-from">
            <img
              :src="info.inviter_avatar || generateAvatar(info.inviter_name)"
              class="invite-avatar"
              alt=""
              loading="lazy"
              decoding="async"
            />
            <span>
              邀请人：
              <strong>{{ info.inviter_name }}</strong>
            </span>
          </div>
        </div>

        <!-- 邀请码展示 -->
        <div class="invite-code-box">
          <p class="invite-code-label">你的专属邀请码</p>
          <div class="invite-code-value" @click="copyCode">
            {{ info.code }}
            <button class="invite-copy" type="button" :title="copied ? '已复制' : '点击复制'" @click.stop="copyCode">
              <Icon :name="copied ? 'check' : 'copy'" :size="16" />
            </button>
          </div>
          <p v-if="copied" class="invite-copy-tip">已复制到剪贴板 ✓</p>
          <p v-else-if="copyError" class="invite-copy-tip">复制失败，请长按邀请码手动复制</p>
          <p v-else class="invite-copy-hint">点击邀请码可复制</p>
        </div>

        <!-- 预置账号提示 -->
        <div v-if="info.preset" class="invite-preset">
          已为你预留账号：
          <strong>{{ info.preset_nickname }}</strong>
          <span class="mono muted">@{{ info.preset_username }}</span>
          （注册时无需再填写账号信息）
        </div>

        <!-- 操作 -->
        <div class="invite-actions">
          <router-link :to="applyUrl" class="btn btn-primary invite-accept">
            接受邀请，加入 CCS
            <Icon name="arrowRight" :size="15" />
          </router-link>
          <p class="invite-note">
            接受后使用邀请码即可快速注册，无需等待审核。
            <router-link to="/about" class="muted-link">了解更多 →</router-link>
          </p>
        </div>
      </div>

      <!-- 底部 -->
      <p class="invite-footer muted">
        本邀请函由 CCS 社区成员发出 · 洪都共创空间
      </p>
    </div>
  </div>
</template>

<style scoped>
.container {
  max-width: 640px;
}

/* ── 失效卡片 ── */
.invite-invalid {
  padding: 60px 0 40px;
}

.invite-invalid-card {
  padding: 48px 40px;
  text-align: center;
}

.invite-invalid-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 66px;
  height: 66px;
  border-radius: 50%;
  background: var(--danger-bg);
  color: var(--danger);
  margin-bottom: 18px;
}

.invite-invalid-card h1 {
  font-size: 20px;
  font-weight: 800;
  margin-bottom: 10px;
}

.invite-invalid-card .btn {
  margin-top: 18px;
}

/* ── 邀请函主体 ── */
.invite-wrap {
  padding: 44px 0 36px;
}

.invite-card {
  position: relative;
  padding: 0;
  overflow: hidden;
  text-align: center;
}

/* 顶部渐变饰条 */
.invite-accent {
  height: 8px;
  background: linear-gradient(90deg, var(--navy), var(--brand), var(--navy));
}

.invite-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 26px 34px 0;
}

.invite-kicker,
.invite-kicker-date {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 2px;
  color: var(--text-3);
}

.invite-title {
  margin: 18px 0 6px;
  font-size: 34px;
  font-weight: 900;
  letter-spacing: 6px;
  background: linear-gradient(120deg, var(--navy-light), var(--brand));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.invite-subtitle {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 3px;
  color: var(--text-3);
  margin-bottom: 22px;
}

.invite-body {
  padding: 0 40px;
}

.invite-salute {
  font-size: 19px;
  font-weight: 700;
  margin-bottom: 12px;
  color: var(--text);
}

.invite-salute strong {
  color: var(--brand);
}

.invite-text {
  font-size: 14px;
  line-height: 1.9;
  color: var(--text-2);
  margin-bottom: 18px;
}

.invite-from {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 6px 18px 6px 6px;
  font-size: 13.5px;
  color: var(--text-2);
}

.invite-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--card);
  box-shadow: 0 0 0 1px var(--border);
}

.invite-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* 邀请码展示 */
.invite-code-box {
  margin: 26px 40px 0;
  padding: 22px 20px;
  border: 1.5px dashed var(--brand);
  border-radius: 14px;
  background: var(--brand-light);
}

.invite-code-label {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 1.5px;
  color: var(--text-2);
  margin-bottom: 10px;
}

.invite-code-value {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 34px;
  font-weight: 900;
  letter-spacing: 6px;
  color: var(--brand);
  font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace;
  cursor: pointer;
  user-select: all;
}

.invite-copy {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-2);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s;
}

.invite-copy:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.invite-copy-tip {
  margin-top: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--success);
}

.invite-copy-hint {
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--text-3);
}

/* 预置账号提示 */
.invite-preset {
  margin: 16px 40px 0;
  font-size: 13px;
  color: var(--text-2);
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 16px;
}

.invite-preset strong {
  color: var(--text);
}

/* 操作区 */
.invite-actions {
  padding: 28px 40px 34px;
}

.invite-accept {
  padding: 12px 34px;
  font-size: 15px;
  width: 100%;
}

.invite-note {
  margin-top: 14px;
  font-size: 12.5px;
  color: var(--text-3);
}

.muted-link {
  color: var(--text-3);
}

.muted-link:hover {
  color: var(--brand);
}

.invite-footer {
  text-align: center;
  font-size: 12px;
  margin-top: 18px;
  letter-spacing: 1px;
}

/* ── 统一风格 ── */
.invite-card {
  border: 1px solid var(--border);
  border-radius: 0;
  box-shadow: none;
}

.invite-accent {
  height: 2px;
  background: var(--accent);
}

.invite-head {
  padding-top: 22px;
}

.invite-kicker,
.invite-kicker-date {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: var(--text-3);
}

.invite-title {
  margin: 18px 0 8px;
  font-size: 44px;
  font-weight: 900;
  letter-spacing: 0.02em;
  color: var(--text);
  background: none;
  -webkit-background-clip: initial;
  background-clip: initial;
}

.invite-subtitle {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.2em;
  color: var(--text-3);
}

.invite-avatar {
  width: 36px;
  height: 36px;
  border-radius: 0;
  border: none;
  object-fit: cover;
}

.invite-code-box {
  margin: 26px 40px 0;
  padding: 18px 0;
  border: none;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  border-radius: 0;
  background: transparent;
}

.invite-code-label {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--text-3);
}

.invite-code-value {
  font-family: var(--font-mono);
  font-size: 32px;
  font-weight: 900;
  letter-spacing: 0.18em;
  color: var(--accent);
}

.invite-copy {
  border-radius: 0;
  background: transparent;
}

.invite-copy:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.invite-copy-hint,
.invite-copy-tip {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.06em;
}

.invite-preset {
  margin: 16px 40px 0;
  background: transparent;
  border: none;
  border-left: 2px solid var(--accent);
  border-radius: 0;
  padding: 8px 0 8px 12px;
}

.invite-accept {
  border-radius: 0;
  background: transparent;
  border: 1px solid var(--accent);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.1em;
}

.invite-accept:hover {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--btn-text);
}

.invite-invalid-card {
  border-radius: 0;
  box-shadow: none;
  border: 1px solid var(--border);
}

</style>
