<script setup lang="ts">
// 文档详情：一篇「文档」的内部结构（它自己的文件与文件夹）
// - 文档之间彼此独立；这里只展示当前文档的后代，不会混入其它文档
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import type { DocDetail, DocNode } from '@/types'
import { timeAgo, avatarSrc } from '@/utils/format'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const route = useRoute()
const router = useRouter()
const docId = Number(route.params.id)

const tree = ref<DocNode[]>([])
const doc = ref<DocDetail | null>(null)
const loading = ref(true)
const error = ref('')
const expanded = ref<Set<number>>(new Set())

interface Row {
  node: DocNode
  level: number
}

function sortNodes(list: DocNode[]) {
  return [...list].sort((a, b) =>
    a.is_folder === b.is_folder ? a.title.localeCompare(b.title, 'zh-CN') : a.is_folder ? -1 : 1,
  )
}

/** 按展开状态把树拍平成可渲染的线性列表（带层级缩进） */
const rows = computed<Row[]>(() => {
  if (!doc.value) return []
  const out: Row[] = []
  const walk = (parentId: number, level: number) => {
    for (const n of sortNodes(tree.value.filter((x) => x.parent_id === parentId))) {
      out.push({ node: n, level })
      if (n.is_folder === 1 && expanded.value.has(n.id)) walk(n.id, level + 1)
    }
  }
  walk(doc.value.id, 0)
  return out
})

/** 全部后代的文件 / 文件夹统计 */
const stats = computed(() => {
  if (!doc.value) return { files: 0, folders: 0 }
  let files = 0
  let folders = 0
  const pending = [doc.value.id]
  while (pending.length) {
    const pid = pending.pop()!
    for (const n of tree.value) {
      if (n.parent_id !== pid) continue
      if (n.is_folder === 1) {
        folders++
        pending.push(n.id)
      } else files++
    }
  }
  return { files, folders }
})

/** 沿父链找到顶层文档 id（用于把文件/内部文件夹链接纠正到所属文档） */
function findTopDocId(node: DocNode): number | null {
  let cur: DocNode | null = node
  let guard = 0
  while (cur && cur.parent_id != null && guard++ < 50) {
    cur = tree.value.find((n) => n.id === cur!.parent_id) ?? null
  }
  return cur && cur.is_folder === 1 && cur.parent_id === null ? cur.id : null
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [treeData, detail] = await Promise.all([
      api.get<{ items: DocNode[] }>('/api/docs'),
      api.get<{ doc: DocDetail }>(`/api/docs/${docId}`),
    ])
    tree.value = treeData.items
    doc.value = detail.doc

    const node = treeData.items.find((n) => n.id === docId)
    if (!node) {
      error.value = '这篇文档不存在或已被删除'
      doc.value = null
      return
    }
    // 顶层文档以外的内容（文件 / 内部文件夹）→ 跳到它所属的文档
    if (!(node.is_folder === 1 && node.parent_id === null)) {
      const topId = findTopDocId(node)
      if (topId == null) {
        error.value = '这篇内容不属于任何文档'
        doc.value = null
        return
      }
      router.replace(
        node.is_folder === 1 ? `/docs/${topId}` : `/docs/${topId}/file/${node.id}`,
      )
    }
  } catch (e) {
    error.value = (e as Error).message || '加载失败'
    doc.value = null
  } finally {
    loading.value = false
  }
}

function toggle(id: number) {
  const s = new Set(expanded.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  expanded.value = s
}

function openNode(n: DocNode) {
  if (n.is_folder === 1) {
    toggle(n.id)
    return
  }
  if (!doc.value) return
  router.push(`/docs/${doc.value.id}/file/${n.id}`)
}

onMounted(load)
</script>

<template>
  <div class="page doc-page">
    <PageBar :title="doc?.title ?? '文档'" />

    <div v-if="loading" key="loading" class="skel-wrap">
      <div class="skeleton" style="height: 150px; border-radius: 12px; margin-bottom: 16px"></div>
      <div class="skeleton" style="height: 22px; width: 64%; margin-bottom: 12px"></div>
      <div v-for="i in 3" :key="i" class="skeleton" style="height: 44px; margin-bottom: 10px"></div>
    </div>

    <div v-if="!loading && error" key="error" class="state-wrap">
      <p class="state-title">{{ error }}</p>
      <router-link to="/docs"><van-button size="small" plain class="state-btn">回文档中心</van-button></router-link>
    </div>

    <div v-if="!loading && !error && doc" key="doc">
      <!-- 文档头 -->
      <div class="doc-head">
        <figure v-if="doc.cover" class="doc-fig">
          <img :src="doc.cover" class="doc-cover" alt="" loading="lazy" />
        </figure>
        <h1 class="doc-title">{{ doc.title }}</h1>
        <p v-if="doc.summary" class="doc-summary">{{ doc.summary }}</p>

        <router-link :to="`/user/${doc.author_username}`" class="doc-author">
          <img v-if="avatarSrc(doc.author_avatar)" :src="avatarSrc(doc.author_avatar)" class="da-avatar" alt="" loading="lazy" />
          <span v-else class="da-avatar da-fallback">{{ doc.author_name.slice(0, 1) }}</span>
          <span class="da-info">
            <span class="da-name">
              {{ doc.author_name }}
              <span v-if="doc.author_role === 'admin'" class="role-admin">管理员</span>
            </span>
            <span class="da-sub muted num">{{ timeAgo(doc.updated_at) }}更新</span>
          </span>
          <Icon name="chevronRight" :size="14" class="da-arrow" />
        </router-link>

        <p v-if="doc.author_signature" class="doc-sign muted">{{ doc.author_signature }}</p>
      </div>

      <!-- 内部结构 -->
      <div class="doc-body">
        <div class="tree-head">
          <span class="tree-title">文档内容</span>
          <span class="muted num tree-stat">
            {{ stats.files }} 个文件<template v-if="stats.folders"> · {{ stats.folders }} 个文件夹</template>
          </span>
        </div>

        <div v-if="!rows.length" class="tree-empty">
          <Icon name="folder" :size="26" class="tree-empty-ic" />
          <p class="state-title">这篇文档还是空的</p>
          <p class="muted">在桌面网页版打开这篇文档，就能往里面放文件与文件夹</p>
        </div>

        <ul v-else class="tree-list">
          <li
            v-for="r in rows"
            :key="r.node.id"
            class="tree-row press"
            :class="{ folder: r.node.is_folder === 1 }"
            :style="{ paddingLeft: `${12 + r.level * 16}px` }"
            @click="openNode(r.node)"
          >
            <Icon
              v-if="r.node.is_folder === 1"
              name="chevronDown"
              :size="13"
              class="tr-caret"
              :class="{ closed: !expanded.has(r.node.id) }"
            />
            <Icon :name="r.node.is_folder === 1 ? 'folder' : 'file'" :size="15" class="tr-ic" />
            <span class="tr-label ellipsis">{{ r.node.title }}</span>
            <span v-if="r.node.is_folder === 1" class="tr-meta muted">
              {{ tree.filter((x) => x.parent_id === r.node.id).length }} 项
            </span>
            <Icon v-else name="chevronRight" :size="13" class="tr-go" />
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped>
.doc-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.skel-wrap {
  padding: 16px 18px;
}

/* 文档头 */
.doc-head {
  padding: 0 18px 18px;
  border-bottom: 1px solid var(--border);
}

.doc-fig {
  margin: 0 0 14px;
}

.doc-cover {
  width: 100%;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.doc-title {
  font-size: 22px;
  font-weight: 800;
  line-height: 1.4;
  letter-spacing: 0.01em;
}

.doc-summary {
  margin-top: 9px;
  font-size: 14px;
  line-height: 1.75;
  color: var(--text-2);
  padding: 9px 12px;
  background: var(--bg-soft);
  border-radius: 8px;
  border-left: 3px solid var(--border-strong);
}

.doc-author {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 15px;
  color: var(--text);
}

.doc-author:hover {
  text-decoration: none;
}

.da-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.da-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 700;
  font-size: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.da-info {
  flex: 1;
  min-width: 0;
}

.da-name {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14.5px;
  font-weight: 700;
}

.da-sub {
  display: block;
  margin-top: 1px;
  font-size: 11.5px;
}

.da-arrow {
  color: var(--text-3);
  flex-shrink: 0;
}

.doc-sign {
  margin-top: 10px;
  font-size: 12.5px;
  line-height: 1.7;
}

/* 内部结构 */
.doc-body {
  padding: 14px 18px 0;
}

.tree-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}

.tree-title {
  font-size: 15px;
  font-weight: 800;
}

.tree-stat {
  font-size: 11.5px;
}

.tree-list {
  list-style: none;
}

.tree-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 13px 12px 13px 12px;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
}

.tree-row.folder {
  font-weight: 600;
}

.tr-caret {
  color: var(--text-3);
  transition: transform 0.15s;
  flex-shrink: 0;
}

.tr-caret.closed {
  transform: rotate(-90deg);
}

.tr-ic {
  color: var(--text-3);
  flex-shrink: 0;
}

.tree-row.folder .tr-ic {
  color: var(--brand);
}

.tr-label {
  flex: 1;
  min-width: 0;
  font-size: 14.5px;
}

.tr-meta {
  font-size: 11.5px;
  flex-shrink: 0;
}

.tr-go {
  color: var(--text-3);
  flex-shrink: 0;
}

.tree-empty {
  text-align: center;
  padding: 46px 20px;
}

.tree-empty-ic {
  color: var(--text-3);
  margin-bottom: 10px;
}

.state-wrap {
  text-align: center;
  padding: 70px 20px;
}

.state-title {
  font-size: 15.5px;
  font-weight: 700;
  margin-bottom: 6px;
}

.state-btn {
  margin-top: 18px;
  border-color: var(--border-strong);
  color: var(--text);
}
</style>
