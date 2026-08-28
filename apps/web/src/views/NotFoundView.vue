<template>
  <div class="container narrow">
    <div class="card" style="text-align: center; padding: 48px 24px">
      <h1 class="page-title">404</h1>
      <p class="muted" style="margin-bottom: 20px">这个页面不存在，可能走丢了</p>
      <router-link to="/" class="btn btn-primary">返回首页</router-link>
    </div>
  </div>
</template>

<style scoped>
.narrow {
  max-width: 480px;
}
</style>
