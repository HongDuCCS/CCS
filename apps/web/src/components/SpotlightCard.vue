<script setup lang="ts">
// 聚光卡片：鼠标经过时出现跟随光斑（vue-bits 风格）
import { ref } from 'vue'

const el = ref<HTMLElement | null>(null)

function onMove(e: MouseEvent) {
  const node = el.value
  if (!node) return
  const rect = node.getBoundingClientRect()
  node.style.setProperty('--spot-x', `${e.clientX - rect.left}px`)
  node.style.setProperty('--spot-y', `${e.clientY - rect.top}px`)
}

function onLeave() {
  el.value?.style.removeProperty('--spot-x')
  el.value?.style.removeProperty('--spot-y')
}
</script>

<template>
  <div ref="el" class="spot-card" @mousemove="onMove" @mouseleave="onLeave">
    <slot />
  </div>
</template>

<style scoped>
.spot-card {
  position: relative;
  overflow: hidden;
}

.spot-card::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(
    340px circle at var(--spot-x, 50%) var(--spot-y, 50%),
    var(--spot-color),
    transparent 65%
  );
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}

.spot-card:hover::before {
  opacity: 1;
}
</style>
