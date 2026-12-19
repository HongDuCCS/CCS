<script setup lang="ts">
// 分屏 Markdown 编辑器（bytemd 内核，CodeMirror + gfm 语法高亮）
// 左侧编辑源码（可写）、右侧实时渲染预览，光标跟随（编辑处自动对齐预览）
// 特性：中文界面、右键菜单插入语法、图片上传、iframe/内联样式白名单直通
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Editor, getProcessor } from 'bytemd'
import zh_Hans from 'bytemd/locales/zh_Hans.json'
import { createMarkdownPlugins, getSanitize } from '@/markdown/config'
import 'bytemd/dist/index.css'
import 'katex/dist/katex.min.css'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const el = ref<HTMLDivElement | null>(null)
// bytemd 的 Editor 为 Svelte 组件，TS 类型不完整，运行时方法 $on/$set/$destroy 均可用（Svelte 3 无 $get）
let editor: any = null
let currentValue = props.modelValue
// CodeMirror 实例（编辑器内核：右键插入、光标定位、刷新布局）
let cm: any = null
let rootEl: HTMLElement | null = null
let previewBody: HTMLElement | null = null
let processor: any = null

// ── 右键菜单状态 ──
const ctxMenu = ref<{ visible: boolean; x: number; y: number }>({ visible: false, x: 0, y: 0 })
// 图片上传失败提示（显示在编辑器上方，不打断编辑）
const uploadError = ref('')

// 本地上传图片：返回 bytemd 1.22 需要的 { url, alt, title }[]，
// 并处理非 JSON 响应与网络错误，失败时给出可见提示而不是静默/生成 undefined 链接
async function uploadImageFiles(files: File[]) {
  uploadError.value = ''
  const uploaded: { url: string; alt: string; title: string }[] = []
  const failures: string[] = []
  for (const file of files) {
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: fd,
        credentials: 'include',
      })
      const text = await res.text()
      let data: any = null
      if (text) {
        try {
          data = JSON.parse(text)
        } catch {
          data = null
        }
      }
      if (!res.ok) {
        throw new Error(data?.error ?? `上传失败（${res.status}）`)
      }
      if (!data || typeof data.url !== 'string' || !data.url) {
        throw new Error('上传响应格式异常')
      }
      uploaded.push({ url: data.url, alt: file.name, title: file.name })
    } catch (err) {
      failures.push(`${file.name}：${(err as Error).message || '上传失败'}`)
    }
  }
  if (failures.length) {
    uploadError.value =
      failures.length === files.length
        ? `图片上传失败：${failures[0]}`
        : `部分图片上传失败（${failures[0]}）`
  }
  return uploaded
}

// 与详情页共用同一份插件配置（含 viewerEffect：KaTeX/代码高亮）
const plugins = [
  ...createMarkdownPlugins(),
  {
    // 桥接插件：暴露 CodeMirror 实例与根元素
    editorEffect(ctx: any) {
      cm = ctx.editor
      rootEl = ctx.root
      // 光标跟随：移动光标 / 内容变化时同步预览滚动
      cm.on('cursorActivity', onCursorActivity)
      cm.on('change', onEditorChange)
      return () => {
        try {
          cm?.off('cursorActivity', onCursorActivity)
          cm?.off('change', onEditorChange)
        } catch {
          /* 实例已销毁则忽略 */
        }
        cm = null
        rootEl = null
      }
    },
  },
]

function getProcessorInstance() {
  if (!processor) {
    processor = getProcessor({
      plugins: createMarkdownPlugins(),
      sanitize: getSanitize(),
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

// ── 光标跟随：源码光标移动/编辑时，预览滚动到对应块（Typora 式）──
let cursorSyncTimer: number | null = null
let lastCursorBlock = -1

// 解析 hast，返回光标行所属的顶层块索引；找不到返回 -1
function blockIndexAtCursor(): number {
  if (!cm) return -1
  const cursorLine = cm.getCursor().line // 0-based
  let elements: any[] = []
  try {
    const file = getProcessorInstance().processSync(cm.getValue())
    elements = (file.result?.children ?? []).filter((v: any) => v.type === 'element')
  } catch {
    return -1
  }
  let idx = -1
  for (let i = 0; i < elements.length; i++) {
    const p = elements[i]?.position
    if (!p?.start?.line) continue
    // remark 行号为 1-based：光标行落在块范围内则记录，超出后停止
    if (p.start.line - 1 <= cursorLine) idx = i
    else break
  }
  return idx
}

// 将预览滚动到第 idx 个顶层块（若该块不在可视区内则滚动到其顶部）
// 注意：bytemd 自带滚动同步（preview scroll → editor scroll），平滑滚动会多次触发、
// 反复带动编辑区；这里用一次性定位，避免抖动
function scrollPreviewToBlock(idx: number) {
  if (!previewBody) return
  const scrollBox = previewBody.parentElement // .bytemd-preview（滚动容器）
  if (!scrollBox) return
  const blocks = Array.from(previewBody.children).filter((n) => n instanceof HTMLElement)
  if (idx < 0 || idx >= blocks.length) return
  const target = blocks[idx] as HTMLElement
  const boxRect = scrollBox.getBoundingClientRect()
  const tRect = target.getBoundingClientRect()
  // 目标块顶部相对滚动容器的内容坐标
  const relTop = tRect.top - boxRect.top + scrollBox.scrollTop
  const top = relTop - 10
  if (Math.abs(scrollBox.scrollTop - top) > 4) {
    scrollBox.scrollTop = top
  }
}

function onCursorActivity() {
  if (cursorSyncTimer !== null) window.clearTimeout(cursorSyncTimer)
  cursorSyncTimer = window.setTimeout(() => {
    cursorSyncTimer = null
    if (!cm) return
    const idx = blockIndexAtCursor()
    if (idx < 0) return
    if (idx !== lastCursorBlock) {
      lastCursorBlock = idx
      scrollPreviewToBlock(idx)
      return
    }
    // 同一块内（如长块中间编辑）：仅在整块完全滚出视野时拉回一次
    const scrollBox = previewBody?.parentElement
    const block = previewBody?.children[idx] as HTMLElement | undefined
    if (scrollBox && block) {
      const bRect = scrollBox.getBoundingClientRect()
      const elRect = block.getBoundingClientRect()
      const intersects = elRect.bottom > bRect.top && elRect.top < bRect.bottom
      if (!intersects) scrollPreviewToBlock(idx)
    }
  }, 90) // 轻微防抖，避免输入时高频触发
}

function onEditorChange() {
  // 内容变化后预览有 150ms 防抖渲染，等渲染完再校正一次光标位置
  if (!cm) return
  if (cursorSyncTimer !== null) window.clearTimeout(cursorSyncTimer)
  cursorSyncTimer = window.setTimeout(() => {
    cursorSyncTimer = null
    const idx = blockIndexAtCursor()
    if (idx >= 0 && idx !== lastCursorBlock) {
      lastCursorBlock = idx
      scrollPreviewToBlock(idx)
    }
  }, 260) // previewDebounce(150) + 余量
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
      sanitize: getSanitize(),
      // 中文界面，Write 标签显示为「代码」，字数标签显示为「词数」
      locale: { ...zh_Hans, write: '代码', words: '词数' },
      // 图片上传：本地上传（选择文件/拖拽/粘贴均走这里）
      uploadImages: (files: File[]) => uploadImageFiles(files),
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
    // 复用详情页同一套 .md-body 排版样式（预览与文章正文观感一致）
    previewBody?.classList.add('md-body')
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
  <div v-if="uploadError" class="md-upload-error" role="alert">
    <span>{{ uploadError }}</span>
    <button type="button" title="关闭提示" @click="uploadError = ''">×</button>
  </div>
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
.md-upload-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  padding: 8px 12px;
  border: 1px solid var(--danger);
  border-radius: 8px;
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 13px;
  line-height: 1.5;
}

.md-upload-error button {
  border: none;
  background: none;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
  flex-shrink: 0;
}

/* ── 编辑区 ── */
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
