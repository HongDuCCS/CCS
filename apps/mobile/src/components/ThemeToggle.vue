<script setup lang="ts">
import { useThemeStore } from '@/stores/theme'
import Icon from '@/components/Icon.vue'

const theme = useThemeStore()
</script>

<template>
  <button
    class="theme-toggle press"
    type="button"
    :title="theme.isDark ? '切换到浅色' : '切换到深色'"
    @click="theme.toggle()"
  >
    <Icon :key="theme.isDark ? 'sun' : 'moon'" :name="theme.isDark ? 'sun' : 'moon'" :size="17" class="theme-icon" />
  </button>
</template>

<style scoped>
.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text);
}

.theme-toggle:active {
  background: var(--hover);
}

.theme-icon {
  animation: icon-pop 0.3s ease;
}

@keyframes icon-pop {
  from {
    transform: rotate(-90deg) scale(0.5);
    opacity: 0;
  }
  to {
    transform: rotate(0) scale(1);
    opacity: 1;
  }
}
</style>
