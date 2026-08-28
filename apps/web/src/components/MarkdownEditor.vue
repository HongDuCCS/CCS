<script setup lang="ts">
import { computed, ref } from 'vue'
import { renderMarkdown } from '@/markdown'
import Icon from '@/components/Icon.vue'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const textarea = ref<HTMLTextAreaElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const viewMode = ref<'edit' | 'split' | 'preview'>('split')

const previewHtml = computed(() => renderMarkdown(props.modelValue))

/** 在光标处插入 markdown 语法，保留选区 */
function insert(before: string, after = '', placeholder = '') {
  const ta = textarea.value
  if (!ta) return
  const start = ta.selectionStart
  const end = ta.selectionEnd
  const selected = props.modelValue.slice(start, end) || placeholder
  const next =
    props.modelValue.slice(0, start) + before + selected + after + props.modelValue.slice(end)
  emit('update:modelValue', next)
  requestAnimationFrame(() => {
    ta.focus()
    ta.setSelectionRange(start + before.length, start + before.length + selected.length)
  })
}

const tools: { label: string; title: string; run: () => void }[] = [
  { label: 'B', title: '加粗', run: () => insert('**', '**', '加粗文字') },
  { label: 'I', title: '斜体', run: () => insert('*', '*', '斜体文字') },
  { label: 'H2', title: '二级标题', run: () => insert('\n## ', '\n', '标题') },
  { label: 'H3', title: '三级标题', run: () => insert('\n### ', '\n', '标题') },
  { label: '❝', title: '引用', run: () => insert('\n> ', '\n', '引用内容') },
  { label: '⟨/⟩', title: '行内代码', run: () => insert('`', '`', 'code') },
  { label: '▤', title: '代码块', run: () => insert('\n```\n', '\n```\n', '代码') },
  { label: '🔗', title: '链接', run: () => insert('[', '](https://)', '链接文字') },
  { label: '•', title: '无序列表', run: () => insert('\n- ', '\n', '列表项') },
  { label: '1.', title: '有序列表', run: () => insert('\n1. ', '\n', '列表项') },
  { label: '✓', title: '任务列表', run: () => insert('\n- [ ] ', '\n', '待办事项') },
  { label: '—', title: '分割线', run: () => insert('\n---\n', '', '') },
]

async function onPickFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  await uploadAndInsert(file)
}

/** 上传图片并插入 markdown 语法 */
async function uploadAndInsert(file: File) {
  uploading.value = true
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? '上传失败')
    insert(`\n![${file.name.replace(/\.[^.]+$/, '')}](${data.url})\n`, '', '')
  } catch (err) {
    alert((err as Error).message)
  } finally {
    uploading.value = false
  }
}

/** 粘贴图片：自动上传并插入 */
async function onPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items
  if (!items) return
  let file: File | null = null
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      file = item.getAsFile()
      break
    }
  }
  if (!file) return // 非图片粘贴（文本等）走默认行为
  e.preventDefault()
  await uploadAndInsert(file)
}
</script>

<template>
  <div class="md-editor">
    <div class="md-toolbar">
      <button
        v-for="t in tools"
        :key="t.label"
        class="tool-btn"
        :title="t.title"
        type="button"
        @mousedown.prevent="t.run()"
      >
        {{ t.label }}
      </button>
      <button
        class="tool-btn tool-btn-upload"
        :title="'插入图片（本地上传）'"
        type="button"
        :disabled="uploading"
        @click="fileInput?.click()"
      >
        <Icon name="image" :size="15" />
        {{ uploading ? '…' : '' }}
      </button>
      <input ref="fileInput" type="file" accept="image/*" hidden @change="onPickFile" />

      <span class="toolbar-spacer"></span>
      <div class="view-switch">
        <button
          class="switch-btn"
          :class="{ active: viewMode === 'edit' }"
          type="button"
          @click="viewMode = 'edit'"
        >
          编辑
        </button>
        <button
          class="switch-btn"
          :class="{ active: viewMode === 'split' }"
          type="button"
          @click="viewMode = 'split'"
        >
          分栏
        </button>
        <button
          class="switch-btn"
          :class="{ active: viewMode === 'preview' }"
          type="button"
          @click="viewMode = 'preview'"
        >
          预览
        </button>
      </div>
    </div>

    <div class="md-body-wrap" :class="viewMode">
      <textarea
        v-if="viewMode !== 'preview'"
        ref="textarea"
        class="md-textarea"
        :value="modelValue"
        placeholder="正文内容…（支持 Markdown 语法，可 Ctrl+V 粘贴图片）"
        @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
        @paste="onPaste"
      />
      <div v-if="viewMode !== 'edit'" class="md-preview md-body" v-html="previewHtml"></div>
    </div>
  </div>
</template>

<style scoped>
.md-editor {
  border: 1px solid var(--border);
  border-radius: 10px;
  /* 注意：不能设 overflow: hidden，否则工具栏 sticky 失效 */
  background: var(--card);
}

.md-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 8px;
  background: var(--bg-soft);
  flex-wrap: wrap;
  /* 跟随视野：滚动时固定在导航栏下方 */
  position: sticky;
  top: 48px;
  z-index: 40;
  border-radius: 9px 9px 0 0;
  box-shadow: 0 2px 8px rgba(16, 32, 63, 0.06);
}

.tool-btn {
  border: none;
  background: none;
  padding: 4px 9px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--text-2);
  cursor: pointer;
  font-weight: 600;
  min-width: 30px;
}

.tool-btn:hover:not(:disabled) {
  background: var(--hover);
  color: var(--brand);
}

.tool-btn:disabled {
  opacity: 0.5;
  cursor: wait;
}

.tool-btn-upload {
  margin-left: 6px;
  border-left: 1px solid var(--border);
  border-radius: 0 6px 6px 0;
}

.toolbar-spacer {
  flex: 1;
}

.view-switch {
  display: flex;
  border: 1px solid var(--border);
  border-radius: 7px;
  overflow: hidden;
}

.switch-btn {
  border: none;
  background: var(--card);
  padding: 4px 12px;
  font-size: 12.5px;
  color: var(--text-2);
  cursor: pointer;
}

.switch-btn + .switch-btn {
  border-left: 1px solid var(--border);
}

.switch-btn.active {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 600;
}

.md-body-wrap {
  display: flex;
  /* 底部圆角裁剪（原由外层 overflow 负责，外层已移除以保证工具栏 sticky） */
  border-radius: 0 0 9px 9px;
  overflow: hidden;
}

.md-body-wrap.split .md-textarea,
.md-body-wrap.split .md-preview {
  width: 50%;
}

.md-body-wrap.edit .md-preview {
  display: none;
}

.md-body-wrap.preview .md-textarea {
  display: none;
}

.md-textarea {
  width: 100%;
  min-height: 340px;
  border: none;
  outline: none;
  resize: vertical;
  padding: 14px 16px;
  font-size: 14.5px;
  line-height: 1.8;
  font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace;
  color: var(--text);
  background: var(--card);
}

.md-preview {
  min-height: 340px;
  padding: 14px 16px;
  border-left: 1px solid var(--border);
  background: var(--card);
  overflow-x: auto;
}

/* 移动端：分栏退化为单栏编辑 */
@media (max-width: 768px) {
  .md-body-wrap.split .md-preview {
    display: none;
  }

  .md-body-wrap.split .md-textarea {
    width: 100%;
  }
}
</style>
