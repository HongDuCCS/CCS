import { ref } from 'vue'

/**
 * 全局搜索浮层开关（单例）：
 * 任意页面顶栏的搜索按钮通过它唤起同一个搜索面板。
 */
const show = ref(false)

export function useSearchOverlay() {
  return {
    show,
    open() {
      show.value = true
    },
    close() {
      show.value = false
    },
    toggle() {
      show.value = !show.value
    },
  }
}
