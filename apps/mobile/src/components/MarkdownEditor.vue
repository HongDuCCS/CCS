<script setup lang="ts">
// 移动端 Markdown 编辑器（bytemd Editor 内核）
// - 样式栏：内置一排快捷样式按钮，挂载后被移动到 bytemd 工具栏正下方（全屏时跟着走）
// - 必须引入 bytemd 的样式文件，否则 CodeMirror 编辑区没有任何布局样式
import { nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'
import { Editor } from 'bytemd'
import zh_Hans from 'bytemd/locales/zh_Hans.json'
import { createMarkdownPlugins, getSanitize } from '@/markdown/config'
import { showFailToast } from 'vant'
import 'bytemd/dist/index.css'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const el = ref<HTMLDivElement | null>(null)
const barEl = ref<HTMLElement | null>(null)
const imageInput = ref<HTMLInputElement | null>(null)
// bytemd 的 Editor 是 Svelte 组件，TS 类型不完整，运行时 $on/$set/$destroy 可用
let editor: any = null
let current = props.modelValue
// CodeMirror 实例（样式栏插入语法要用）
let cm: any = null

// 桥接插件：把 CodeMirror 实例交出来
const plugins = [
  ...createMarkdownPlugins(),
  {
    editorEffect(ctx: { editor?: unknown }) {
      cm = ctx.editor
      return () => {
        cm = null
      }
    },
  },
]

// ── 样式栏按钮 ──
interface BarItem {
  key: string
  label: string
}
const BAR_ITEMS: BarItem[] = [
  { key: 'h1', label: 'H1' },
  { key: 'h2', label: 'H2' },
  { key: 'h3', label: 'H3' },
  { key: 'quote', label: '引用' },
  { key: 'ul', label: '列表' },
  { key: 'ol', label: '编号' },
  { key: 'task', label: '待办' },
  { key: 'code', label: '代码块' },
  { key: 'table', label: '表格' },
  { key: 'hr', label: '分割线' },
  { key: 'bold', label: '加粗' },
  { key: 'italic', label: '斜体' },
  { key: 'inline', label: '行内码' },
  { key: 'link', label: '链接' },
  { key: 'image', label: '图片' },
]

/** 行前缀（标题/引用/列表）：已存在则移除，否则加上 */
function togglePrefix(prefix: string) {
  if (!cm) return
  const ranges = cm.listSelections()
  cm.operation(() => {
    for (const r of ranges) {
      const from = Math.min(r.anchor.line, r.head.line)
      const to = Math.max(r.anchor.line, r.head.line)
      for (let line = from; line <= to; line++) {
        const text: string = cm.getLine(line) ?? ''
        if (text.startsWith(prefix)) {
          cm.replaceRange('', { line, ch: 0 }, { line, ch: prefix.length })
        } else {
          cm.replaceRange(prefix, { line, ch: 0 })
        }
      }
    }
  })
  cm.focus()
}

/** 包裹选中内容（加粗 / 斜体 / 行内代码 / 链接） */
function wrapSelection(before: string, after: string, placeholder: string) {
  if (!cm) return
  const selected: string = cm.getSelection()
  const text = selected || placeholder
  cm.replaceSelection(before + text + after)
  if (!selected) {
    const cur = cm.getCursor()
    cm.setSelection(
      { line: cur.line, ch: cur.ch - after.length - text.length },
      { line: cur.line, ch: cur.ch - after.length },
    )
  }
  cm.focus()
}

/** 插入块级内容（代码块 / 表格 / 分割线 / 图片） */
function insertBlock(text: string, joinNewLine = true) {
  if (!cm) return
  const cur = cm.getCursor()
  const line: string = cm.getLine(cur.line) ?? ''
  const prefix = joinNewLine && line.trim() ? '\n' : ''
  cm.replaceSelection(prefix + text)
  cm.focus()
}

async function onBarImage(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.url) throw new Error(data?.error ?? '上传失败')
    insertBlock(`![图片](${data.url})`)
  } catch (err) {
    showFailToast((err as Error).message || '图片上传失败')
  }
}

function onBarAction(key: string) {
  switch (key) {
    case 'h1':
      return togglePrefix('# ')
    case 'h2':
      return togglePrefix('## ')
    case 'h3':
      return togglePrefix('### ')
    case 'quote':
      return togglePrefix('> ')
    case 'ul':
      return togglePrefix('- ')
    case 'ol':
      return togglePrefix('1. ')
    case 'task':
      return togglePrefix('- [ ] ')
    case 'code':
      return insertBlock('```\n\n```')
    case 'table':
      return insertBlock('| 列 1 | 列 2 |\n| --- | --- |\n|  |  |')
    case 'hr':
      return insertBlock('---', false)
    case 'bold':
      return wrapSelection('**', '**', '粗体')
    case 'italic':
      return wrapSelection('*', '*', '斜体')
    case 'inline':
      return wrapSelection('`', '`', '代码')
    case 'link':
      return wrapSelection('[', '](https://)', '链接文字')
    case 'image':
      return imageInput.value?.click()
  }
}

/** 把样式栏插到 bytemd 工具栏的正下方（工具栏被重建时会重新插入） */
function attachBar() {
  const root = el.value?.querySelector('.bytemd')
  const toolbar = root?.querySelector('.bytemd-toolbar')
  const bar = barEl.value
  if (!root || !toolbar || !bar) return
  if (bar.parentElement === root && toolbar.nextElementSibling === bar) return
  toolbar.insertAdjacentElement('afterend', bar)
}

defineExpose({ togglePrefix, wrapSelection, insertBlock })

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
      plugins,
      sanitize: getSanitize(),
      // 中文界面
      locale: { ...zh_Hans, write: '编辑', words: '字数' },
      // 工具栏插入图片：选图 / 拍照后上传到 /api/upload
      uploadImages: async (files: File[]) => {
        const images: { url: string; alt: string }[] = []
        const failed: string[] = []
        for (const file of files) {
          try {
            const fd = new FormData()
            fd.append('file', file)
            const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
            const data = await res.json().catch(() => null)
            if (!res.ok || !data?.url) throw new Error(data?.error ?? '上传失败')
            images.push({ url: data.url, alt: file.name })
          } catch (err) {
            // 单张失败不影响其它图片，但要可见地告知用户
            failed.push((err as Error).message || '上传失败')
          }
        }
        if (failed.length) {
          const reason = failed[0]
          showFailToast(
            failed.length === 1
              ? `图片上传失败：${reason}`
              : `${failed.length} 张图片上传失败（${reason}）`,
          )
        }
        return images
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
  nextTick(attachBar)
})

// 兜底：组件更新或工具栏重建后，样式栏仍在工具栏下方
onUpdated(() => {
  nextTick(attachBar)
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
  <div class="md-wrap">
    <div ref="el" class="md-editor"></div>

    <!-- 样式栏：挂载后会被移动进编辑器、贴在工具栏下方 -->
    <div ref="barEl" class="md-bar">
      <button
        v-for="b in BAR_ITEMS"
        :key="b.key"
        class="md-bar-item press"
        type="button"
        @click="onBarAction(b.key)"
      >
        {{ b.label }}
      </button>
    </div>
    <input ref="imageInput" type="file" accept="image/*" hidden @change="onBarImage" />
  </div>
</template>

<style scoped>
.md-wrap {
  min-width: 0;
}

.md-editor {
  min-width: 0;
}

/* ── 样式栏（移动进编辑器后位于工具栏下方）── */
.md-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  padding: 7px 8px;
  background: var(--bg-soft);
  border-bottom: 1px solid var(--border);
}

.md-bar::-webkit-scrollbar {
  display: none;
}

.md-bar-item {
  flex: 0 0 auto;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1;
  padding: 7px 12px;
  border-radius: 8px;
  font-family: inherit;
}

.md-bar-item:active {
  background: var(--brand-light);
  border-color: var(--brand);
  color: var(--brand);
}

/* 移动端：编辑器占大部分屏幕，内部各自滚动 */
.md-editor :deep(.bytemd) {
  height: 58vh;
  min-height: 320px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  color: var(--text);
  overflow: hidden;
  font-size: 15px;
}

.md-editor :deep(.bytemd-toolbar) {
  background: var(--bg-soft);
  border-bottom: 1px solid var(--border);
  padding: 2px 2px;
  color: var(--text-2);
}

.md-editor :deep(.bytemd-toolbar-icon) {
  color: var(--text-2);
}

.md-editor :deep(.bytemd-toolbar-icon:hover) {
  color: var(--brand);
  background: var(--hover);
}

.md-editor :deep(.bytemd-toolbar-tab) {
  color: var(--text-2);
}

.md-editor :deep(.bytemd-toolbar-tab-active) {
  color: var(--brand);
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
