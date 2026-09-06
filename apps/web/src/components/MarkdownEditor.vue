<script setup lang="ts">
// 分屏 Markdown 编辑器（bytemd）：左侧编辑源码、右侧实时预览
// 特性：
//  - 中文界面（zh_Hans locale，Write 显示为「代码」）
//  - 强制分屏模式，预览实时渲染
//  - 点击预览内容 → 光标跳到源码对应位置（在预览区也能写）
//  - 右键菜单插入 Markdown 语法（标题/格式/段落/链接/公式/视频嵌入等）
//  - 图片上传：选择文件/拖拽/粘贴
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Editor, getProcessor } from 'bytemd'
import gfm from '@bytemd/plugin-gfm'
import highlight from '@bytemd/plugin-highlight'
import math from '@bytemd/plugin-math'
import zh_Hans from 'bytemd/locales/zh_Hans.json'
import { extendSanitizeSchema } from '@/utils/sanitize'
import 'bytemd/dist/index.css'
import 'katex/dist/katex.min.css'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const el = ref<HTMLDivElement | null>(null)
// bytemd 的 Editor 为 Svelte 组件，TS 类型不完整，运行时方法 $on/$set/$destroy 均可用（Svelte 3 无 $get）
let editor: any = null
let currentValue = props.modelValue
// CodeMirror 实例（编辑器内核：右键插入、光标定位）
let cm: any = null
let rootEl: HTMLElement | null = null
let previewBody: HTMLElement | null = null
let processor: any = null

// ── 右键菜单状态 ──
const ctxMenu = ref<{ visible: boolean; x: number; y: number }>({ visible: false, x: 0, y: 0 })

const plugins = [
  gfm(),
  highlight(),
  math(),
  {
    // 桥接插件：暴露 CodeMirror 实例与根元素
    editorEffect(ctx: any) {
      cm = ctx.editor
      rootEl = ctx.root
      return () => {
        cm = null
        rootEl = null
      }
    },
  },
]

function getProcessorInstance() {
  if (!processor) {
    processor = getProcessor({
      plugins: [gfm(), highlight(), math()],
      sanitize: extendSanitizeSchema,
    })
  }
  return processor
}

// ── 点击预览 → 光标跳到源码对应块（在预览区也能写）──
function jumpToSource(e: MouseEvent) {
  if (!cm || !previewBody) return
  let node = e.target as HTMLElement | null
  if (!node) return
  // 向上找到预览区的顶层块元素
  while (node && node.parentElement !== previewBody) node = node.parentElement
  if (!node || node === previewBody) return
  const children = Array.from(previewBody.children)
  const idx = children.indexOf(node)
  if (idx < 0) return
  try {
    // 用同一引擎解析当前 markdown，按块索引映射源码 offset
    const file = getProcessorInstance().processSync(cm.getValue())
    const elements = (file.result?.children ?? []).filter((v: any) => v.type === 'element')
    const offset = elements[idx]?.position?.start?.offset
    if (typeof offset === 'number') {
      const pos = cm.posFromIndex(offset)
      cm.setCursor(pos)
      cm.focus()
    }
  } catch {
    /* 解析异常忽略 */
  }
}

function onPreviewClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  // 预览区点击链接/图片不再跳转，统一转为「跳去源码编辑」
  if (target.closest('a, img')) e.preventDefault()
  jumpToSource(e)
}

// ── 右键菜单 ──
function onContextMenu(e: MouseEvent) {
  if (!cm || !rootEl) return
  e.preventDefault()
  const target = e.target as HTMLElement
  if (previewBody?.contains(target)) {
    // 预览区右键：先定位光标到对应源码块
    jumpToSource(e)
  } else {
    // 编辑区右键：光标移到鼠标位置
    const pos = cm.coordsChar({ left: e.clientX, top: e.clientY })
    cm.setCursor(pos)
  }
  const menuW = 240
  const menuH = 560
  ctxMenu.value = {
    visible: true,
    x: Math.max(8, Math.min(e.clientX, window.innerWidth - menuW - 8)),
    y: Math.max(8, Math.min(e.clientY, window.innerHeight - menuH - 8)),
  }
}

function closeMenu() {
  ctxMenu.value.visible = false
}

// 包裹语法：有选区则包裹，无选区插入占位并选中占位文本
function wrap(before: string, after: string, placeholder: string) {
  if (!cm) return
  const sel = cm.getSelection()
  if (sel) {
    cm.replaceSelection(before + sel + after)
  } else {
    const cur = cm.getCursor()
    cm.replaceSelection(before + placeholder + after)
    cm.setSelection(
      { line: cur.line, ch: cur.ch + before.length },
      { line: cur.line, ch: cur.ch + before.length + placeholder.length },
    )
  }
  cm.focus()
  closeMenu()
}

// 行前缀：标题 / 引用 / 列表（对选区每行或当前行加前缀）
function prefixLines(prefix: string, placeholder: string) {
  if (!cm) return
  const sel = cm.getSelection()
  if (sel) {
    cm.replaceSelection(
      sel
        .split('\n')
        .map((l: string) => prefix + l)
        .join('\n'),
    )
  } else {
    const cur = cm.getCursor()
    cm.replaceRange(prefix, { line: cur.line, ch: 0 })
    cm.setCursor({ line: cur.line, ch: cur.ch + prefix.length })
  }
  cm.focus()
  closeMenu()
}

// 块级插入（分割线/表格/代码块/视频等）
function insertBlock(text: string) {
  if (!cm) return
  cm.replaceSelection(text)
  cm.focus()
  closeMenu()
}

// ── 插入模板 ──
const CODE_BLOCK_TMPL = '\n\n```lang\n代码\n```\n\n'
const TABLE_TMPL = '\n\n| 列1 | 列2 |\n| --- | --- |\n| 内容 | 内容 |\n\n'
const BILI_TMPL =
  '\n\n<iframe src="https://player.bilibili.com/player.html?bvid=BV1xx411c7mD" scrolling="no" border="0" frameborder="no" framespacing="0" allowfullscreen="true"></iframe>\n\n'
const YT_TMPL = '\n\n<iframe src="https://www.youtube.com/embed/VIDEO_ID" allowfullscreen></iframe>\n\n'

function onGlobalMousedown(e: MouseEvent) {
  if (ctxMenu.value.visible && !(e.target as HTMLElement).closest('.md-ctx-menu')) {
    closeMenu()
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeMenu()
}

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
      mode: 'split', // 分屏：左侧源码、右侧实时预览
      previewDebounce: 150,
      plugins,
      sanitize: extendSanitizeSchema,
      // 中文界面，Write 标签显示为「代码」，字数标签显示为「词数」
      locale: { ...zh_Hans, write: '代码', words: '词数' },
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
    },
  })
  // 订阅 bytemd 的 change 事件（1.22.0 通过 Svelte 事件派发，没有 onChange prop）
  editor.$on('change', (e: any) => {
    currentValue = e.detail.value
    emit('update:modelValue', currentValue)
    editor.$set({ value: currentValue }) // 同步更新编辑器内容（避免外部修改后光标跳到末尾）
  })
  // 挂载后拿到预览容器（markdown-body 为预览块的直接父级）
  rootEl = el.value.querySelector('.bytemd') as HTMLElement | null
  if (rootEl) {
    previewBody = rootEl.querySelector('.bytemd-preview .markdown-body') as HTMLElement | null
    rootEl.addEventListener('click', onPreviewClick)
    rootEl.addEventListener('contextmenu', onContextMenu)
  }
  window.addEventListener('mousedown', onGlobalMousedown)
  window.addEventListener('keydown', onKeydown)
})

// 外部修改内容（如加载文章）时同步进编辑器
watch(
  () => props.modelValue,
  (value) => {
    if (editor && value !== currentValue) {
      editor.$set({ value })
      currentValue = value
    }
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('mousedown', onGlobalMousedown)
  window.removeEventListener('keydown', onKeydown)
  rootEl?.removeEventListener('click', onPreviewClick)
  rootEl?.removeEventListener('contextmenu', onContextMenu)
  editor?.$destroy()
  editor = null
  cm = null
  previewBody = null
  rootEl = null
})
</script>

<template>
  <div ref="el" class="bytemd-wrap"></div>

  <!-- 右键菜单（挂到 body 避免被裁剪） -->
  <Teleport to="body">
    <div
      v-if="ctxMenu.visible"
      class="md-ctx-menu"
      :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }"
      @mousedown.stop
      @contextmenu.prevent
    >
      <div class="md-ctx-group">
        <div class="md-ctx-label">标题</div>
        <div class="md-ctx-grid">
          <button class="md-ctx-item" @click="prefixLines('# ', '一级标题')">H1</button>
          <button class="md-ctx-item" @click="prefixLines('## ', '二级标题')">H2</button>
          <button class="md-ctx-item" @click="prefixLines('### ', '三级标题')">H3</button>
          <button class="md-ctx-item" @click="prefixLines('#### ', '四级标题')">H4</button>
          <button class="md-ctx-item" @click="prefixLines('##### ', '五级标题')">H5</button>
          <button class="md-ctx-item" @click="prefixLines('###### ', '六级标题')">H6</button>
        </div>
      </div>

      <div class="md-ctx-sep"></div>

      <div class="md-ctx-group">
        <div class="md-ctx-label">格式</div>
        <div class="md-ctx-grid">
          <button class="md-ctx-item" @click="wrap('**', '**', '加粗文本')">加粗</button>
          <button class="md-ctx-item" @click="wrap('*', '*', '斜体文本')">斜体</button>
          <button class="md-ctx-item" @click="wrap('~~', '~~', '删除线')">删除线</button>
          <button class="md-ctx-item" @click="wrap('`', '`', '代码')">行内代码</button>
        </div>
      </div>

      <div class="md-ctx-sep"></div>

      <div class="md-ctx-group">
        <div class="md-ctx-label">段落</div>
        <div class="md-ctx-grid">
          <button class="md-ctx-item" @click="prefixLines('> ', '引用内容')">引用</button>
          <button class="md-ctx-item" @click="prefixLines('- ', '列表项')">无序列表</button>
          <button class="md-ctx-item" @click="prefixLines('1. ', '列表项')">有序列表</button>
          <button class="md-ctx-item" @click="insertBlock('\n\n---\n\n')">分割线</button>
        </div>
      </div>

      <div class="md-ctx-sep"></div>

      <div class="md-ctx-group">
        <div class="md-ctx-label">插入</div>
        <div class="md-ctx-grid">
          <button class="md-ctx-item" @click="wrap('[', '](https://)', '链接文字')">链接</button>
          <button class="md-ctx-item" @click="wrap('![', '](https://)', '图片描述')">图片</button>
          <button class="md-ctx-item" @click="wrap('$', '$', '公式')">行内公式</button>
          <button class="md-ctx-item" @click="insertBlock('\n\n$$\n公式\n$$\n\n')">块级公式</button>
          <button class="md-ctx-item" @click="insertBlock(CODE_BLOCK_TMPL)">代码块</button>
          <button class="md-ctx-item" @click="insertBlock(TABLE_TMPL)">表格</button>
          <button class="md-ctx-item" @click="insertBlock(BILI_TMPL)">B站视频</button>
          <button class="md-ctx-item" @click="insertBlock(YT_TMPL)">YouTube</button>
        </div>
      </div>
    </div>
  </Teleport>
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
