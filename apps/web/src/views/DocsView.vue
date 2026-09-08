<script setup lang="ts">
// 文档库（VitePress 式）：左侧文件树 + 右侧文档内容
// 阅读公开；编辑模式（仅作者/管理员）支持新建文件/文件夹、重命名、删除，
// 点击文件即在右侧编辑 Markdown
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'
import DocTreeNode, { type DocNode, type DocTreeApi } from '@/components/DocTreeNode.vue'
import MarkdownViewer from '@/components/MarkdownViewer.vue'
import MarkdownEditor from '@/components/MarkdownEditor.vue'

interface DocDetail extends DocNode {
  content: string
  author_avatar: string | null
}

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const tree = ref<DocNode[]>([])
const loading = ref(true)
const error = ref('')
const current = ref<DocDetail | null>(null)
const editing = ref(false)
const expanded = ref<Set<number>>(new Set())
const editContent = ref('')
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

const currentId = computed(() => {
  const p = route.params.id
  return p ? Number(p) : null
})
const canCreate = computed(() => auth.isLoggedIn)

function canManageNode(n: DocNode) {
  return !!auth.user && (auth.isAdmin || n.author_id === auth.user.id)
}

const canManageCurrent = computed(
  () => !!current.value && canManageNode(current.value),
)

// 树中高亮的文件（供递归组件判断当前项）
const activeNodeId = ref<number | null>(null)

const rootNodes = computed(() =>
  tree.value
    .filter((x) => x.parent_id === null)
    .sort((a, b) =>
      a.is_folder === b.is_folder
        ? a.title.localeCompare(b.title, 'zh-CN')
        : a.is_folder
          ? -1
          : 1,
    ),
)

// 树操作（供 DocTreeNode provide）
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

async function openDoc(id: number | null) {
  activeNodeId.value = id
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
    // 点开的是文件夹 → 只看树（展开它）
    if (data.doc.is_folder === 1) {
      expanded.value.add(id)
      router.replace({ name: 'docs' })
      current.value = null
      return
    }
    editContent.value = data.doc.content
    editing.value = false
    saveMsg.value = ''
    // 展开祖先目录
    const ancestors = new Set<number>()
    let p = data.doc.parent_id
    while (p != null) {
      ancestors.add(p)
      const par = tree.value.find((n) => n.id === p)
      p = par?.parent_id ?? null
    }
    expanded.value = new Set([...expanded.value, ...ancestors])
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

// 用户点击树节点：文件 → 打开；文件夹 → 展开（由组件内部处理，这里只处理文件）
async function clickNode(n: DocNode) {
  if (n.is_folder === 1) {
    toggleFolder(n.id)
    return
  }
  if (n.id !== current.value?.id) {
    router.push(`/docs/${n.id}`)
  } else {
    // 已打开的文件再次点击：进入编辑（若有权限）
    if (canManageNode(n)) enterEdit()
  }
}

// ── 编辑 ──
function enterEdit() {
  if (!current.value || current.value.is_folder === 1 || !canManageCurrent.value) return
  editContent.value = current.value.content
  editError.value = ''
  editing.value = true
}

async function saveDoc() {
  if (!current.value) return
  saving.value = true
  editError.value = ''
  try {
    await api.patch(`/api/docs/${current.value.id}`, { content: editContent.value })
    current.value = { ...current.value, content: editContent.value }
    editing.value = false
    saveMsg.value = '已保存 ✓'
    setTimeout(() => (saveMsg.value = ''), 2500)
  } catch (e) {
    editError.value = (e as Error).message
  } finally {
    saving.value = false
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
      editing.value = true // 新建文件后直接进入编辑
    }
  } catch (e) {
    editError.value = (e as Error).message
  } finally {
    creating.value = false
  }
}

// ── 重命名 ──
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
  } catch (e) {
    editError.value = (e as Error).message
  }
}

// ── 删除 ──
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
  } catch (e) {
    editError.value = (e as Error).message
  }
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
}

// 递归组件需要的 API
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
  () => {
    openDoc(currentId.value)
  },
)

onMounted(async () => {
  loading.value = true
  try {
    await loadTree()
    await openDoc(currentId.value)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="container docs-wide">
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <div class="docs-layout">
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

      <!-- 右：内容 / 编辑器 -->
      <main class="docs-main">
        <div v-if="loading" class="loading"><span class="spinner"></span></div>

        <!-- 未选择文档 -->
        <div v-else-if="!current" class="docs-welcome">
          <h1>📚 文档中心</h1>
          <p class="muted">左侧选择一份文档阅读</p>
          <p class="muted" style="font-size: 13px">登录用户可新建文档；作者与管理员可编辑</p>
          <router-link to="/" class="btn docs-back">← 返回首页</router-link>
        </div>

        <!-- 编辑模式 -->
        <div v-else-if="editing" class="docs-edit">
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
          <MarkdownEditor v-model="editContent" />
        </div>

        <!-- 阅读模式 -->
        <div v-else-if="current" class="docs-read">
          <div class="docs-read-head">
            <h1 class="docs-title">{{ current.title }}</h1>
            <div class="docs-read-meta">
              <span>作者 <strong>{{ current.author_name }}</strong></span>
              <span class="muted">更新于 {{ fmtTime(current.updated_at) }}</span>
              <button v-if="canManageCurrent" class="btn btn-sm btn-primary docs-edit-btn" @click="enterEdit">
                <Icon name="pen" :size="13" />
                编辑
              </button>
            </div>
          </div>
          <MarkdownViewer :content="current.content || '（空白文档）'" />
        </div>
      </main>
    </div>

    <!-- 新建弹窗 -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="createOpen" class="create-mask" @click.self="createOpen = false">
          <div class="create-modal">
            <h3>{{ createType === 'folder' ? '新建文件夹' : '新建文件' }}</h3>
            <p class="muted" style="font-size: 13px; margin: 4px 0 12px">
              {{ createParent == null ? '创建在文档根目录' : '创建在所选文件夹内' }}
            </p>
            <input
              v-model="createName"
              class="input"
              :placeholder="createType === 'folder' ? '文件夹名称' : '文件名（如 使用指南）'"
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
  max-width: 1440px;
}

.docs-layout {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}

/* ── 左侧文件树 ── */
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

/* ── 右侧 ── */
.docs-main {
  min-width: 0;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 28px 34px;
  min-height: 72vh;
}

.docs-welcome {
  text-align: center;
  padding: 90px 20px;
}

.docs-welcome h1 {
  font-size: 26px;
  font-weight: 800;
  margin-bottom: 10px;
}

.docs-welcome p {
  margin-bottom: 6px;
}

.docs-back {
  margin-top: 20px;
}

.docs-edit-head,
.docs-read-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  border-bottom: 1px solid var(--border);
  padding-bottom: 14px;
  margin-bottom: 18px;
}

.docs-title {
  font-size: 26px;
  font-weight: 800;
  line-height: 1.4;
  word-break: break-word;
}

.docs-edit-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.docs-read-meta {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  color: var(--text-2);
  flex-wrap: wrap;
}

.docs-edit-btn {
  margin-left: auto;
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
