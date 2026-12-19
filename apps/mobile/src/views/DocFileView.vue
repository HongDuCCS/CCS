<script setup lang="ts">
// 文件阅读页：文档内部某一篇「文件」（内容页）
// 正文 + 目录（大纲抽屉）+ 评论；作者可进入个人主页
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import type { Comment, DocDetail, DocNode } from '@/types'
import { fmtDateTime, avatarSrc } from '@/utils/format'
import MarkdownViewer from '@/components/MarkdownViewer.vue'
import CommentSection from '@/components/CommentSection.vue'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const route = useRoute()
const router = useRouter()
const docId = Number(route.params.id)
const fileId = Number(route.params.fileId)

const file = ref<DocDetail | null>(null)
const parentDoc = ref<DocNode | null>(null)
const comments = ref<Comment[]>([])
const loading = ref(true)
const commentsLoading = ref(true)
const error = ref('')

// ── 目录（大纲）──
interface TocItem {
  level: number
  text: string
  el: HTMLElement
}
const tocItems = ref<TocItem[]>([])
const tocOpen = ref(false)
const contentRef = ref<HTMLElement | null>(null)
let tocObserver: MutationObserver | null = null

function scanToc() {
  const root = contentRef.value
  if (!root) return
  const heads = Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6')) as HTMLElement[]
  tocItems.value = heads
    .map((h) => ({
      level: Number(h.tagName.slice(1)),
      text: (h.textContent ?? '').replace(/\s+/g, ' ').trim(),
      el: h,
    }))
    .filter((i) => i.text)
}

function jumpTo(item: TocItem) {
  tocOpen.value = false
  item.el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function stopTocObserver() {
  tocObserver?.disconnect()
  tocObserver = null
}

/** 等正文渲染完成后再扫描标题，并监听内容节点变化（切换文件/异步渲染）重扫 */
async function refreshToc() {
  await nextTick()
  const root = contentRef.value
  if (loading.value || error.value || !file.value || !root) {
    tocItems.value = []
    stopTocObserver()
    return
  }
  scanToc()
  stopTocObserver()
  if (typeof MutationObserver !== 'undefined') {
    tocObserver = new MutationObserver(() => scanToc())
    tocObserver.observe(root, { childList: true, subtree: true, characterData: true })
  }
}

async function load() {
  loading.value = true
  error.value = ''
  file.value = null
  tocItems.value = []
  stopTocObserver()
  try {
    const [treeData, detail] = await Promise.all([
      api.get<{ items: DocNode[] }>('/api/docs'),
      api.get<{ doc: DocDetail }>(`/api/docs/${fileId}`),
    ])
    const node = treeData.items.find((n) => n.id === fileId)
    if (!node || node.is_folder === 1) {
      error.value = '这篇内容不存在或已被删除'
      return
    }
    // 沿父链找到顶层文档，确认这条链接指向正确的文档
    let top: DocNode | null = node
    let guard = 0
    while (top && top.parent_id != null && guard++ < 50) {
      top = treeData.items.find((n) => n.id === top!.parent_id) ?? null
    }
    if (!top || top.is_folder !== 1 || top.parent_id !== null) {
      error.value = '这篇内容不属于任何文档'
      return
    }
    if (top.id !== docId) {
      router.replace(`/docs/${top.id}/file/${fileId}`)
      return
    }
    parentDoc.value = top
    file.value = detail.doc
  } catch (e) {
    const status = (e as { status?: number }).status ?? 0
    error.value = status === 404 ? '这篇内容不存在或已被删除' : (e as Error).message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function loadComments() {
  commentsLoading.value = true
  try {
    const data = await api.get<{ items: Comment[] }>(`/api/docs/${fileId}/comments`)
    comments.value = data.items
  } catch {
    /* 评论失败不阻断阅读 */
  } finally {
    commentsLoading.value = false
  }
}

const backTo = computed(() => (parentDoc.value ? `/docs/${parentDoc.value.id}` : '/docs'))

onMounted(() => {
  load()
  loadComments()
})

watch(
  [loading, () => file.value?.content],
  () => {
    void refreshToc()
  },
  { flush: 'post' },
)

onBeforeUnmount(stopTocObserver)
</script>

<template>
  <div class="page file-page">
    <PageBar :title="file?.title ?? '内容'">
      <template #right>
        <button v-if="tocItems.length" class="bar-action press" type="button" aria-label="目录" @click="tocOpen = true">
          <Icon name="list" :size="18" />
        </button>
      </template>
    </PageBar>

    <div v-if="loading" key="loading" class="skel-wrap">
      <div class="skeleton" style="height: 22px; width: 72%; margin-bottom: 14px"></div>
      <div v-for="i in 8" :key="i" class="skeleton" style="height: 14px; margin-bottom: 12px"></div>
    </div>

    <div v-if="!loading && error" key="error" class="state-wrap">
      <p class="state-title">{{ error }}</p>
      <router-link :to="backTo"><van-button size="small" plain class="state-btn">回所属文档</van-button></router-link>
    </div>

    <div v-if="!loading && !error && file" key="file" class="file-main">
      <!-- 所属文档（面包屑） -->
      <router-link v-if="parentDoc" :to="backTo" class="crumb">
        <Icon name="fileText" :size="13" />
        <span class="ellipsis">《{{ parentDoc.title }}》</span>
      </router-link>

      <article class="file-body">
        <h1 class="file-title">{{ file.title }}</h1>

        <router-link :to="`/user/${file.author_username}`" class="file-author">
          <img v-if="avatarSrc(file.author_avatar)" :src="avatarSrc(file.author_avatar)" class="fa-avatar" alt="" loading="lazy" />
          <span v-else class="fa-avatar fa-fallback">{{ file.author_name.slice(0, 1) }}</span>
          <span class="fa-info">
            <span class="fa-name">
              {{ file.author_name }}
              <span v-if="file.author_role === 'admin'" class="role-admin">管理员</span>
            </span>
            <span class="fa-sub muted num">{{ fmtDateTime(file.updated_at) }} 更新</span>
          </span>
        </router-link>

        <div v-if="file.summary" class="file-summary">{{ file.summary }}</div>

        <div ref="contentRef" class="file-content">
          <MarkdownViewer :content="file.content || '（空白文件）'" />
        </div>

        <!-- 评论（文档评论，支持回复） -->
        <CommentSection
          :items="comments"
          :loading="commentsLoading"
          :post-url="`/api/docs/${fileId}/comments`"
          delete-base="/api/doc-comments"
          :author-username="file.author_username"
          placeholder="友善发言，理性讨论…"
          @refresh="loadComments"
        />
      </article>
    </div>

    <!-- 目录抽屉（放在根节点内，保证页面组件单根） -->
    <van-popup v-model:show="tocOpen" position="bottom" round class="toc-pop" teleport="body">
      <div class="toc-head">
        <span>目录</span>
        <button class="toc-close press" type="button" aria-label="关闭" @click="tocOpen = false">
          <Icon name="x" :size="15" />
        </button>
      </div>
      <div class="toc-body">
        <button
          v-for="(item, i) in tocItems"
          :key="i"
          class="toc-item press"
          type="button"
          :style="{ paddingLeft: `${14 + (item.level - 1) * 14}px` }"
          @click="jumpTo(item)"
        >
          {{ item.text }}
        </button>
      </div>
    </van-popup>
  </div>
</template>

<style scoped>
.file-page {
  background: var(--bg);
  padding-bottom: calc(70px + env(safe-area-inset-bottom));
}

.bar-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text);
}

.skel-wrap {
  padding: 16px 18px;
}

.crumb {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 12px 18px 0;
  padding: 6px 11px;
  background: var(--bg-soft);
  border-radius: 8px;
  color: var(--text-2);
  font-size: 12.5px;
}

.crumb:hover {
  text-decoration: none;
  color: var(--text);
}

.file-body {
  padding: 14px 18px 0;
}

.file-title {
  font-size: 21px;
  font-weight: 800;
  line-height: 1.45;
  color: var(--text);
}

.file-author {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 14px 0 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
  color: var(--text);
}

.file-author:hover {
  text-decoration: none;
}

.fa-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.fa-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 700;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.fa-info {
  min-width: 0;
}

.fa-name {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 700;
}

.fa-sub {
  display: block;
  margin-top: 1px;
  font-size: 11.5px;
}

.file-summary {
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--text-2);
  padding: 9px 12px;
  background: var(--bg-soft);
  border-radius: 8px;
  border-left: 3px solid var(--border-strong);
  margin-bottom: 14px;
}

/* 目录抽屉 */
.toc-pop {
  max-height: 68vh;
  padding-bottom: env(safe-area-inset-bottom);
}

.toc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px 10px;
  font-size: 15px;
  font-weight: 800;
  border-bottom: 1px solid var(--border);
}

.toc-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: var(--bg-soft);
  color: var(--text-2);
}

.toc-body {
  max-height: 52vh;
  overflow-y: auto;
  padding: 8px 0 14px;
}

.toc-item {
  display: block;
  width: 100%;
  text-align: left;
  border: none;
  background: transparent;
  color: var(--text-2);
  font-size: 14px;
  font-family: inherit;
  padding: 10px 18px;
  line-height: 1.5;
}

.toc-item:active {
  background: var(--hover);
  color: var(--text);
}

/* 状态 */
.state-wrap {
  text-align: center;
  padding: 76px 20px;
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
