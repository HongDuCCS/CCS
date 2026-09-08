<script setup lang="ts">
// 文档中心
// - /docs（无参数）：文档卡片流首页（全部/我的），顶栏可新建文档
// - /docs/:id：阅读页（左文件树 | 中内容含封面/概括/大纲 | 右大纲）；作者/管理员可编辑
// - 编辑模式：Markdown 编辑 + 封面/概括设置，保存后返回阅读
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'
import DocTreeNode, { type DocNode, type DocTreeApi } from '@/components/DocTreeNode.vue'
import MarkdownViewer from '@/components/MarkdownViewer.vue'
import MarkdownEditor from '@/components/MarkdownEditor.vue'

export interface DocListItem extends DocNode {
  cover: string
  summary: string
  author_avatar: string | null
  created_at: string
}
interface DocDetail extends DocListItem {
  content: string
  author_signature: string | null
  author_role: string | null
}

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

// ── 状态 ──
const tree = ref<DocNode[]>([])
const loading = ref(true)
const error = ref('')
const current = ref<DocDetail | null>(null)
const editing = ref(false)
const expanded = ref<Set<number>>(new Set())
const editContent = ref('')
const editCover = ref('')
const editSummary = ref('')
const saving = ref(false)
const saveMsg = ref('')
const editError = ref('')
const createOpen = ref(false)
const createType = ref<'file' | 'folder'>('file')
const createParent = ref<number | null>(null)
const createName = ref('')
const creating = ref(false)
const renamingId = ref<number | null>(null)
const renameName = ref('')

// ── 首页文档流 ──
const feedItems = ref<DocListItem[]>([])
const feedLoading = ref(false)
const feedScope = ref<'all' | 'mine'>('all') // 我的 / 全部
const feedTotal = ref(0)
const feedPage = ref(1)
const FEED_SIZE = 12

// 大纲
interface TocItem {
  level: number
  text: string
  el: HTMLElement
}
const tocItems = ref<TocItem[]>([])
const activeToc = ref(-1)
const readContentRef = ref<HTMLElement | null>(null)
let tocObserver: MutationObserver | null = null
let tocTimer: number | null = null
let tocJumpUntil = 0

const currentId = computed(() => {
  const p = route.params.id
  return p ? Number(p) : null
})
const canCreate = computed(() => auth.isLoggedIn)

function canManageNode(n: DocNode) {
  return !!auth.user && (auth.isAdmin || n.author_id === auth.user.id)
}
const canManageCurrent = computed(() => !!current.value && canManageNode(current.value))

const activeNodeId = ref<number | null>(null)

const rootNodes = computed(() =>
  tree.value
    .filter((x) => x.parent_id === null)
    .sort((a, b) =>
      a.is_folder === b.is_folder ? a.title.localeCompare(b.title, 'zh-CN') : a.is_folder ? -1 : 1,
    ),
)

// ── 树操作 ──
function toggleFolder(id: number) {
  const s = new Set(expanded.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  expanded.value = s
}

async function loadTree() {
  try {
    const data = await api.get<{ items: DocNode[] }>('/api/docs')
    tree.value = data.items
  } catch (e) {
    error.value = (e as Error).message
  }
}

async function loadFeed(reset = true) {
  if (feedLoading.value) return
  if (reset) {
    feedPage.value = 1
    feedItems.value = []
  }
  feedLoading.value = true
  try {
    const q =
      feedScope.value === 'mine' && auth.user
        ? `?feed=1&author=${encodeURIComponent(auth.user.username)}&page=${feedPage.value}&pageSize=${FEED_SIZE}`
        : `?feed=1&page=${feedPage.value}&pageSize=${FEED_SIZE}`
    const data = await api.get<{ items: DocListItem[]; total: number }>(`/api/docs${q}`)
    feedItems.value = reset ? data.items : [...feedItems.value, ...data.items]
    feedTotal.value = data.total
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    feedLoading.value = false
  }
}

function switchScope(s: 'all' | 'mine') {
  if (feedScope.value === s) return
  feedScope.value = s
  loadFeed(true)
}

// ── 文档打开 ──
async function openDoc(id: number | null) {
  activeNodeId.value = id
  tocItems.value = []
  activeToc.value = -1
  if (id == null) {
    current.value = null
    editing.value = false
    return
  }
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ doc: DocDetail }>(`/api/docs/${id}`)
    current.value = data.doc
    if (data.doc.is_folder === 1) {
      expanded.value.add(id)
      router.replace({ name: 'docs' })
      current.value = null
      return
    }
    editContent.value = data.doc.content
    editCover.value = data.doc.cover
    editSummary.value = data.doc.summary
    editing.value = false
    saveMsg.value = ''
    // 展开祖先
    const ancestors = new Set<number>()
    let p = data.doc.parent_id
    while (p != null) {
      ancestors.add(p)
      const par = tree.value.find((n) => n.id === p)
      p = par?.parent_id ?? null
    }
    expanded.value = new Set([...expanded.value, ...ancestors])
    await nextTick()
    scanToc()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

async function clickNode(n: DocNode) {
  if (n.is_folder === 1) {
    toggleFolder(n.id)
    return
  }
  if (n.id !== current.value?.id) {
    router.push(`/docs/${n.id}`)
  } else if (canManageNode(n)) {
    enterEdit()
  }
}

// ── 大纲（与文章详情页一致：扫描标题、点击跳转、滚动高亮）──
function scanToc() {
  const root = readContentRef.value
  if (!root) return
  const heads = Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6'))
  const items: TocItem[] = []
  heads.forEach((h) => {
    const text = (h.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (!text) return
    items.push({ level: Number(h.tagName.slice(1)), text, el: h as HTMLElement })
  })
  tocItems.value = items
  updateActiveToc()
}

function scheduleTocScan() {
  if (tocTimer !== null) window.clearTimeout(tocTimer)
  tocTimer = window.setTimeout(() => {
    tocTimer = null
    scanToc()
  }, 150)
}

function updateActiveToc() {
  if (Date.now() < tocJumpUntil) return
  const items = tocItems.value
  if (!items.length) {
    activeToc.value = -1
    return
  }
  const probeY = window.scrollY + 110
  let cur = -1
  for (let i = 0; i < items.length; i++) {
    const top = items[i].el.getBoundingClientRect().top + window.scrollY
    if (top <= probeY) cur = i
    else break
  }
  activeToc.value = cur
}

function onTocScroll() {
  if (tocRaf) cancelAnimationFrame(tocRaf)
  tocRaf = requestAnimationFrame(() => {
    tocRaf = 0
    updateActiveToc()
  })
}
let tocRaf = 0

function jumpToHeading(item: TocItem) {
  tocJumpUntil = Date.now() + 700
  activeToc.value = tocItems.value.indexOf(item)
  item.el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function initTocObserver() {
  if (tocObserver || !readContentRef.value) return
  tocObserver = new MutationObserver(() => scheduleTocScan())
  tocObserver.observe(readContentRef.value, { childList: true, subtree: true })
}

// ── 编辑 ──
function enterEdit() {
  if (!current.value || current.value.is_folder === 1 || !canManageCurrent.value) return
  editContent.value = current.value.content
  editCover.value = current.value.cover
  editSummary.value = current.value.summary
  editError.value = ''
  editing.value = true
}

async function saveDoc() {
  if (!current.value) return
  saving.value = true
  editError.value = ''
  try {
    await api.patch(`/api/docs/${current.value.id}`, {
      content: editContent.value,
      cover: editCover.value.trim(),
      summary: editSummary.value.trim(),
    })
    current.value = {
      ...current.value,
      content: editContent.value,
      cover: editCover.value.trim(),
      summary: editSummary.value.trim(),
    }
    editing.value = false
    saveMsg.value = '已保存 ✓'
    setTimeout(() => (saveMsg.value = ''), 2500)
    await nextTick()
    scanToc()
  } catch (e) {
    editError.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

// 封面上传
const coverInput = ref<HTMLInputElement | null>(null)
const coverUploading = ref(false)
async function onPickCover(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  coverUploading.value = true
  editError.value = ''
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? '上传失败')
    editCover.value = data.url
  } catch (err) {
    editError.value = (err as Error).message
  } finally {
    coverUploading.value = false
  }
}

// ── 新建 ──
function openCreate(type: 'file' | 'folder', parentId: number | null) {
  createType.value = type
  createParent.value = parentId
  createName.value = ''
  editError.value = ''
  createOpen.value = true
}

async function doCreate() {
  const title = createName.value.trim()
  if (!title || creating.value) return
  creating.value = true
  editError.value = ''
  try {
    const res = await api.post<{ ok: boolean; id: number }>('/api/docs', {
      title,
      is_folder: createType.value === 'folder',
      parent_id: createParent.value,
      content: '',
    })
    createOpen.value = false
    if (createParent.value != null) expanded.value.add(createParent.value)
    await loadTree()
    if (createType.value === 'file') {
      await openDoc(res.id)
      editing.value = true
    } else {
      await loadFeed(true)
    }
  } catch (e) {
    editError.value = (e as Error).message
  } finally {
    creating.value = false
  }
}

// ── 重命名 / 删除 ──
function startRename(n: DocNode) {
  renamingId.value = n.id
  renameName.value = n.title
}

async function doRename() {
  if (renamingId.value == null) return
  const title = renameName.value.trim()
  if (!title) {
    renamingId.value = null
    return
  }
  const id = renamingId.value
  renamingId.value = null
  try {
    await api.patch(`/api/docs/${id}`, { title })
    if (current.value?.id === id) current.value = { ...current.value, title }
    await loadTree()
    await loadFeed(true)
  } catch (e) {
    editError.value = (e as Error).message
  }
}

async function removeNode(n: DocNode) {
  const what = n.is_folder === 1 ? `文件夹「${n.title}」及其全部内容` : `文档「${n.title}」`
  if (!confirm(`确定删除${what}吗？此操作不可恢复。`)) return
  try {
    await api.delete(`/api/docs/${n.id}`)
    if (current.value?.id === n.id) {
      current.value = null
      editing.value = false
    }
    await loadTree()
    await loadFeed(true)
  } catch (e) {
    editError.value = (e as Error).message
  }
}

// ── 评论区 ──
interface DocComment {
  id: number
  parent_id: number | null
  content: string
  created_at: string
  username: string
  nickname: string
  avatar: string
}
const docComments = ref<DocComment[]>([])
const commentText = ref('')
const commenting = ref(false)
const commentError = ref('')
const replyTo = ref<DocComment | null>(null)
// 评论弹窗开关（与文章评论区一致）
const commentsModal = ref(false)

function openDocComments() {
  commentsModal.value = true
  commentError.value = ''
  replyTo.value = null
  commentText.value = ''
  loadDocComments()
}

const topDocComments = computed(() => docComments.value.filter((c) => c.parent_id === null))

function repliesOf(rootId: number): DocComment[] {
  const chain = new Map<number | null, DocComment[]>()
  for (const c of docComments.value) {
    if (!chain.has(c.parent_id)) chain.set(c.parent_id, [])
    chain.get(c.parent_id)!.push(c)
  }
  const out: DocComment[] = []
  const stack = [rootId]
  while (stack.length) {
    const pid = stack.pop()!
    for (const c of chain.get(pid) ?? []) {
      out.push(c)
      stack.push(c.id)
    }
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

function parentOfComment(c: DocComment): DocComment | null {
  if (!c.parent_id) return null
  return docComments.value.find((x) => x.id === c.parent_id) ?? null
}

function canDeleteDocComment(c: DocComment) {
  if (!auth.isLoggedIn) return false
  if (auth.isAdmin) return true
  if (auth.user?.username === c.username) return true
  return !!current.value && auth.user?.username === current.value.author_username
}

async function loadDocComments() {
  if (!current.value) return
  try {
    const data = await api.get<{ items: DocComment[] }>(`/api/docs/${current.value.id}/comments`)
    docComments.value = data.items
  } catch {
    docComments.value = []
  }
}

function startReplyComment(c: DocComment) {
  replyTo.value = c
  commentError.value = ''
  requestAnimationFrame(() => {
    const ta = document.querySelector<HTMLTextAreaElement>('.doc-comment-box textarea')
    ta?.focus()
  })
}

async function postDocComment() {
  if (!current.value) return
  commentError.value = ''
  const content = commentText.value.trim()
  if (!content) {
    commentError.value = '评论内容不能为空'
    return
  }
  commenting.value = true
  try {
    await api.post(`/api/docs/${current.value.id}/comments`, {
      content,
      parent_id: replyTo.value?.id ?? null,
    })
    commentText.value = ''
    replyTo.value = null
    await loadDocComments()
  } catch (e) {
    commentError.value = (e as Error).message
  } finally {
    commenting.value = false
  }
}

async function removeDocComment(c: DocComment) {
  if (!confirm('确定删除这条评论吗？')) return
  try {
    await api.delete(`/api/doc-comments/${c.id}`)
    await loadDocComments()
  } catch (e) {
    commentError.value = (e as Error).message
  }
}

function fmtTime(iso: string) {
  const d = Date.now() - new Date(iso).getTime()
  if (d < 60_000) return '刚刚'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} 分钟前`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} 小时前`
  if (d < 7 * 86_400_000) return `${Math.floor(d / 86_400_000)} 天前`
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

// provide 树 API
provide<DocTreeApi>('doc-tree', {
  tree,
  expanded,
  activeId: activeNodeId,
  canManageNode,
  renamingId,
  renameName,
  toggleFolder,
  clickNode,
  openCreate,
  startRename,
  doRename,
  removeNode,
})

watch(
  () => route.params.id,
  async (id) => {
    const nid = id ? Number(id) : null
    await openDoc(nid)
    if (nid == null) loadFeed(true)
  },
)

watch(
  () => current.value?.id,
  async (id) => {
    if (id != null) {
      await loadDocComments()
    }
  },
)

onMounted(async () => {
  loading.value = true
  window.addEventListener('scroll', onTocScroll, { passive: true })
  try {
    await loadTree()
    await openDoc(currentId.value)
    if (currentId.value == null) await loadFeed(true)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onTocScroll)
  tocObserver?.disconnect()
  if (tocTimer !== null) window.clearTimeout(tocTimer)
  if (tocRaf) cancelAnimationFrame(tocRaf)
})

// 阅读内容渲染完成后扫描大纲
watch(
  () => [current.value?.content, editing.value],
  async () => {
    if (current.value && !editing.value) {
      await nextTick()
      initTocObserver()
      scanToc()
    }
  },
)
</script>

<template>
  <div class="container docs-wide">
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <!-- ── 文档首页：卡片流 + 文件树管理 ── -->
    <div v-if="currentId == null" class="docs-home">
      <div class="docs-home-head">
        <h1 class="docs-home-title">📚 文档中心</h1>
        <div v-if="canCreate" class="docs-home-actions">
          <button class="btn btn-sm" @click="openCreate('file', null)"><Icon name="plus" :size="13" /> 新建文档</button>
          <button class="btn btn-sm" @click="openCreate('folder', null)"><Icon name="folder" :size="12" /> 新建文件夹</button>
        </div>
      </div>
      <p class="muted docs-home-sub">每个人都能创建自己的文档；作者与管理员可编辑</p>

      <!-- 视图切换 -->
      <div class="docs-tabs">
        <button class="docs-tab" :class="{ active: feedScope === 'all' }" @click="switchScope('all')">
          全部文档（{{ feedTotal }}）
        </button>
        <button v-if="auth.isLoggedIn" class="docs-tab" :class="{ active: feedScope === 'mine' }" @click="switchScope('mine')">
          我的文档
        </button>
      </div>

      <!-- 卡片流 -->
      <div v-if="feedLoading && !feedItems.length" class="loading"><span class="spinner"></span></div>
      <div v-else-if="!feedItems.length" class="card empty docs-home-empty">
        还没有文档，点击上方「新建文档」创建第一篇吧
      </div>
      <div v-else class="doc-grid">
        <router-link v-for="d in feedItems" :key="d.id" :to="`/docs/${d.id}`" class="card doc-card">
          <div v-if="d.cover" class="doc-card-cover">
            <img :src="d.cover" alt="" loading="lazy" decoding="async" />
          </div>
          <div v-else class="doc-card-cover doc-card-cover-plain">
            <Icon name="fileText" :size="30" />
          </div>
          <div class="doc-card-body">
            <h3 class="doc-card-title">{{ d.title }}</h3>
            <p v-if="d.summary" class="doc-card-summary">{{ d.summary }}</p>
            <div class="doc-card-meta">
              <span class="doc-card-author">
                <img v-if="d.author_avatar" :src="d.author_avatar" class="doc-card-avatar" alt="" loading="lazy" decoding="async" />
                <span v-else class="doc-card-avatar doc-card-avatar-fallback">{{ d.author_name.slice(0, 1) }}</span>
                {{ d.author_name }}
              </span>
              <span class="muted">{{ fmtTime(d.updated_at) }}</span>
            </div>
          </div>
        </router-link>
      </div>
    </div>

    <!-- ── 阅读/编辑：树 + 内容（+ 大纲） ── -->
    <div v-else class="docs-layout" :class="{ 'has-toc': current && !editing }">
      <!-- 左：文件树 -->
      <aside class="docs-side">
        <div class="docs-side-head">
          <span class="docs-side-title">📚 文档</span>
          <div v-if="canCreate" class="docs-create-actions">
            <button class="docs-icon-btn" type="button" title="新建文件" @click="openCreate('file', null)">
              <Icon name="plus" :size="13" />
              文件
            </button>
            <button class="docs-icon-btn" type="button" title="新建文件夹" @click="openCreate('folder', null)">
              <Icon name="folder" :size="12" />
              文件夹
            </button>
          </div>
        </div>

        <div v-if="!loading && !tree.length" class="docs-empty muted">
          还没有任何文档<br />登录后可新建文件或文件夹
        </div>

        <nav v-else class="docs-tree">
          <DocTreeNode v-for="n in rootNodes" :key="n.id" :node="n" :depth="0" />
        </nav>
      </aside>

      <!-- 中：内容 -->
      <main class="docs-main">
        <div v-if="loading" class="loading"><span class="spinner"></span></div>

        <!-- 编辑模式 -->
        <div v-else-if="editing && current" class="docs-edit">
          <div class="docs-edit-head">
            <h1 class="docs-title" style="margin-bottom: 0">{{ current.title }}</h1>
            <div class="docs-edit-actions">
              <button class="btn btn-sm btn-primary" :disabled="saving" @click="saveDoc">
                {{ saving ? '保存中…' : '保存' }}
              </button>
              <button class="btn btn-sm" @click="editing = false">取消</button>
            </div>
          </div>
          <div v-if="saveMsg" class="alert alert-success" style="margin-bottom: 10px">{{ saveMsg }}</div>
          <div v-if="editError" class="alert alert-error" style="margin-bottom: 10px">{{ editError }}</div>

          <!-- 元信息：封面 + 概括 -->
          <div class="docs-edit-meta card">
            <div class="form-item">
              <label>封面图（可选）</label>
              <div class="cover-row">
                <input v-model="editCover" class="input" placeholder="图片 URL，或点击右侧上传" />
                <button class="btn btn-sm" type="button" :disabled="coverUploading" @click="coverInput?.click()">
                  {{ coverUploading ? '上传中…' : '上传图片' }}
                </button>
                <input ref="coverInput" type="file" accept="image/*" hidden @change="onPickCover" />
              </div>
              <img v-if="editCover" :src="editCover" class="cover-preview" alt="封面预览" loading="lazy" />
            </div>
            <div class="form-item" style="margin-bottom: 0">
              <label>概括（可选，首页卡片展示）</label>
              <input v-model="editSummary" class="input" placeholder="一句话介绍这份文档" maxlength="300" />
            </div>
          </div>

          <MarkdownEditor v-model="editContent" />
        </div>

        <!-- 阅读模式 -->
        <div v-else-if="current" class="docs-read">
          <div v-if="current.cover" class="docs-cover">
            <img :src="current.cover" alt="" />
          </div>
          <h1 class="docs-title">{{ current.title }}</h1>

          <!-- 作者信息条（文章式） -->
          <div class="docs-author-bar">
            <router-link :to="`/user/${current.author_username}`" class="docs-author-link">
              <img
                v-if="current.author_avatar"
                :src="current.author_avatar"
                class="docs-bar-avatar"
                alt=""
                loading="lazy"
                decoding="async"
              />
              <span v-else class="docs-bar-avatar docs-bar-avatar-fallback">
                {{ current.author_name.slice(0, 1) }}
              </span>
              <span class="docs-bar-info">
                <span class="docs-bar-name">
                  {{ current.author_name }}
                  <span
                    class="badge"
                    :class="current.author_role === 'admin' ? 'badge-blue' : 'badge-gray'"
                  >
                    {{ current.author_role === 'admin' ? '管理员' : '成员' }}
                  </span>
                </span>
                <span class="mono docs-bar-username">@{{ current.author_username }}</span>
              </span>
            </router-link>
            <p v-if="current.author_signature" class="docs-bar-signature">
              {{ current.author_signature }}
            </p>
            <span class="muted docs-bar-time">更新于 {{ fmtTime(current.updated_at) }}</span>
            <span class="docs-bar-actions">
              <button class="btn btn-sm" type="button" @click="openDocComments">
                <Icon name="message" :size="14" />
                查看评论
                <span v-if="docComments.length" class="comments-count">{{ docComments.length }}</span>
              </button>
              <button v-if="canManageCurrent" class="btn btn-sm btn-primary" @click="enterEdit">
                <Icon name="pen" :size="13" />
                编辑
              </button>
            </span>
          </div>

          <p v-if="current.summary" class="docs-summary">{{ current.summary }}</p>
          <div ref="readContentRef" class="docs-content">
            <MarkdownViewer :content="current.content || '（空白文档）'" />
          </div>
        </div>
      </main>

      <!-- 右：大纲（阅读模式，与文章一致） -->
      <aside v-if="current && !editing && tocItems.length" class="docs-toc-side">
        <p class="toc-title">本页大纲</p>
        <nav class="toc-nav">
          <a
            v-for="(item, i) in tocItems"
            :key="i"
            href="#"
            class="toc-item"
            :class="{ active: i === activeToc }"
            :style="{ paddingLeft: `${8 + (item.level - 1) * 14}px` }"
            :title="item.text"
            @click.prevent="jumpToHeading(item)"
          >
            {{ item.text }}
          </a>
        </nav>
      </aside>
    </div>

    <!-- 评论弹窗（与文章评论区一致） -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="commentsModal" class="cm-mask" @click.self="commentsModal = false">
          <div class="cm-modal">
            <div class="cm-head">
              <h3>
                评论
                <span v-if="docComments.length" class="comments-count">{{ docComments.length }}</span>
              </h3>
              <button class="cm-close" type="button" title="关闭（Esc）" @click="commentsModal = false">
                <Icon name="x" :size="18" />
              </button>
            </div>

            <div v-if="commentError" class="alert alert-error" style="margin: 0 22px 10px; padding: 8px 12px; font-size: 13px">
              {{ commentError }}
            </div>

            <div class="cm-body">
              <div v-if="!docComments.length" class="muted docs-comments-empty">还没有评论，来抢沙发～</div>
              <ul v-else class="doc-comment-list">
                <li v-for="c in topDocComments" :key="c.id" class="doc-comment">
                  <router-link :to="`/user/${c.username}`" class="doc-comment-avatar-link">
                    <img v-if="c.avatar" :src="c.avatar" class="doc-comment-avatar" alt="" loading="lazy" decoding="async" />
                    <span v-else class="doc-comment-avatar doc-comment-avatar-fallback">{{ c.nickname.slice(0, 1) }}</span>
                  </router-link>
                  <div class="doc-comment-body">
                    <div class="doc-comment-head">
                      <router-link :to="`/user/${c.username}`" class="doc-comment-nick">{{ c.nickname }}</router-link>
                      <span class="muted">{{ fmtTime(c.created_at) }}</span>
                      <button v-if="canDeleteDocComment(c)" class="doc-comment-del" type="button" title="删除" @click="removeDocComment(c)">
                        <Icon name="x" :size="12" />
                      </button>
                    </div>
                    <p class="doc-comment-content">{{ c.content }}</p>
                    <button v-if="auth.isLoggedIn" class="reply-btn" type="button" @click="startReplyComment(c)">
                      <Icon name="message" :size="12" />
                      回复
                    </button>

                    <ul v-if="repliesOf(c.id).length" class="doc-reply-list">
                      <li v-for="r in repliesOf(c.id)" :key="r.id" class="doc-comment">
                        <router-link :to="`/user/${r.username}`" class="doc-comment-avatar-link">
                          <img v-if="r.avatar" :src="r.avatar" class="doc-comment-avatar doc-comment-avatar-sm" alt="" loading="lazy" decoding="async" />
                          <span v-else class="doc-comment-avatar doc-comment-avatar-sm doc-comment-avatar-fallback">{{ r.nickname.slice(0, 1) }}</span>
                        </router-link>
                        <div class="doc-comment-body">
                          <div class="doc-comment-head">
                            <router-link :to="`/user/${r.username}`" class="doc-comment-nick">{{ r.nickname }}</router-link>
                            <span class="muted">{{ fmtTime(r.created_at) }}</span>
                            <button v-if="canDeleteDocComment(r)" class="doc-comment-del" type="button" title="删除" @click="removeDocComment(r)">
                              <Icon name="x" :size="12" />
                            </button>
                          </div>
                          <p class="doc-comment-content">
                            <template v-if="parentOfComment(r)">
                              回复
                              <router-link :to="`/user/${parentOfComment(r)!.username}`" class="reply-at-link"
                                >@{{ parentOfComment(r)!.nickname }}</router-link
                              >：
                            </template>
                            {{ r.content }}
                          </p>
                        </div>
                      </li>
                    </ul>
                  </div>
                </li>
              </ul>
            </div>

            <div class="cm-foot">
              <template v-if="auth.isLoggedIn">
                <div v-if="replyTo" class="doc-reply-target">
                  <span>回复 @{{ replyTo.nickname }}</span>
                  <button class="reply-cancel" type="button" @click="replyTo = null">
                    <Icon name="x" :size="13" />
                  </button>
                </div>
                <textarea
                  v-model="commentText"
                  class="textarea"
                  style="min-height: 60px; font-size: 13.5px"
                  :placeholder="replyTo ? `回复 @${replyTo.nickname}…` : '友善发言，理性讨论…'"
                  maxlength="500"
                  @keydown.ctrl.enter="postDocComment"
                />
                <div class="doc-comment-submit">
                  <span class="muted" style="font-size: 12px">Ctrl+Enter 快捷发表</span>
                  <button class="btn btn-sm btn-primary" :disabled="commenting" @click="postDocComment">
                    {{ commenting ? '发表中…' : replyTo ? '回复' : '发表评论' }}
                  </button>
                </div>
              </template>
              <div v-else class="muted" style="font-size: 13.5px; text-align: center; padding: 14px 0">
                <router-link to="/login">登录</router-link> 后参与评论
              </div>
            </div>
          </div>
        </div>
      </transition>
    </teleport>

    <!-- 新建弹窗 -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="createOpen" class="create-mask" @click.self="createOpen = false">
          <div class="create-modal">
            <h3>{{ createType === 'folder' ? '新建文件夹' : '新建文档' }}</h3>
            <p class="muted" style="font-size: 13px; margin: 4px 0 12px">
              {{ createParent == null ? '创建在文档根目录' : '创建在所选文件夹内' }}
            </p>
            <input
              v-model="createName"
              class="input"
              :placeholder="createType === 'folder' ? '文件夹名称' : '文档名称（如 使用指南）'"
              maxlength="60"
              autofocus
              @keyup.enter="doCreate"
            />
            <div v-if="editError" class="alert alert-error" style="margin-top: 10px">{{ editError }}</div>
            <div class="create-actions">
              <button class="btn btn-primary" :disabled="creating || !createName.trim()" @click="doCreate">
                {{ creating ? '创建中…' : '创建' }}
              </button>
              <button class="btn" @click="createOpen = false">取消</button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>
  </div>
</template>

<style scoped>
.docs-wide {
  max-width: 1500px;
}

/* ── 首页：卡片流 ── */
.docs-home-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin: 8px 0 4px;
}

.docs-home-title {
  font-size: 24px;
  font-weight: 800;
}

.docs-home-actions {
  display: flex;
  gap: 8px;
}

.docs-home-sub {
  font-size: 13px;
  margin-bottom: 16px;
}

.docs-tabs {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 18px;
}

.docs-tab {
  border: none;
  background: none;
  padding: 8px 16px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-3);
  cursor: pointer;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  transition: color 0.15s, border-color 0.15s;
}

.docs-tab:hover {
  color: var(--text);
}

.docs-tab.active {
  color: var(--brand);
  border-bottom-color: var(--brand);
}

.doc-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
}

.doc-card {
  overflow: hidden;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  padding: 0;
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
  color: var(--text);
}

.doc-card:hover {
  transform: translateY(-3px);
  border-color: var(--brand);
  text-decoration: none;
  box-shadow: var(--shadow), 0 10px 24px rgba(37, 99, 235, 0.12);
}

.doc-card-cover {
  aspect-ratio: 16 / 8;
  overflow: hidden;
  background: var(--bg-soft);
}

.doc-card-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.doc-card-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  background: linear-gradient(135deg, var(--navy-light), var(--brand-light));
}

.doc-card-body {
  padding: 14px 16px 16px;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.doc-card-title {
  font-size: 15.5px;
  font-weight: 700;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.doc-card-summary {
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  flex: 1;
}

.doc-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  margin-top: 6px;
}

.doc-card-author {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  min-width: 0;
}

.doc-card-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border);
}

.doc-card-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
}

.docs-home-empty {
  text-align: center;
  padding: 60px 20px;
}

/* ── 阅读/编辑布局 ── */
.docs-layout {
  display: grid;
  grid-template-columns: 290px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.docs-layout.has-toc {
  grid-template-columns: 260px minmax(0, 1fr) 200px;
}

/* 左侧文件树 */
.docs-side {
  position: sticky;
  top: 66px;
  max-height: calc(100vh - 90px);
  overflow-y: auto;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 12px 8px 16px;
}

.docs-side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px 10px;
}

.docs-side-title {
  font-size: 15px;
  font-weight: 800;
}

.docs-create-actions {
  display: flex;
  gap: 6px;
}

.docs-icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--border);
  background: var(--bg-soft);
  color: var(--text-2);
  border-radius: 7px;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.15s;
}

.docs-icon-btn:hover {
  border-color: var(--brand);
  color: var(--brand);
  background: var(--brand-light);
}

.docs-empty {
  text-align: center;
  font-size: 13px;
  padding: 30px 10px;
  line-height: 1.9;
}

.docs-tree {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

/* 右侧内容 */
.docs-main {
  min-width: 0;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 28px 34px;
}

.docs-cover {
  border-radius: 12px;
  overflow: hidden;
  margin-bottom: 18px;
}

.docs-cover img {
  width: 100%;
  max-height: 320px;
  object-fit: cover;
  display: block;
}

.docs-title {
  font-size: 26px;
  font-weight: 800;
  line-height: 1.4;
  word-break: break-word;
  margin-bottom: 10px;
}

/* 作者信息条（文章式，展示在文档上方） */
.docs-author-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 0;
  border-bottom: 1px solid var(--border);
  margin-bottom: 14px;
}

.docs-author-link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
  text-decoration: none;
  min-width: 0;
}

.docs-author-link:hover {
  text-decoration: none;
}

.docs-author-link:hover .docs-bar-name {
  color: var(--brand);
}

.docs-bar-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--card);
  box-shadow: 0 0 0 1px var(--border);
  flex-shrink: 0;
}

.docs-bar-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.docs-bar-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.docs-bar-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 700;
}

.docs-bar-username {
  font-size: 12px;
  color: var(--text-3);
}

.docs-bar-signature {
  flex: 1;
  min-width: 140px;
  font-size: 13px;
  color: var(--text-2);
  background: var(--bg-soft);
  border-radius: 8px;
  padding: 6px 12px;
  line-height: 1.6;
  word-break: break-word;
}

.docs-bar-time {
  font-size: 12px;
}

.docs-bar-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

.docs-summary {
  background: var(--bg-soft);
  border-left: 3px solid var(--brand);
  padding: 10px 14px;
  border-radius: 0 8px 8px 0;
  color: var(--text-2);
  font-size: 13.5px;
  line-height: 1.8;
  margin-bottom: 16px;
}

.docs-content {
  word-break: break-word;
}

/* 大纲（右栏） */
.docs-toc-side {
  position: sticky;
  top: 66px;
  max-height: calc(100vh - 90px);
  overflow-y: auto;
}

.toc-title {
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.8px;
  text-transform: uppercase;
  color: var(--text-3);
  margin: 2px 10px 8px;
}

.toc-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.toc-item {
  display: block;
  border: none;
  background: transparent;
  text-align: left;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--text-2);
  padding: 3px 8px 3px 10px;
  border-radius: 5px;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: inset 2px 0 0 0 transparent;
  transition: color 0.15s, box-shadow 0.15s, background-color 0.15s;
}

.toc-item:hover {
  background: var(--bg-soft);
  color: var(--text);
  box-shadow: inset 2px 0 0 0 var(--text-3);
}

.toc-item.active {
  color: var(--brand);
  background: var(--brand-light);
  font-weight: 600;
  box-shadow: inset 2px 0 0 0 var(--brand);
}

/* 编辑元信息 */
.docs-edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.docs-edit-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.docs-edit-meta {
  padding: 14px 16px;
  margin-bottom: 14px;
}

.cover-row {
  display: flex;
  gap: 8px;
}

.cover-row .input {
  flex: 1;
}

.cover-preview {
  max-width: 220px;
  max-height: 110px;
  object-fit: cover;
  border-radius: 8px;
  margin-top: 8px;
  border: 1px solid var(--border);
}

/* 评论区 */
.comments-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  padding: 0 7px;
  height: 20px;
  border-radius: 999px;
  background: var(--brand-light);
  color: var(--brand);
  font-size: 12px;
  font-weight: 700;
}

.docs-comments-empty {
  text-align: center;
  font-size: 13.5px;
  padding: 26px 0;
}

.doc-comment-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.doc-comment {
  display: flex;
  gap: 10px;
}

.doc-comment-avatar-link {
  flex-shrink: 0;
  line-height: 0;
}

.doc-comment-avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--border);
}

.doc-comment-avatar-sm {
  width: 24px;
  height: 24px;
  font-size: 11px;
}

.doc-comment-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.doc-comment-body {
  flex: 1;
  min-width: 0;
}

.doc-comment-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.doc-comment-nick {
  font-weight: 600;
  color: var(--text);
  font-size: 12.5px;
}

.doc-comment-nick:hover {
  color: var(--brand);
  text-decoration: none;
}

.doc-comment-del {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  background: none;
  color: var(--text-3);
  border-radius: 5px;
  cursor: pointer;
}

.doc-comment-del:hover {
  background: var(--danger-bg);
  color: var(--danger);
}

.doc-comment-content {
  font-size: 13.5px;
  line-height: 1.7;
  margin-top: 3px;
  word-break: break-word;
}

.reply-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  padding: 2px 8px;
  border: none;
  background: none;
  color: var(--text-3);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  border-radius: 6px;
  transition: color 0.15s, background-color 0.15s;
}

.reply-btn:hover {
  color: var(--brand);
  background: var(--brand-light);
}

.reply-at-link {
  color: var(--brand);
  font-weight: 600;
}

.doc-reply-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 8px 0 2px 38px;
  padding: 8px 12px;
  background: var(--bg-soft);
  border-radius: 10px;
}

.doc-comment-box {
  margin-top: 16px;
}

.doc-reply-target {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-2);
  background: var(--brand-light);
  border: 1px solid var(--brand);
  border-radius: 8px;
  padding: 6px 10px;
  margin-bottom: 8px;
}

.reply-cancel {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  background: none;
  color: var(--text-3);
  border-radius: 5px;
  cursor: pointer;
}

.reply-cancel:hover {
  background: var(--danger-bg);
  color: var(--danger);
}

.doc-comment-submit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
}

/* ── 评论弹窗（与文章评论区一致）── */
.cm-mask {
  position: fixed;
  inset: 0;
  background: rgba(10, 16, 30, 0.55);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 400;
  padding: 20px;
}

.cm-modal {
  width: 100%;
  max-width: 560px;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.3);
  overflow: hidden;
}

.cm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 22px;
}

.cm-head h3 {
  font-size: 16px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 8px;
}

.cm-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  background: none;
  color: var(--text-3);
  border-radius: 8px;
  cursor: pointer;
}

.cm-close:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.cm-body {
  flex: 1;
  overflow-y: auto;
  padding: 4px 22px 14px;
  min-height: 120px;
}

.cm-foot {
  border-top: 1px solid var(--border);
  padding: 14px 22px 18px;
  background: var(--bg-soft);
}

/* 弹窗内评论列表复用 doc-comment-* 样式 */
.cm-body .doc-comment-list {
  padding: 6px 0;
}

/* 弹窗过渡 */
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.22s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-active .cm-modal,
.modal-leave-active .cm-modal {
  transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
}

.modal-enter-from .cm-modal,
.modal-leave-to .cm-modal {
  transform: scale(0.94) translateY(12px);
  opacity: 0;
}

/* 新建弹窗 */
.create-mask {
  position: fixed;
  inset: 0;
  background: rgba(10, 16, 30, 0.55);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 400;
  padding: 20px;
}

.create-modal {
  width: 100%;
  max-width: 420px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 24px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.3);
}

.create-modal h3 {
  font-size: 17px;
  font-weight: 700;
}

.create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}
</style>
