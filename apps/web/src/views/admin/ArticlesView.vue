<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'
import ArticlesTable from '@/components/ArticlesTable.vue'

const auth = useAuthStore()
</script>

<template>
  <div class="container">
    <div class="page-head">
      <h1 class="page-title">文章管理</h1>
      <div class="head-actions">
        <router-link :to="`/user/${auth.user?.username}`" class="back-link">返回我的资料</router-link>
        <router-link to="/articles/new" class="btn btn-primary write-btn">
          <Icon name="pen" :size="15" />
          写新文章
        </router-link>
      </div>
    </div>

    <p v-if="!auth.isAdmin" class="muted" style="margin-bottom: 12px">
      这里显示你的投稿。成员投稿默认为草稿，经管理员审核发布后才会在首页展示。
    </p>

    <ArticlesTable />
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.back-link {
  font-size: 13.5px;
  color: var(--text-2);
}

.back-link:hover {
  color: var(--brand);
}

.write-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
