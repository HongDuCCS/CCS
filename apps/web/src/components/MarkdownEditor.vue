<script setup lang="ts">
// Typora 式即时渲染编辑器（bytemd）：编辑 markdown 源码即时显示效果
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Editor } from 'bytemd'
import gfm from '@bytemd/plugin-gfm'
import highlight from '@bytemd/plugin-highlight'
import math from '@bytemd/plugin-math'
import 'bytemd/dist/index.css'
import 'katex/dist/katex.min.css'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const el = ref<HTMLDivElement | null>(null)
// bytemd 的 Editor 为 Svelte 组件，TS 类型不完整，运行时方法 $get/$set/$destroy 均可用
let editor: any = null

// 代码高亮常用语言子集（控制 highlight.js 体积）
const highlightSubset = [
  'js',
  'ts',
  'jsx',
  'tsx',
  'python',
  'cpp',
  'c',
  'java',
  'go',
  'rust',
  'bash',
  'shell',
  'json',
  'html',
  'css',
  'sql',
  'markdown',
  'yaml',
]

const plugins = [gfm(), highlight({ subset: highlightSubset }), math()]

onMounted(() => {
  if (!el.value) return
  // bytemd 的 Editor 是 Svelte 组件，TS 类型无构造签名，运行时按官方用法实例化
  const EditorCtor = Editor as unknown as new (opts: {
    target: HTMLElement
    props: Record<string, unknown>
  }) => any
  editor = new EditorCtor({
    target: el.value,
    props: {
      value: props.modelValue,
      mode: 'auto', // 即时渲染（Typora 风格）
      plugins,
      // 图片上传：本地上传（选择文件/拖拽/粘贴均走这里）
      uploadImages: async (files: File[]) => {
        const urls: string[] = []
        for (const file of files) {
          const fd = new FormData()
          fd.append('file', file)
          const res = await fetch('/api/upload', {
            method: 'POST',
            body: fd,
            credentials: 'include',
          })
          const data = await res.json()
          if (res.ok) urls.push(data.url)
        }
        return urls
      },
      onChange: (value: string) => emit('update:modelValue', value),
    },
  })
})

// 外部修改内容（如加载文章）时同步进编辑器
watch(
  () => props.modelValue,
  (value) => {
    if (editor && value !== editor.$get()) {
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
  <div ref="el" class="bytemd-wrap"></div>
</template>

<style scoped>
.bytemd-wrap {
  /* 编辑区高度：视口 70% */
  height: 70vh;
  min-height: 420px;
}

.bytemd-wrap :deep(.bytemd) {
  height: 100%;
  border-radius: 10px;
}
</style>
