<script setup lang="ts">
// 移动端 Markdown 编辑器（bytemd Editor 内核，与 MarkdownViewer 共用插件与消毒白名单）
// 注意：必须引入 bytemd 的样式文件，否则 CodeMirror 编辑区没有任何布局样式（看不见也点不进去）
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Editor } from 'bytemd'
import zh_Hans from 'bytemd/locales/zh_Hans.json'
import { createMarkdownPlugins, getSanitize } from '@/markdown/config'
import 'bytemd/dist/index.css'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const el = ref<HTMLDivElement | null>(null)
// bytemd 的 Editor 是 Svelte 组件，TS 类型不完整，运行时 $on/$set/$destroy 可用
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
      // 移动端：编辑 / 预览用标签切换，省空间
      mode: 'tab',
      previewDebounce: 150,
      plugins: createMarkdownPlugins(),
      sanitize: getSanitize(),
      // 中文界面
      locale: { ...zh_Hans, write: '编辑', words: '字数' },
      // 工具栏插入图片：选图 / 拍照后上传到 /api/upload
      uploadImages: async (files: File[]) => {
        const urls: string[] = []
        for (const file of files) {
          try {
            const fd = new FormData()
            fd.append('file', file)
            const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
            const data = await res.json().catch(() => null)
            if (res.ok && data?.url) urls.push(data.url)
          } catch {
            /* 单张失败不影响其它图片 */
          }
        }
        return urls
      },
    },
  })
  editor.$on('change', (e: { detail?: { value?: string } }) => {
    const value = e?.detail?.value ?? ''
    current = value
    emit('update:modelValue', value)
    // 同步回编辑器，避免外部更新后光标跳到末尾
    editor?.$set({ value })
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
  padding: 2px 2px;
}

.md-editor :deep(.bytemd-toolbar-icon) {
  color: var(--text-2);
}

.md-editor :deep(.bytemd-status) {
  border-top: 1px solid var(--border);
  background: var(--card);
  color: var(--text-3);
}

.md-editor :deep(.CodeMirror) {
  height: 100%;
  font-size: 14.5px;
  line-height: 1.8;
  background: var(--card);
  color: var(--text);
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
}

.md-editor :deep(.CodeMirror-cursor) {
  border-left-color: var(--text);
}

.md-editor :deep(.CodeMirror-selected) {
  background: var(--brand-light) !important;
}

.md-editor :deep(.bytemd-preview) {
  background: var(--card);
}

.md-editor :deep(.markdown-body) {
  padding: 12px 14px;
  font-size: 15px;
}

/* 全屏模式：bytemd 自身没给 z-index，会被顶栏（sticky z-index:30）压住 → 显式提高；
   同时把 100vh 换成动态视口高度，避免手机地址栏把底部截掉 */
.md-editor :deep(.bytemd.bytemd-fullscreen) {
  z-index: 300;
  height: 100dvh !important;
  background: var(--card);
  color: var(--text);
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}

.md-editor :deep(.bytemd-fullscreen .bytemd-toolbar) {
  background: var(--bg-soft);
}

.md-editor :deep(.bytemd-fullscreen .bytemd-sidebar) {
  background: var(--card);
  color: var(--text-2);
}
</style>
