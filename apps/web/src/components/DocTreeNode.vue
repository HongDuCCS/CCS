<script setup lang="ts">
// 文档树递归节点（自包含：通过 provide/inject 访问树数据与操作）
// 文件夹可展开/收起；文件点击打开；悬停显示 新建/重命名/删除
import { computed, inject, type Ref } from 'vue'
import Icon from '@/components/Icon.vue'

export interface DocNode {
  id: number
  parent_id: number | null
  title: string
  is_folder: number
  author_id: number
  author_name: string
  author_username: string
  author_avatar?: string | null
  cover?: string
  summary?: string
  updated_at: string
}

export interface DocTreeApi {
  tree: Ref<DocNode[]>
  expanded: Ref<Set<number>>
  activeId: Ref<number | null>
  canManageNode: (n: DocNode) => boolean
  renamingId: Ref<number | null>
  renameName: Ref<string>
  toggleFolder: (id: number) => void
  clickNode: (n: DocNode) => void
  openCreate: (type: 'doc' | 'file' | 'folder', parentId: number | null) => void
  startRename: (n: DocNode) => void
  doRename: () => void
  removeNode: (n: DocNode) => void
}

const api = inject<DocTreeApi>('doc-tree')!
const props = defineProps<{
  node: DocNode
  depth: number
}>()

const children = computed(() =>
  api.tree.value
    .filter((n) => n.parent_id === props.node.id)
    .sort((a, b) => {
      if (a.is_folder !== b.is_folder) return a.is_folder ? -1 : 1
      return a.title.localeCompare(b.title, 'zh-CN')
    }),
)
const isFolder = computed(() => props.node.is_folder === 1)
const isOpen = computed(() => api.expanded.value.has(props.node.id))
const isActive = computed(() => api.activeId.value === props.node.id)
const renaming = computed(() => api.renamingId.value === props.node.id)
const canManage = computed(() => api.canManageNode(props.node))
const pad = computed(() => `${props.depth * 15}px`)
</script>

<template>
  <!-- 文件夹 -->
  <div v-if="isFolder" class="tn-folder">
    <div class="tn-row" :class="{ folder: true }" :style="{ paddingLeft: pad }" @click="api.toggleFolder(node.id)">
      <Icon name="chevronDown" :size="13" class="tn-caret" :class="{ closed: !isOpen }" />
      <Icon name="folder" :size="15" class="tn-icon-folder" />
      <span class="tn-label">{{ node.title }}</span>
      <span v-if="canManage" class="tn-actions" @click.stop>
        <button class="tn-act" title="在此新建文件" @click="api.openCreate('file', node.id)">
          <Icon name="plus" :size="12" />
        </button>
        <button class="tn-act" title="在此新建文件夹" @click="api.openCreate('folder', node.id)">
          <Icon name="folder" :size="12" />
        </button>
        <button class="tn-act" title="重命名" @click="api.startRename(node)">
          <Icon name="pen" :size="11" />
        </button>
        <button class="tn-act danger" title="删除" @click="api.removeNode(node)">
          <Icon name="trash" :size="12" />
        </button>
      </span>
    </div>

    <div v-if="renaming" class="tn-inline" :style="{ paddingLeft: `calc(${pad} + 20px)` }">
      <input
        v-model="api.renameName.value"
        class="input input-sm"
        maxlength="60"
        placeholder="新名称"
        @keyup.enter="api.doRename()"
        @keyup.esc="api.renamingId.value = null"
      />
      <button class="btn btn-sm btn-primary" @click="api.doRename()">确定</button>
    </div>

    <template v-if="isOpen">
      <DocTreeNode v-for="c in children" :key="c.id" :node="c" :depth="depth + 1" />
    </template>
  </div>

  <!-- 文件 -->
  <div
    v-else
    class="tn-row"
    :class="{ file: true, current: isActive }"
    :style="{ paddingLeft: pad }"
    @click="api.clickNode(node)"
  >
    <Icon name="file" :size="14" class="tn-icon-file" />
    <span class="tn-label">{{ node.title }}</span>
    <span v-if="canManage" class="tn-actions" @click.stop>
      <button class="tn-act" title="重命名" @click="api.startRename(node)">
        <Icon name="pen" :size="11" />
      </button>
      <button class="tn-act danger" title="删除" @click="api.removeNode(node)">
        <Icon name="trash" :size="12" />
      </button>
    </span>
    <div v-if="renaming" class="tn-inline tn-inline-overlay">
      <input
        v-model="api.renameName.value"
        class="input input-sm"
        maxlength="60"
        placeholder="新名称"
        @keyup.enter="api.doRename()"
        @keyup.esc="api.renamingId.value = null"
      />
      <button class="btn btn-sm btn-primary" @click="api.doRename()">确定</button>
    </div>
  </div>
</template>

<style scoped>
.tn-folder {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.tn-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 6px;
  border-radius: 0;
  cursor: pointer;
  color: var(--text-2);
  font-family: var(--font-mono);
  font-size: 12px;
  transition: background-color 0.13s, color 0.13s;
  user-select: none;
}

.tn-row:hover {
  background: var(--hover);
  color: var(--text);
}

.tn-row.folder {
  font-weight: 600;
}

.tn-row.file.current {
  background: transparent;
  color: var(--accent);
  font-weight: 700;
  box-shadow: inset 2px 0 0 var(--accent);
}

.tn-caret {
  flex-shrink: 0;
  color: var(--text-3);
  transition: transform 0.15s;
}

.tn-caret.closed {
  transform: rotate(-90deg);
}

.tn-icon-folder {
  flex-shrink: 0;
  color: var(--accent);
}

.tn-icon-file {
  flex-shrink: 0;
  color: var(--text-3);
}

.tn-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tn-actions {
  display: none;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.tn-row:hover .tn-actions {
  display: inline-flex;
}

.tn-act {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  background: transparent;
  color: var(--text-3);
  border-radius: 0;
  cursor: pointer;
}

.tn-act:hover {
  background: transparent;
  color: var(--accent);
}

.tn-act.danger:hover {
  background: var(--danger-bg);
  color: var(--danger);
}

.tn-inline {
  display: flex;
  gap: 6px;
  padding-bottom: 6px;
}

.tn-inline-overlay {
  position: absolute;
  right: 4px;
  top: 100%;
  margin-top: 2px;
  z-index: 10;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 0;
  padding: 5px;
}

.input-sm {
  padding: 4px 9px;
  font-size: 13px;
  width: 170px;
}
</style>
