<script setup lang="ts">
// 移动端 Markdown 编辑器（bytemd Editor 内核，与 MarkdownViewer 共用插件与消毒白名单）
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Editor } from 'bytemd'
import { createMarkdownPlugins, getSanitize } from '@/markdown/config'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const el = ref<HTMLDivElement | null>(null)
// bytemd 的 Editor 是 Svelte 组件，TS 类型不完整，运行时 $set/$on/$destroy 可用
let editor: any = null
let current = props.modelValue

onMounted(() => {
  if (!el.value) return
  const EditorCtor = Editor as unknown as new (opts: {
    target: HTMLElement
    props: Record<string, unknown>
  }) => any
  editor = new EditorCtor({
    target: el.value,
    props: {
      value: props.modelValue,
      plugins: createMarkdownPlugins(),
      sanitize: getSanitize(),
      // 移动端：编辑 / 预览用标签切换，省空间
      mode: 'tab',
    },
  })
  editor.$on('change', (e: { detail?: { value?: string } }) => {
    const value = e?.detail?.value ?? ''
    current = value
    emit('update:modelValue', value)
  })
})

watch(
  () => props.modelValue,
  (value) => {
    if (editor && value !== current) {
      current = value
      editor.$set({ value })
    }
  },
)

onBeforeUnmount(() => {
  editor?.$destroy()
  editor = null
})
</script>

<template>
  <div ref="el" class="md-editor"></div>
</template>

<style scoped>
.md-editor {
  min-width: 0;
}

/* 移动端：编辑器占大部分屏幕，内部各自滚动 */
.md-editor :deep(.bytemd) {
  height: 58vh;
  min-height: 320px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  overflow: hidden;
  font-size: 15px;
}

.md-editor :deep(.bytemd-toolbar) {
  background: var(--bg-soft);
  border-bottom: 1px solid var(--border);
}

.md-editor :deep(.bytemd-status) {
  border-top: 1px solid var(--border);
  background: var(--card);
  color: var(--text-3);
}

.md-editor :deep(.CodeMirror) {
  font-size: 14px;
  line-height: 1.75;
}

.md-editor :deep(.markdown-body) {
  padding: 12px 14px;
  font-size: 15px;
}
</style>
