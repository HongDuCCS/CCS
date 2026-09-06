<script setup lang="ts">
// 文章正文 / 通用 Markdown 展示组件
// 与编辑器预览共用同一 bytemd Viewer 内核 + 同一份插件配置：
// 保证 KaTeX 公式渲染、代码高亮、GFM 表格/任务列表、sanitize 白名单等与编辑器完全一致
// （字符串内插 v-html 不会触发 viewerEffect，公式与高亮无法渲染，勿用）
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Viewer } from 'bytemd'
import { createMarkdownPlugins, getSanitize } from '@/markdown/config'
import 'katex/dist/katex.min.css'

const props = defineProps<{ content: string }>()

const el = ref<HTMLDivElement | null>(null)
// bytemd 的 Viewer 为 Svelte 组件，TS 类型不完整，运行时方法 $set/$destroy 均可用
let viewer: any = null
let currentValue = props.content

onMounted(() => {
  if (!el.value) return
  const ViewerCtor = Viewer as unknown as new (opts: {
    target: HTMLElement
    props: Record<string, unknown>
  }) => any
  viewer = new ViewerCtor({
    target: el.value,
    props: {
      value: props.content,
      plugins: createMarkdownPlugins(),
      sanitize: getSanitize(),
    },
  })
})

// 外部内容变化时同步（内容加载/切换文章）
watch(
  () => props.content,
  (value) => {
    if (viewer && value !== currentValue) {
      currentValue = value
      viewer.$set({ value })
    }
  },
)

onBeforeUnmount(() => {
  viewer?.$destroy()
  viewer = null
})
</script>

<template>
  <!-- md-body：与文章页/编辑器预览共用同一套排版样式 -->
  <div ref="el" class="md-viewer md-body"></div>
</template>

<style scoped>
/* bytemd 自带 .markdown-body 有 800px 居中与内边距，在页面容器里不需要 */
.md-viewer :deep(.markdown-body) {
  max-width: none;
  margin: 0;
  padding: 0;
}
</style>
