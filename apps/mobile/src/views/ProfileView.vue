<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { avatarSrc } from '@/utils/format'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const router = useRouter()
const auth = useAuthStore()
</script>

<template>
  <div class="page profile-page">
    <PageBar title="我的" :back="false">
      <template #right>
        <button
          class="gear-btn press"
          type="button"
          aria-label="设置"
          @click="router.push('/settings')"
        >
          <Icon name="settings" :size="19" />
        </button>
      </template>
    </PageBar>

    <!-- ── 未登录：登录引导 ── -->
    <div v-if="!auth.isLoggedIn" class="guest-wrap">
      <div class="guest-mark">洪</div>
      <h1 class="guest-title">洪都共创空间</h1>
      <p class="guest-slogan muted">以技术会友，以共创致远</p>
      <van-button type="primary" block class="guest-login-btn" to="/login">
        登录
      </van-button>
      <p class="guest-note muted">登录后可参与评论、写文章、接收消息通知</p>
      <div class="guest-alt">
        <router-link class="guest-alt-btn press" to="/apply">申请加入</router-link>
        <router-link class="guest-alt-btn press" to="/login">我有邀请码</router-link>
      </div>
    </div>

    <!-- ── 已登录：个人信息 ── -->
    <div v-else class="me-wrap">
      <div class="me-card">
        <img
          v-if="avatarSrc(auth.user?.avatar)"
          :src="auth.user!.avatar!"
          class="me-avatar"
          alt=""
        />
        <span v-else class="me-avatar me-fallback">{{ (auth.user?.nickname ?? '我').slice(0, 1) }}</span>

        <div class="me-line">
          <h1 class="me-name">{{ auth.user?.nickname }}</h1>
          <span v-if="auth.isAdmin" class="role-admin">管理员</span>
        </div>
        <p class="me-username muted">@{{ auth.user?.username }}</p>
        <p class="me-sign">{{ auth.user?.signature || '这个人很懒，还没有签名' }}</p>
      </div>

      <div class="me-links">
        <router-link to="/write" class="me-link press">
          <Icon name="edit" :size="16" class="ml-ic" />
          <span class="ml-label">写文章</span>
          <Icon name="chevronRight" :size="14" class="ml-arrow" />
        </router-link>
        <router-link to="/my-articles" class="me-link press">
          <Icon name="fileText" :size="16" class="ml-ic" />
          <span class="ml-label">我的文章</span>
          <Icon name="chevronRight" :size="14" class="ml-arrow" />
        </router-link>
        <router-link :to="`/user/${auth.user?.username}`" class="me-link press">
          <Icon name="user" :size="16" class="ml-ic" />
          <span class="ml-label">我的主页</span>
          <Icon name="chevronRight" :size="14" class="ml-arrow" />
        </router-link>
        <router-link to="/docs?mine=1" class="me-link press">
          <Icon name="book" :size="16" class="ml-ic" />
          <span class="ml-label">我的文档</span>
          <Icon name="chevronRight" :size="14" class="ml-arrow" />
        </router-link>
        <router-link to="/messages" class="me-link press">
          <Icon name="bell" :size="16" class="ml-ic" />
          <span class="ml-label">消息通知</span>
          <Icon name="chevronRight" :size="14" class="ml-arrow" />
        </router-link>
        <router-link v-if="auth.isAdmin" to="/admin" class="me-link press">
          <Icon name="settings" :size="16" class="ml-ic" />
          <span class="ml-label">管理后台</span>
          <Icon name="chevronRight" :size="14" class="ml-arrow" />
        </router-link>
      </div>

      <div class="me-extra">
        <div class="extra-row">
          <span class="extra-label muted">身份</span>
          <span class="extra-value">{{ auth.isAdmin ? '管理员 · 拥有内容管理权限' : '社区成员' }}</span>
        </div>
      </div>

      <p class="profile-foot muted">写作与后台管理请在桌面网页版使用</p>
    </div>
  </div>
</template>

<style scoped>
.profile-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.gear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text);
}

/* 未登录 */
.guest-wrap {
  text-align: center;
  padding: 64px 28px 0;
  max-width: 420px;
  margin: 0 auto;
}

.guest-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  border-radius: 18px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 26px;
  font-weight: 800;
  margin-bottom: 20px;
  box-shadow: var(--shadow);
}

.guest-title {
  font-size: 21px;
  font-weight: 800;
  letter-spacing: 0.06em;
}

.guest-slogan {
  margin-top: 8px;
  font-size: 12px;
  letter-spacing: 0.08em;
}

.guest-login-btn {
  margin-top: 32px;
  height: 44px;
  font-size: 15px;
  font-weight: 700;
  border-radius: 12px;
}

.guest-note {
  margin-top: 16px;
  font-size: 12px;
}

.guest-alt {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}

.guest-alt-btn {
  flex: 1;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 600;
}

.guest-alt-btn:hover {
  text-decoration: none;
}

/* 已登录 */
.me-wrap {
  max-width: 480px;
  margin: 0 auto;
  padding: 0 20px;
}

.me-card {
  text-align: center;
  padding: 30px 12px 22px;
  border-bottom: 1px solid var(--border);
}

.me-avatar {
  width: 78px;
  height: 78px;
  border-radius: 50%;
  object-fit: cover;
  margin: 0 auto 14px;
  border: 2px solid var(--card);
  box-shadow: 0 0 0 1px var(--border);
}

.me-fallback {
  background: var(--bg-soft);
  color: var(--text-2);
  font-weight: 700;
  font-size: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.me-line {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
}

.me-name {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.02em;
  line-height: 1.4;
}

.me-username {
  margin-top: 3px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.me-sign {
  margin-top: 12px;
  font-size: 14px;
  color: var(--text-2);
  line-height: 1.7;
  max-width: 320px;
  margin-left: auto;
  margin-right: auto;
  word-break: break-word;
}

.me-extra {
  padding: 16px 4px;
}

/* 内容入口 */
.me-links {
  margin-top: 18px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}

.me-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 15px 16px;
  color: var(--text);
  border-bottom: 1px solid var(--border);
}

.me-link:last-child {
  border-bottom: none;
}

.me-link:hover {
  text-decoration: none;
}

.ml-ic {
  color: var(--text-2);
  flex-shrink: 0;
}

.ml-label {
  flex: 1;
  font-size: 14.5px;
}

.ml-arrow {
  color: var(--text-3);
  flex-shrink: 0;
}

.extra-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}

.extra-row:last-child {
  border-bottom: none;
}

.extra-label {
  font-size: 13px;
  letter-spacing: 0.06em;
}

.extra-value {
  font-size: 13.5px;
  font-weight: 600;
}

.profile-foot {
  text-align: center;
  font-size: 11.5px;
  margin-top: 30px;
  letter-spacing: 0.04em;
}
</style>
