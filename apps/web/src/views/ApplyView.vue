<script setup lang="ts">
import JoinPanel from '@/components/JoinPanel.vue'
</script>

<template>
  <div class="container apply-page">
    <header class="apply-head">
      <span class="kicker">/// JOIN CCS</span>
      <h1 class="apply-title">
        <span class="prompt">></span>
        加入 CCS
      </h1>
      <p class="apply-lead">以技术会友，以共创致远。选择你的加入方式。</p>
    </header>

    <JoinPanel />
  </div>
</template>

<style scoped>
.apply-page {
  max-width: 900px;
  padding-top: 14px;
}

.apply-head {
  padding-bottom: 28px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 40px;
}

.kicker {
  display: block;
  margin-bottom: 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--accent);
}

.apply-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 48px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--text);
  margin-bottom: 16px;
}

.apply-title .prompt {
  font-family: var(--font-mono);
  font-size: 32px;
  font-weight: 700;
  color: var(--accent);
}

.apply-lead {
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-2);
}
</style>
