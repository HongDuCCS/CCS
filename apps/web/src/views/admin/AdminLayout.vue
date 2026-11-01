<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'
import { generateAvatar } from '@/utils/avatar'

const auth = useAuthStore()
const route = useRoute()

const menus = computed(() => {
  // 管理后台仅管理员可见；文章管理与账号设置已独立为单独页面
  return [
    { to: '/admin/dashboard', label: '仪表盘', icon: 'dashboard' },
    { to: '/admin/articles', label: '全部文章', icon: 'fileText' },
    { to: '/admin/applications', label: '申请审核', icon: 'clipboard' },
    { to: '/admin/invites', label: '邀请码', icon: 'pin' },
    { to: '/admin/users', label: '成员管理', icon: 'users' },
    { to: '/admin/docs', label: '全部文档', icon: 'fileText' },
  ]
})

const pageTitle = computed(
  () => menus.value.find((m) => route.path.startsWith(m.to))?.label ?? '管理后台',
)
</script>

<template>
  <div class="container admin-layout">
    <aside class="sidebar card">
      <div class="side-user">
        <img
          :src="auth.user?.avatar || generateAvatar(auth.user?.username ?? 'ccs')"
          class="avatar"
          alt=""
          loading="lazy"
          decoding="async"
        />
        <div>
          <div class="side-name">{{ auth.user?.nickname }}</div>
          <div class="side-role">
            <span v-if="auth.isAdmin" class="badge badge-blue">管理员</span>
            <span v-else class="badge badge-gray">成员</span>
          </div>
        </div>
      </div>
      <nav class="side-nav">
        <router-link v-for="m in menus" :key="m.to" :to="m.to" class="side-link">
          <Icon :name="m.icon" :size="16" class="side-icon" />
          {{ m.label }}
        </router-link>
      </nav>
    </aside>

    <section class="admin-main">
      <h1 class="page-title">{{ pageTitle }}</h1>
      <router-view />
    </section>
  </div>
</template>

<style scoped>
.admin-layout {
  display: grid;
  grid-template-columns: 210px 1fr;
  gap: 22px;
  align-items: start;
}

.sidebar {
  padding: 0 20px 0 0;
  position: sticky;
  top: 78px;
  background: transparent;
  border: none;
  border-right: 1px solid var(--border);
  border-radius: 0;
  box-shadow: none;
}

.side-user {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 0 16px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.avatar {
  width: 40px;
  height: 40px;
  border-radius: 0;
  object-fit: cover;
  flex-shrink: 0;
}

.side-name {
  font-weight: 800;
  font-size: 14px;
}

.side-role {
  margin-top: 2px;
}

.side-role .badge {
  background: none;
  padding: 0;
  border-radius: 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  color: var(--accent);
}

.side-role .badge::before {
  content: '[';
}

.side-role .badge::after {
  content: ']';
}

.side-nav {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.side-link {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 0;
  border-radius: 0;
  border-bottom: 1px solid var(--border);
  color: var(--text-2);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 500;
}

.side-link:hover {
  background: transparent;
  color: var(--accent);
  text-decoration: none;
}

.side-link.router-link-exact-active {
  background: transparent;
  color: var(--accent);
  font-weight: 700;
  box-shadow: inset 2px 0 0 var(--accent);
  padding-left: 10px;
}

.side-icon {
  font-size: 15px;
}

.admin-main {
  min-width: 0;
}
</style>
