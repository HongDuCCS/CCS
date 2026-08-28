<script setup lang="ts">
import JoinPanel from '@/components/JoinPanel.vue'
</script>

<template>
  <div class="container">
    <div class="hero">
      <h1>加入 CCS</h1>
      <p>以技术会友，以共创致远。选择你的加入方式：</p>
    </div>
    <JoinPanel />
  </div>
</template>

<style scoped>
.hero {
  text-align: center;
  padding: 36px 0 28px;
}

.hero h1 {
  font-size: 26px;
  font-weight: 800;
  margin-bottom: 8px;
  background: linear-gradient(120deg, var(--brand), var(--navy-light));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero p {
  color: var(--text-2);
}
</style>