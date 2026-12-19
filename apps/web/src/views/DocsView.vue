<script setup lang="ts">
// 文档中心
// - /docs：顶层「文档」卡片流（全部/我的）；点“新建文档”创建一篇独立文档（容器，可命名+封面+概括）
// - /docs/:id：该文档的工作台——文档头（封面/作者/设置/删除）+ 左侧本篇文档自己的文件树
//               （文件=内容页，文件夹=归档），文件正文带大纲/评论；每篇文档彼此独立，互不合并
// - ?file=：直接定位某篇文件（内容页）；文件/内部文件夹的旧链接会自动跳到所属文档
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'
import DocTreeNode, { type DocNode, type DocTreeApi } from '@/components/DocTreeNode.vue'
import GradualBlur from '@/components/GradualBlur.vue'
import { generateAvatar } from '@/utils/avatar'
import MarkdownViewer from '@/components/MarkdownViewer.vue'
import MarkdownEditor from '@/components/MarkdownEditor.vue'
import { scrollToElement } from '@/utils/scroll'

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
const tree = ref<DocNode[]>([]) // 整棵树（文档 + 内部文件/文件夹）
const loading = ref(true)
const error = ref('')
const doc = ref<DocDetail | null>(null) // 当前打开的顶层「文档」（容器）
const file = ref<DocDetail | null>(null) // 文档中正在查看/编辑的「文件」（内容页）
const editing = ref(false)
const expanded = ref<Set<number>>(new Set())
const editContent = ref('')
const saving = ref(false)
const saveMsg = ref('')
const editError = ref('')
const createOpen = ref(false)
const createType = ref<'doc' | 'file' | 'folder'>('doc')
const createParent = ref<number | null>(null)
const createName = ref('')
const createCover = ref('')
const createSummary = ref('')
const creating = ref(false)
const renamingId = ref<number | null>(null)
const renameName = ref('')
// 文档设置（改名/封面/概括）
const settingOpen = ref(false)
const settingName = ref('')
const settingCover = ref('')
const settingSummary = ref('')
const settingSaving = ref(false)
const coverBusy = ref(false)

// ── 首页文档流 ──
const feedItems = ref<DocListItem[]>([])
const feedLoading = ref(false)
const feedScope = ref<'all' | 'mine'>('all') // 我的 / 全部
const feedTotals = ref<{ all: number; mine: number }>({ all: 0, mine: 0 })
const feedError = ref('')
const feedFinished = ref(false)
const feedTotal = computed(() => feedTotals.value[feedScope.value])
const feedPage = ref(1)
const FEED_SIZE = 12
let feedSeq = 0
let fileSeq = 0
let routeSeq = 0

const currentId = computed(() => {
  const p = route.params.id
  return p ? Number(p) : null
})
const fileId = computed(() => {
  const f = route.query.file
  return f ? Number(f) : null
})
const canCreate = computed(() => auth.isLoggedIn)
const canManageDoc = computed(
  () => !!doc.value && !!auth.user && (auth.isAdmin || doc.value.author_id === auth.user.id),
)
const canManageFile = computed(
  () => !!file.value && !!auth.user && (auth.isAdmin || file.value.author_id === auth.user.id),
)

// 大纲
interface TocItem {
  level: number
  text: string
  el: HTMLElement
}
const tocItems = ref<TocItem[]>([])
const activeToc = ref(-1)
const tocNavRef = ref<HTMLElement | null>(null)
// 目录整体上下平移的量（负值=向上），让当前项停在屏幕竖直中部
const tocShift = ref(0)
const readContentRef = ref<HTMLElement | null>(null)
let tocObserver: MutationObserver | null = null
let tocTimer: number | null = null
let tocJumpUntil = 0

/**
 * 目录不限高度、条目平铺；用整体 translateY 让当前高亮项尽量落在屏幕竖直中间。
 */
function updateTocShift(index: number) {
  const nav = tocNavRef.value
  if (!nav) return
  if (index < 0) {
    tocShift.value = 0
    return
  }
  const el = nav.children[index] as HTMLElement | undefined
  if (!el) return
  const rawTop = nav.getBoundingClientRect().top - tocShift.value
  const centerY = window.innerHeight / 2
  const elCenter = el.offsetTop + el.offsetHeight / 2

  let shift = centerY - rawTop - elCenter
  shift = Math.min(0, shift) // 只向上推
  const navHeight = nav.offsetHeight
  const bottomKeep = 120
  const minShift = bottomKeep - rawTop - navHeight
  if (shift < minShift) shift = minShift
  tocShift.value = Math.min(0, shift)
}

function canManageNode(n: DocNode) {
  return !!auth.user && (auth.isAdmin || n.author_id === auth.user.id)
}
// 树中当前高亮的文件
const activeNodeId = computed<number | null>(() => file.value?.id ?? null)

// 本篇文档的直接子节点（工作台左侧树；仅属于当前文档，与其他文档完全隔离）
const docChildren = computed(() =>
  doc.value
    ? tree.value
        .filter((x) => x.parent_id === doc.value!.id)
        .sort((a, b) =>
          a.is_folder === b.is_folder ? a.title.localeCompare(b.title, 'zh-CN') : a.is_folder ? -1 : 1,
        )
    : [],
)

// ── 首页文档流 ──
async function loadFeed(reset = true) {
  const seq = ++feedSeq
  const scope = feedScope.value
  if (reset) {
    feedPage.value = 1
    feedItems.value = []
    feedFinished.value = false
    feedTotals.value = { ...feedTotals.value, [scope]: 0 }
  }
  feedError.value = ''
  feedLoading.value = true
  const page = reset ? 1 : feedPage.value
  try {
    const params = new URLSearchParams({ feed: '1' })
    if (scope === 'mine' && auth.user) params.set('author', auth.user.username)
    params.set('page', String(page))
    params.set('pageSize', String(FEED_SIZE))
    const data = await api.get<{ items: DocListItem[]; total: number }>(
      `/api/docs?${params.toString()}`,
    )
    // 旧请求（如上一次 scope/加载更多）晚到时不覆盖新结果
    if (seq !== feedSeq) return
    if (reset) {
      feedItems.value = data.items
    } else {
      const seen = new Set(feedItems.value.map((d) => d.id))
      feedItems.value = [...feedItems.value, ...data.items.filter((d) => !seen.has(d.id))]
    }
    const total = typeof data.total === 'number' ? data.total : feedItems.value.length
    feedTotals.value = { ...feedTotals.value, [scope]: total }
    // 以服务端分页信息判断结束，不能只看去重后的本地条数（offset 分页遇到增删会重复）
    feedFinished.value =
      data.items.length === 0 || data.items.length < FEED_SIZE || page * FEED_SIZE >= total
  } catch (e) {
    if (seq !== feedSeq) return
    // 加载更多失败时回退页码，允许再次点击重试同一页
    if (!reset) feedPage.value = Math.max(1, page - 1)
    feedError.value = (e as Error).message || '加载文档失败'
  } finally {
    if (seq === feedSeq) feedLoading.value = false
  }
}

function switchScope(s: 'all' | 'mine') {
  if (feedScope.value === s) return
  if (s === 'mine' && !auth.user) return
  feedScope.value = s
  loadFeed(true)
}

function loadMoreFeed() {
  if (feedLoading.value || feedFinished.value || feedItems.value.length >= feedTotal.value) return
  feedPage.value += 1
  void loadFeed(false)
}

async function loadTree() {
  try {
    const data = await api.get<{ items: DocNode[] }>('/api/docs')
    tree.value = data.items
  } catch (e) {
    error.value = (e as Error).message
  }
}

// ── 打开流程 ──
// 沿父链找到某节点所属的顶层文档（is_folder=1 且 parent_id IS NULL）
function findTopDocId(node: DocNode): number | null {
  let cur: DocNode | null = node
  let guard = 0
  while (cur && cur.parent_id != null && guard++ < 50) {
    cur = tree.value.find((n) => n.id === cur!.parent_id) ?? null
  }
  if (cur && cur.is_folder === 1 && cur.parent_id === null) return cur.id
  return null
}

function clearFile() {
  fileSeq++
  file.value = null
  editing.value = false
  saveMsg.value = ''
  editError.value = ''
  tocItems.value = []
  activeToc.value = -1
  docComments.value = []
  commentError.value = ''
  commentsModal.value = false
  loading.value = false
}

// 沿父链（树里找不到的祖先按需请求详情）解析节点所属的顶层文档 id
async function resolveTopDocId(node: DocNode): Promise<number | null> {
  let cur: DocNode | null = node
  let guard = 0
  while (cur && guard++ < 50) {
    if (cur.parent_id == null) {
      return cur.is_folder === 1 ? cur.id : null
    }
    const parentId: number | null = cur.parent_id
    let parent: DocNode | null = tree.value.find((n) => n.id === parentId) ?? null
    if (!parent) {
      try {
        const data: { doc: DocDetail | null } = await api.get<{ doc: DocDetail | null }>(
          `/api/docs/${parentId}`,
        )
        parent = data.doc
      } catch {
        return null
      }
    }
    cur = parent
  }
  return null
}

async function loadFileDetail(id: number) {
  if (doc.value == null || id == null) return
  const seq = ++fileSeq
  const expectedDocId = doc.value.id
  loading.value = true
  error.value = ''
  try {
    const data = await api.get<{ doc: DocDetail | null }>(`/api/docs/${id}`)
    if (seq !== fileSeq) return
    const target = data.doc
    if (!target) {
      error.value = '内容不存在或已被删除'
      clearFile()
      return
    }
    // 校验文件是否真的属于当前打开的顶层文档，避免读写错文件
    const topId = await resolveTopDocId(target)
    if (seq !== fileSeq) return
    if (topId == null || topId !== expectedDocId) {
      error.value = '该内容不属于当前文档'
      clearFile()
      return
    }
    if (target.is_folder === 1) {
      expanded.value.add(id) // 文件夹：只负责展开
      clearFile()
      return
    }
    file.value = target
    editContent.value = target.content
    editing.value = false
    saveMsg.value = ''
    // 展开祖先（文件夹链）
    const ancestors = new Set<number>()
    let p = target.parent_id
    let guard = 0
    while (p != null && guard++ < 50) {
      ancestors.add(p)
      const par = tree.value.find((n) => n.id === p)
      p = par?.parent_id ?? null
    }
    expanded.value = new Set([...expanded.value, ...ancestors])
    await nextTick()
    if (seq !== fileSeq) return
    scanToc()
  } catch (e) {
    if (seq !== fileSeq) return
    error.value = (e as Error).message
    clearFile()
  } finally {
    if (seq === fileSeq) loading.value = false
  }
}

async function openRoute() {
  const seq = ++routeSeq
  const id = currentId.value
  error.value = ''
  clearFile()
  if (id == null) {
    doc.value = null
    await loadFeed(true)
    return
  }
  if (doc.value && doc.value.id !== id) doc.value = null
  if (!tree.value.length) await loadTree()
  if (seq !== routeSeq) return

  // 找到 id 对应节点；树外数据（异常/并发）则沿父链拉取判断
  let node = tree.value.find((n) => n.id === id) ?? null
  if (!node) {
    let cur: DocDetail | null = null
    let nextId: number | null = id
    for (let i = 0; i < 6 && nextId != null; i++) {
      try {
        const data: { doc: DocDetail | null } = await api.get<{ doc: DocDetail }>(`/api/docs/${nextId}`)
        if (seq !== routeSeq) return
        cur = data.doc
        if (!cur) break
        node = tree.value.find((n) => n.id === cur!.id) ?? null
        if (node) break
        nextId = cur.parent_id
      } catch {
        break
      }
    }
    if (seq !== routeSeq) return
    if (!node) {
      if (!cur) {
        error.value = '内容不存在或已被删除'
        router.replace('/docs')
        return
      }
      // 树未加载成功时直接用详情充当节点
      node = cur
    }
  }

  if (node.is_folder === 1 && node.parent_id === null) {
    // 顶层文档 → 工作台
    loading.value = true
    try {
      const data = await api.get<{ doc: DocDetail }>(`/api/docs/${node.id}`)
      if (seq !== routeSeq) return
      doc.value = data.doc
    } catch (e) {
      if (seq !== routeSeq) return
      error.value = (e as Error).message
      doc.value = null
      router.replace('/docs')
    } finally {
      if (seq === routeSeq) loading.value = false
    }
    if (seq !== routeSeq) return
    if (currentId.value === node.id && fileId.value != null) await loadFileDetail(fileId.value)
  } else {
    // 文件 / 内部文件夹：重定向到所属文档
    const cid = findTopDocId(node)
    if (seq !== routeSeq) return
    if (cid == null) {
      error.value = '这篇内容不属于任何文档'
      router.replace('/docs')
      return
    }
    if (node.is_folder === 1) router.replace(`/docs/${cid}`)
    else router.replace(`/docs/${cid}?file=${node.id}`)
  }
}

// ── 树操作 ──
function toggleFolder(id: number) {
  const s = new Set(expanded.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  expanded.value = s
}

function clickNode(n: DocNode) {
  if (n.is_folder === 1) {
    toggleFolder(n.id)
    return
  }
  if (doc.value == null) return
  router.push({ path: `/docs/${doc.value.id}`, query: { file: String(n.id) } })
}

// ── 大纲（扫描标题/点击跳转/滚动高亮）──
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

// 高亮项变化时把目录整体平移到该项居中
watch(activeToc, (i) => updateTocShift(i))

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
  scrollToElement(item.el)
}

function initTocObserver() {
  if (tocObserver || !readContentRef.value) return
  tocObserver = new MutationObserver(() => scheduleTocScan())
  tocObserver.observe(readContentRef.value, { childList: true, subtree: true })
}

// ── 文件编辑 ──
function enterEdit() {
  if (!file.value || file.value.is_folder === 1 || !canManageFile.value) return
  editContent.value = file.value.content
  editError.value = ''
  editing.value = true
}

async function saveDoc() {
  if (!file.value) return
  saving.value = true
  editError.value = ''
  try {
    await api.patch(`/api/docs/${file.value.id}`, {
      content: editContent.value,
    })
    file.value = { ...file.value, content: editContent.value }
    editing.value = false
    saveMsg.value = '已保存 ✓'
    setTimeout(() => (saveMsg.value = ''), 2500)
    refreshDocMeta()
    await nextTick()
    scanToc()
  } catch (e) {
    editError.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

// 重新拉取文档头信息（后端会联动刷新文档的更新时间）
function refreshDocMeta() {
  if (!doc.value) return
  api
    .get<{ doc: DocDetail }>(`/api/docs/${doc.value.id}`)
    .then((d) => {
      doc.value = d.doc
    })
    .catch(() => {})
}

// ── 封面上传（新建文档 / 文档设置共用）──
const createCoverInput = ref<HTMLInputElement | null>(null)
const settingCoverInput = ref<HTMLInputElement | null>(null)

async function onPickCover(e: Event, target: 'create' | 'setting') {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  coverBusy.value = true
  editError.value = ''
  try {
    const fd = new FormData()
    fd.append('file', f)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? '上传失败')
    if (target === 'create') createCover.value = data.url
    else settingCover.value = data.url
  } catch (err) {
    editError.value = (err as Error).message
  } finally {
    coverBusy.value = false
  }
}

// ── 新建（doc=顶层文档 / file=内容页 / folder=文件夹）──
function openCreate(type: 'doc' | 'file' | 'folder', parentId: number | null) {
  createType.value = type
  createParent.value = parentId
  createName.value = ''
  createCover.value = ''
  createSummary.value = ''
  editError.value = ''
  createOpen.value = true
}

async function doCreate() {
  const title = createName.value.trim()
  if (!title || creating.value) return
  creating.value = true
  editError.value = ''
  try {
    if (createType.value === 'doc') {
      const res = await api.post<{ ok: boolean; id: number }>('/api/docs', {
        title,
        is_folder: true,
        parent_id: null,
        content: '',
        cover: createCover.value.trim(),
        summary: createSummary.value.trim(),
      })
      createOpen.value = false
      await loadTree()
      router.push(`/docs/${res.id}`)
    } else {
      const isFolder = createType.value === 'folder'
      const res = await api.post<{ ok: boolean; id: number }>('/api/docs', {
        title,
        is_folder: isFolder,
        parent_id: createParent.value,
        content: '',
      })
      createOpen.value = false
      if (createParent.value != null) expanded.value.add(createParent.value)
      await loadTree()
      if (isFolder) {
        expanded.value.add(res.id)
      } else if (doc.value) {
        await loadFileDetail(res.id)
        editing.value = true
      }
    }
  } catch (e) {
    editError.value = (e as Error).message
  } finally {
    creating.value = false
  }
}

// ── 文档设置（改名 / 封面 / 概括 / 删除）──
function openSetting() {
  if (!doc.value || !canManageDoc.value) return
  settingName.value = doc.value.title
  settingCover.value = doc.value.cover || ''
  settingSummary.value = doc.value.summary || ''
  editError.value = ''
  settingOpen.value = true
}

async function saveSetting() {
  if (!doc.value || settingSaving.value) return
  const title = settingName.value.trim()
  if (!title) {
    editError.value = '名称不能为空'
    return
  }
  settingSaving.value = true
  editError.value = ''
  try {
    await api.patch(`/api/docs/${doc.value.id}`, {
      title,
      cover: settingCover.value.trim(),
      summary: settingSummary.value.trim(),
    })
    if (doc.value) doc.value = { ...doc.value, title, cover: settingCover.value.trim(), summary: settingSummary.value.trim() }
    settingOpen.value = false
    await loadTree()
  } catch (e) {
    editError.value = (e as Error).message
  } finally {
    settingSaving.value = false
  }
}

async function removeDoc() {
  if (!doc.value) return
  if (!confirm(`确定删除文档「${doc.value.title}」吗？文档内全部文件与文件夹都会一起删除，此操作不可恢复。`)) return
  try {
    await api.delete(`/api/docs/${doc.value.id}`)
    router.push('/docs')
  } catch (e) {
    error.value = (e as Error).message
  }
}

// ── 重命名 / 删除树内节点（文件与文件夹）──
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
    if (file.value?.id === id) file.value = { ...file.value, title }
    await loadTree()
    refreshDocMeta()
  } catch (e) {
    editError.value = (e as Error).message
  }
}

async function removeNode(n: DocNode) {
  const what = n.is_folder === 1 ? `文件夹「${n.title}」及其全部内容` : `文件「${n.title}」`
  if (!confirm(`确定删除${what}吗？此操作不可恢复。`)) return
  try {
    await api.delete(`/api/docs/${n.id}`)
    if (file.value?.id === n.id) clearFile()
    await loadTree()
    refreshDocMeta()
  } catch (e) {
    editError.value = (e as Error).message
  }
}

// ── 评论区（针对文件）──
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
  return !!file.value && auth.user?.username === file.value.author_username
}

let docCommentsSeq = 0

async function loadDocComments() {
  const fileIdValue = file.value?.id
  if (!fileIdValue) {
    docComments.value = []
    return
  }
  const seq = ++docCommentsSeq
  try {
    const data = await api.get<{ items: DocComment[] }>(`/api/docs/${fileIdValue}/comments`)
    if (seq !== docCommentsSeq || file.value?.id !== fileIdValue) return
    docComments.value = data.items
  } catch {
    if (seq !== docCommentsSeq) return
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
  if (!file.value) return
  commentError.value = ''
  const content = commentText.value.trim()
  if (!content) {
    commentError.value = '评论内容不能为空'
    return
  }
  const targetFileId = file.value.id
  const parentId = replyTo.value?.id ?? null
  commenting.value = true
  try {
    await api.post(`/api/docs/${targetFileId}/comments`, {
      content,
      parent_id: parentId,
    })
    if (file.value?.id === targetFileId) {
      commentText.value = ''
      replyTo.value = null
      await loadDocComments()
    }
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

// provide 树 API（DocTreeNode 使用）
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

// ── 路由监听 ──
watch(
  () => route.params.id,
  async () => {
    await openRoute()
  },
)
watch(
  () => route.query.file,
  async (f) => {
    if (currentId.value == null) return
    // 正在切换顶层文档时由 openRoute 统一加载文件，避免拿旧 doc 校验/展示
    if (!doc.value || doc.value.id !== currentId.value) return
    const fid = f ? Number(f) : null
    if (fid != null && fid > 0) await loadFileDetail(fid)
    else clearFile()
  },
)
watch(
  () => file.value?.id,
  async (id) => {
    if (id != null) await loadDocComments()
  },
)
// 阅读内容渲染后扫描大纲
watch(
  () => [file.value?.content, editing.value],
  async () => {
    if (file.value && !editing.value) {
      await nextTick()
      initTocObserver()
      scanToc()
    }
  },
)

// SPA 内 URL query 变化（例如 /docs → /docs?mine=1）时同步文档流范围
watch(
  () => route.query.mine,
  (mine) => {
    if (currentId.value != null) return
    const next = mine === '1' && auth.isLoggedIn ? 'mine' : 'all'
    if (feedScope.value !== next) {
      feedScope.value = next
      void loadFeed(true)
    }
  },
)

onMounted(async () => {
  loading.value = true
  window.addEventListener('scroll', onTocScroll, { passive: true })
  try {
    if (currentId.value == null && route.query.mine === '1' && auth.isLoggedIn) {
      feedScope.value = 'mine'
    }
    await loadTree()
    await openRoute()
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
</script>

<template>
  <div class="container docs-wide">
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <!-- ── 文档首页：顶层文档卡片流 ── -->
    <div v-if="currentId == null" class="docs-home">
      <div class="docs-home-head">
        <div class="docs-home-heading">
          <span class="docs-kicker">ARCHIVE / DOCS</span>
          <h1 class="docs-home-title"><span class="prompt">></span> 文档中心</h1>
        </div>
        <div v-if="canCreate" class="docs-home-actions">
          <button class="docs-text-btn" @click="openCreate('doc', null)">+ 新建文档</button>
        </div>
      </div>
      <p class="docs-home-sub">每篇文档都是独立的：可以给它命名、设置封面与概括，把文件、文件夹整理在文档内部</p>

      <!-- 视图切换 -->
      <div class="docs-tabs">
        <button class="docs-tab" :class="{ active: feedScope === 'all' }" @click="switchScope('all')">
          全部文档（{{ feedTotals.all }}）
        </button>
        <button v-if="auth.isLoggedIn" class="docs-tab" :class="{ active: feedScope === 'mine' }" @click="switchScope('mine')">
          我的文档（{{ feedTotals.mine }}）
        </button>
      </div>

      <div
        v-if="feedError"
        class="alert alert-error"
        style="margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px"
      >
        <span>{{ feedError }}</span>
        <button class="btn btn-sm" type="button" :disabled="feedLoading" @click="loadFeed(true)">重试</button>
      </div>

      <!-- 卡片流 -->
      <div v-if="feedLoading && !feedItems.length" class="loading"><span class="spinner"></span></div>
      <div v-else-if="!feedError && !feedItems.length" class="empty docs-home-empty">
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
                <img
                  :src="d.author_avatar || generateAvatar(d.author_username)"
                  class="doc-card-avatar"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                {{ d.author_name }}
              </span>
              <span class="muted">{{ fmtTime(d.updated_at) }}</span>
            </div>
          </div>
        </router-link>
      </div>

      <div v-if="feedItems.length" class="docs-feed-more">
        <button
          v-if="!feedFinished && feedItems.length < feedTotal"
          class="btn btn-sm"
          type="button"
          :disabled="feedLoading"
          @click="loadMoreFeed"
        >
          {{ feedLoading ? '加载中…' : '加载更多' }}
        </button>
        <span v-else class="muted docs-feed-end">已显示全部 {{ feedTotal }} 篇</span>
      </div>
    </div>

    <!-- ── 文档工作台：某篇顶层文档 ── -->
    <div v-else-if="doc" class="docs-ws">
      <!-- 文档头 -->
      <div class="docs-mast">
        <router-link class="docs-back" to="/docs"><Icon name="arrowLeft" :size="14" /> 文档中心</router-link>
        <div class="docs-mast-row">
          <div v-if="doc.cover" class="docs-mast-cover">
            <img :src="doc.cover" alt="" loading="lazy" decoding="async" />
          </div>
          <div class="docs-mast-body">
            <h1 class="docs-title docs-mast-title">{{ doc.title }}</h1>
            <p v-if="doc.summary" class="docs-mast-summary">{{ doc.summary }}</p>
            <div class="docs-author-bar">
              <router-link :to="`/user/${doc.author_username}`" class="docs-author-link">
                <img
                  :src="doc.author_avatar || generateAvatar(doc.author_username)"
                  class="docs-bar-avatar"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span class="docs-bar-info">
                  <span class="docs-bar-name">
                    {{ doc.author_name }}
                    <span class="badge" :class="doc.author_role === 'admin' ? 'badge-blue' : 'badge-gray'">
                      {{ doc.author_role === 'admin' ? '管理员' : '成员' }}
                    </span>
                  </span>
                  <span class="mono docs-bar-username">@{{ doc.author_username }}</span>
                </span>
              </router-link>
              <span v-if="doc.author_signature" class="docs-bar-signature">{{ doc.author_signature }}</span>
              <span class="muted docs-bar-time">更新于 {{ fmtTime(doc.updated_at) }}</span>
              <span v-if="canManageDoc" class="docs-mast-actions">
                <button class="btn btn-sm" title="设置名称、封面与概括" @click="openSetting">
                  <Icon name="pen" :size="13" /> 设置
                </button>
                <button class="btn btn-sm btn-danger" @click="removeDoc">
                  <Icon name="trash" :size="13" /> 删除文档
                </button>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="docs-layout" :class="{ 'has-toc': file && !editing && tocItems.length }">
        <!-- 左：本篇文档内部的文件树 -->
        <aside class="docs-side">
          <div class="docs-side-head">
            <span class="docs-side-title">本篇内容</span>
            <div v-if="canManageDoc" class="docs-create-actions">
              <button class="docs-icon-btn" type="button" title="新建文件（内容页）" @click="openCreate('file', doc.id)">
                <Icon name="plus" :size="13" /> 文件
              </button>
              <button class="docs-icon-btn" type="button" title="新建文件夹" @click="openCreate('folder', doc.id)">
                <Icon name="folder" :size="13" /> 文件夹
              </button>
            </div>
          </div>

          <div v-if="!loading && !docChildren.length" class="docs-empty muted">
            <template v-if="canManageDoc">这篇文档还是空的<br />点上方新建「文件」开始写作，或用「文件夹」归档整理</template>
            <template v-else>这篇文档还没有内容</template>
          </div>

          <nav v-else class="docs-tree">
            <DocTreeNode v-for="n in docChildren" :key="n.id" :node="n" :depth="0" />
          </nav>
        </aside>

        <!-- 中：内容 -->
        <main class="docs-main">
          <div v-if="loading" class="loading"><span class="spinner"></span></div>

          <!-- 空态：未选择文件 -->
          <div v-else-if="!file" class="docs-file-empty">
            <Icon name="fileText" :size="40" />
            <p>从左侧选择一篇文件查看内容</p>
            <p v-if="canManageDoc" class="muted">也可以点左侧「文件」新建一篇，开始写作</p>
          </div>

          <!-- 编辑模式 -->
          <div v-else-if="editing" class="docs-edit">
            <div class="docs-edit-head">
              <h2 class="docs-file-title">{{ file.title }}</h2>
              <div class="docs-edit-actions">
                <button class="btn btn-sm btn-primary" :disabled="saving" @click="saveDoc">
                  {{ saving ? '保存中…' : '保存' }}
                </button>
                <button class="btn btn-sm" @click="editing = false">取消</button>
              </div>
            </div>
            <div v-if="saveMsg" class="alert alert-success" style="margin-bottom: 10px">{{ saveMsg }}</div>
            <div v-if="editError" class="alert alert-error" style="margin-bottom: 10px">{{ editError }}</div>
            <MarkdownEditor v-model="editContent" />
          </div>

          <!-- 文件阅读模式 -->
          <div v-else class="docs-read">
            <h2 class="docs-file-title">{{ file.title }}</h2>
            <div class="docs-author-bar">
              <router-link :to="`/user/${file.author_username}`" class="docs-author-link">
                <img
                  :src="file.author_avatar || generateAvatar(file.author_username)"
                  class="docs-bar-avatar"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span class="docs-bar-info">
                  <span class="docs-bar-name">
                    {{ file.author_name }}
                    <span class="badge" :class="file.author_role === 'admin' ? 'badge-blue' : 'badge-gray'">
                      {{ file.author_role === 'admin' ? '管理员' : '成员' }}
                    </span>
                  </span>
                  <span class="mono docs-bar-username">@{{ file.author_username }}</span>
                </span>
              </router-link>
              <p v-if="file.author_signature" class="docs-bar-signature">{{ file.author_signature }}</p>
              <span class="muted docs-bar-time">更新于 {{ fmtTime(file.updated_at) }}</span>
              <span class="docs-bar-actions">
                <button class="btn btn-sm" type="button" @click="openDocComments">
                  <Icon name="message" :size="14" />
                  查看评论
                  <span v-if="docComments.length" class="comments-count">{{ docComments.length }}</span>
                </button>
                <button v-if="canManageFile" class="btn btn-sm btn-primary" @click="enterEdit">
                  <Icon name="pen" :size="13" /> 编辑
                </button>
              </span>
            </div>
            <div ref="readContentRef" class="docs-content">
              <MarkdownViewer :content="file.content || '（空白文件）'" />
            </div>
          </div>
        </main>

        <!-- 右：大纲（文件阅读模式） -->
        <aside v-if="file && !editing && tocItems.length" class="docs-toc-side">
          <p class="toc-title">本页大纲</p>
          <nav ref="tocNavRef" class="toc-nav" :style="{ transform: `translateY(${tocShift}px)` }">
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
    </div>

    <!-- 评论弹窗（针对当前文件） -->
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
                    <img
                      :src="c.avatar || generateAvatar(c.username)"
                      class="doc-comment-avatar"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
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
                          <img
                            :src="r.avatar || generateAvatar(r.username)"
                            class="doc-comment-avatar doc-comment-avatar-sm"
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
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
            <h3>
              {{ createType === 'doc' ? '新建文档' : createType === 'folder' ? '新建文件夹' : '新建文件' }}
            </h3>
            <p class="muted" style="font-size: 13px; margin: 4px 0 12px">
              {{
                createType === 'doc'
                  ? '文档是独立的一本，稍后可以在里面新建文件与文件夹'
                  : createParent == null
                    ? '创建在文档根目录'
                    : '创建在所选文件夹内'
              }}
            </p>
            <input
              v-model="createName"
              class="input"
              :placeholder="createType === 'doc' ? '文档名称（如 学习笔记）' : createType === 'folder' ? '文件夹名称' : '文件名称（如 使用指南）'"
              maxlength="60"
              autofocus
              @keyup.enter="doCreate"
            />
            <template v-if="createType === 'doc'">
              <div class="form-item" style="margin-top: 12px">
                <label>封面图（可选）</label>
                <div class="cover-row">
                  <input v-model="createCover" class="input" placeholder="图片 URL，或点击右侧上传" />
                  <button class="btn btn-sm" type="button" :disabled="coverBusy" @click="createCoverInput?.click()">
                    {{ coverBusy ? '上传中…' : '上传图片' }}
                  </button>
                  <input ref="createCoverInput" type="file" accept="image/*" hidden @change="onPickCover($event, 'create')" />
                </div>
                <img v-if="createCover" :src="createCover" class="cover-preview" alt="封面预览" loading="lazy" />
              </div>
              <div class="form-item" style="margin-top: 10px">
                <label>概括（可选，卡片展示）</label>
                <input v-model="createSummary" class="input" placeholder="一句话介绍这篇文档" maxlength="300" />
              </div>
            </template>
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

    <!-- 文档设置弹窗 -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="settingOpen" class="create-mask" @click.self="settingOpen = false">
          <div class="create-modal">
            <h3>文档设置</h3>
            <p class="muted" style="font-size: 13px; margin: 4px 0 12px">名称、封面与概括会展示在文档卡片上</p>
            <div class="form-item">
              <label>文档名称</label>
              <input v-model="settingName" class="input" placeholder="文档名称" maxlength="60" />
            </div>
            <div class="form-item" style="margin-top: 12px">
              <label>封面图（可选）</label>
              <div class="cover-row">
                <input v-model="settingCover" class="input" placeholder="图片 URL，或点击右侧上传" />
                <button class="btn btn-sm" type="button" :disabled="coverBusy" @click="settingCoverInput?.click()">
                  {{ coverBusy ? '上传中…' : '上传图片' }}
                </button>
                <input ref="settingCoverInput" type="file" accept="image/*" hidden @change="onPickCover($event, 'setting')" />
              </div>
              <img v-if="settingCover" :src="settingCover" class="cover-preview" alt="封面预览" loading="lazy" />
            </div>
            <div class="form-item" style="margin-top: 12px">
              <label>概括（可选）</label>
              <input v-model="settingSummary" class="input" placeholder="一句话介绍这篇文档" maxlength="300" />
            </div>
            <div v-if="editError" class="alert alert-error" style="margin-top: 10px">{{ editError }}</div>
            <div class="create-actions">
              <button class="btn btn-primary" :disabled="settingSaving || !settingName.trim()" @click="saveSetting">
                {{ settingSaving ? '保存中…' : '保存' }}
              </button>
              <button class="btn" @click="settingOpen = false">取消</button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>

    <!-- 文档列表页底部渐隐（工作台不覆盖阅读/编辑区） -->
    <GradualBlur
      v-if="currentId == null"
      target="page"
      position="bottom"
      height="48px"
      :strength="2"
      :div-count="6"
      :z-index="40"
      curve="bezier"
      :exponential="true"
    />
  </div>
</template>

<style scoped>
.docs-wide {
  max-width: 1120px;
}

/* ── 首页 ── */
.docs-home-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
  margin: 8px 0 0;
}

.docs-home-heading {
  min-width: 0;
}

.docs-kicker {
  display: block;
  margin-bottom: 8px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.18em;
  color: var(--text-3);
}

.docs-home-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 44px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--text);
}

.docs-home-title .prompt {
  font-family: var(--font-mono);
  font-size: 30px;
  font-weight: 700;
  color: var(--accent);
}

.docs-home-actions {
  flex-shrink: 0;
}

.docs-text-btn {
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--accent);
}

.docs-text-btn:hover {
  text-decoration: underline;
}

.docs-home-sub {
  max-width: 78ch;
  margin: 16px 0 28px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  line-height: 1.7;
  color: var(--text-3);
}

.docs-tabs {
  display: flex;
  gap: 24px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 24px;
}

.docs-tab {
  border: none;
  background: none;
  padding: 0 0 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-3);
  cursor: pointer;
  border-bottom: 1px solid transparent;
  margin-bottom: -1px;
}

.docs-tab:hover {
  color: var(--text);
}

.docs-tab.active {
  color: var(--accent);
  font-weight: 700;
  border-bottom-color: var(--accent);
}

.doc-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 40px 24px;
}

.doc-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 16px 0 0;
  border: none;
  border-top: 1px solid var(--border);
  border-radius: 0;
  box-shadow: none;
  background: transparent;
  color: var(--text);
  cursor: pointer;
}

.doc-card:hover {
  text-decoration: none;
}

.doc-card:hover .doc-card-title {
  color: var(--accent);
}

.doc-card-cover {
  aspect-ratio: 4 / 3;
  overflow: hidden;
  background: var(--bg-soft);
}

.doc-card-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.doc-card-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  background: var(--bg-soft);
}

.doc-card-body {
  padding: 12px 0 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.doc-card-title {
  font-size: 18px;
  font-weight: 800;
  line-height: 1.4;
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.doc-card-summary {
  font-size: 13.5px;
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
  margin-top: auto;
  padding-top: 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-3);
}

.doc-card-author {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  text-transform: uppercase;
  color: var(--text-2);
  min-width: 0;
}

.doc-card-avatar {
  width: 16px;
  height: 16px;
  border-radius: 0;
  object-fit: cover;
  flex-shrink: 0;
}

.doc-card-avatar-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--accent);
  font-weight: 700;
  font-size: 9px;
}

.docs-home-empty {
  text-align: center;
  padding: 60px 20px;
}

.docs-feed-more {
  display: flex;
  justify-content: center;
  padding: 36px 0 72px;
}

.docs-feed-end {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
}

/* ── 阅读/编辑布局 ── */
.docs-layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}

.docs-layout.has-toc {
  grid-template-columns: 240px minmax(0, 1fr) 180px;
}

/* 左侧文件树 */
.docs-side {
  position: sticky;
  top: 66px;
  max-height: calc(100vh - 90px);
  overflow-y: auto;
  background: transparent;
  border: none;
  border-right: 1px solid var(--border);
  border-radius: 0;
  box-shadow: none;
  padding: 0 20px 0 0;
}

.docs-side-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 0 0 12px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 8px;
}

.docs-side-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 16px;
  font-weight: 800;
  color: var(--text);
}

.docs-side-title::before {
  content: '>';
  font-family: var(--font-mono);
  font-weight: 700;
  color: var(--accent);
}

.docs-create-actions {
  display: flex;
  gap: 12px;
}

.docs-icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: none;
  color: var(--text-3);
  border-radius: 0;
  padding: 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
}

.docs-icon-btn:hover {
  color: var(--accent);
  background: none;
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
  gap: 0;
}

/* 右侧内容 */
.docs-main {
  min-width: 0;
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
  padding: 0;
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
  font-size: 34px;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: -0.02em;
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
  margin-bottom: 20px;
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
  width: 36px;
  height: 36px;
  border-radius: 0;
  object-fit: cover;
  border: none;
  box-shadow: none;
  flex-shrink: 0;
}

.docs-bar-avatar-fallback {
  background: var(--text);
  color: var(--bg);
  font-weight: 900;
  font-size: 14px;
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
  font-size: 13px;
  font-weight: 700;
}

.docs-bar-name .badge {
  background: none;
  padding: 0;
  border-radius: 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--accent);
}

.docs-bar-name .badge::before {
  content: '[';
}

.docs-bar-name .badge::after {
  content: ']';
}

.docs-bar-username {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--text-3);
}

.docs-bar-signature {
  flex: 1;
  min-width: 140px;
  font-size: 12.5px;
  color: var(--text-3);
  background: none;
  border-radius: 0;
  padding: 0;
  line-height: 1.6;
  word-break: break-word;
}

.docs-bar-time {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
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
  max-width: 78ch;
  word-break: break-word;
}

/* 大纲（右栏） */
.docs-toc-side {
  position: sticky;
  top: 66px;
  min-width: 0;
  padding-left: 20px;
  border-left: 1px solid var(--border);
}

.toc-title {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--text-3);
  margin: 0 0 12px;
}

.toc-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  /* 不限高度、不做内部滚动：条目平铺下去，靠整体平移跟随阅读焦点 */
  position: relative;
  transition: transform 0.28s ease;
}

.toc-item {
  display: block;
  flex: none; /* 防止 flex 压缩导致条目重叠 */
  border: none;
  background: transparent;
  text-align: left;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-2);
  padding: 4px 8px;
  border-radius: 0;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: inset 2px 0 0 0 transparent;
  transition: color 0.15s, box-shadow 0.15s;
}

.toc-item:hover {
  background: transparent;
  color: var(--text);
  box-shadow: inset 2px 0 0 0 var(--text-3);
}

.toc-item.active {
  color: var(--accent);
  background: transparent;
  font-weight: 700;
  box-shadow: inset 2px 0 0 0 var(--accent);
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

/* ── 文档工作台（顶层文档内部）── */
.docs-ws {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.docs-back {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--text-3);
  margin-bottom: 16px;
}

.docs-back:hover {
  color: var(--accent);
  text-decoration: none;
}

.docs-mast {
  padding: 0 0 28px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 32px;
}

.docs-mast-row {
  display: flex;
  gap: 28px;
  align-items: flex-start;
}

.docs-mast-cover {
  flex-shrink: 0;
  width: 160px;
  height: 160px;
  border-radius: 0;
  overflow: hidden;
  background: var(--bg-soft);
  border: none;
}

.docs-mast-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.docs-mast-body {
  flex: 1;
  min-width: 0;
}

.docs-mast-title {
  font-size: 40px;
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: -0.02em;
  margin-bottom: 10px;
}

.docs-mast-summary {
  max-width: 70ch;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.7;
  margin: 0 0 14px;
}

.docs-mast-actions {
  display: inline-flex;
  gap: 12px;
  margin-left: auto;
}

/* 文件空态 / 标题 */
.docs-file-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--text-3);
  padding: 80px 20px;
  text-align: center;
  font-size: 14px;
}

.docs-file-empty p {
  margin: 0;
}

.docs-file-title {
  font-size: 34px;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: -0.02em;
  margin: 0 0 14px;
  word-break: break-word;
}

.docs-read {
  min-width: 0;
}

.form-item label {
  display: block;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
  margin-bottom: 6px;
}
</style>
