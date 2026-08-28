<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'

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
        <img v-if="auth.user?.avatar" :src="auth.user.avatar" class="avatar" alt="" loading="lazy" decoding="async" />
        <span v-else class="avatar">{{ auth.user?.nickname?.slice(0, 1) ?? '?' }}</span>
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

@media (max-width: 760px) {
  .admin-layout {
    grid-template-columns: 1fr;
  }

  /* 移动端：侧边栏变为顶部横排导航 */
  .sidebar {
    position: static;
    padding: 12px;
  }

  .side-user {
    padding: 0 4px 10px;
    margin-bottom: 8px;
  }

  .side-nav {
    flex-direction: row;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 6px;
    padding-bottom: 4px;
    -webkit-overflow-scrolling: touch;
  }

  .side-link {
    white-space: nowrap;
    padding: 7px 12px;
    font-size: 13.5px;
  }
}

.sidebar {
  padding: 18px 14px;
  position: sticky;
  top: 78px;
}

.side-user {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 6px 16px;
  margin-bottom: 12px;
}

.avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--brand);
  color: var(--btn-text);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 17px;
  flex-shrink: 0;
  border: 1px solid var(--border);
}

.side-name {
  font-weight: 700;
  font-size: 14.5px;
}

.side-role {
  margin-top: 2px;
}

.side-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.side-link {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 12px;
  border-radius: 8px;
  color: var(--text-2);
  font-size: 14px;
  font-weight: 500;
}

.side-link:hover {
  background: var(--brand-light);
  color: var(--brand);
  text-decoration: none;
}

.side-link.router-link-exact-active {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 600;
}

.side-icon {
  font-size: 15px;
}

.admin-main {
  min-width: 0;
}
</style>
