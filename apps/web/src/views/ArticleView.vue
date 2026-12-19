<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import type { Article } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'
import { useReadingStore } from '@/stores/reading'
import Icon from '@/components/Icon.vue'
import MarkdownViewer from '@/components/MarkdownViewer.vue'
import OutlineSidebar from '@/components/OutlineSidebar.vue'
import { scrollToElement } from '@/utils/scroll'
import { generateAvatar } from '@/utils/avatar'

const route = useRoute()
const auth = useAuthStore()
const reading = useReadingStore()
const router = useRouter()
const article = ref<Article | null>(null)
const loading = ref(true)
const error = ref('')
const contentRef = ref<HTMLElement | null>(null)

// ── 评论区 ──
interface CommentItem {
  id: number
  parent_id: number | null
  content: string
  created_at: string
  username: string
  nickname: string
  avatar: string
}
const comments = ref<CommentItem[]>([])
const commentText = ref('')
const commenting = ref(false)
const commentError = ref('')
const commentsModal = ref(false)
// 正在回复的目标评论（null = 发表顶层评论）
const replyTo = ref<CommentItem | null>(null)

// 顶层评论列表（抖音式：回复全部平铺展示在根评论下）
const topComments = computed(() => comments.value.filter((c) => c.parent_id === null))

// 某根评论 id 下的全部后代回复（按时间顺序平铺）
function rootIdOf(c: CommentItem): number {
  let cur = c
  const seen = new Set<number>()
  while (cur.parent_id) {
    if (seen.has(cur.id)) break // 防御异常数据
    seen.add(cur.id)
    const p = comments.value.find((x) => x.id === cur.parent_id)
    if (!p) break
    cur = p
  }
  return cur.id
}

function repliesOf(rootId: number): CommentItem[] {
  return comments.value.filter((c) => c.id !== rootId && rootIdOf(c) === rootId)
}

// 查找某条评论的直接父评论（用于显示「回复 @昵称」）
function parentOf(c: CommentItem): CommentItem | null {
  if (!c.parent_id) return null
  return comments.value.find((x) => x.id === c.parent_id) ?? null
}

function openComments() {
  commentsModal.value = true
  commentError.value = ''
  replyTo.value = null
  commentText.value = ''
  loadComments()
}

// 点击某条评论的「回复」：底部输入框进入回复模式
function startReply(c: CommentItem) {
  replyTo.value = c
  commentError.value = ''
  // 弹窗底部输入框聚焦
  requestAnimationFrame(() => {
    const ta = document.querySelector<HTMLTextAreaElement>('.cm-foot textarea')
    ta?.focus()
  })
}

function cancelReply() {
  replyTo.value = null
  commentText.value = ''
}

function onCommentsKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && commentsModal.value && !deleteModal.value && !lightbox.value) {
    commentsModal.value = false
  }
}

let commentsSeq = 0

async function loadComments() {
  const articleId = article.value?.id
  const seq = ++commentsSeq
  if (!articleId) {
    comments.value = []
    return
  }
  try {
    const data = await api.get<{ items: CommentItem[] }>(
      `/api/articles/${articleId}/comments`,
    )
    // 丢弃已切走文章或更晚发起的请求的过期响应
    if (seq !== commentsSeq || article.value?.id !== articleId) return
    comments.value = data.items
  } catch {
    if (seq === commentsSeq) comments.value = []
  }
}

async function postComment() {
  commentError.value = ''
  const content = commentText.value.trim()
  if (!content) {
    commentError.value = '评论内容不能为空'
    return
  }
  if (content.length > 500) {
    commentError.value = '评论不能超过 500 字'
    return
  }
  commenting.value = true
  const articleId = article.value?.id
  if (!articleId) {
    commentError.value = '文章尚未加载，请稍后再试'
    commenting.value = false
    return
  }
  try {
    await api.post(`/api/articles/${articleId}/comments`, {
      content,
      // 回复目标评论 id（无则发表顶层评论）
      parent_id: replyTo.value?.id ?? null,
    })
    if (article.value?.id === articleId) {
      commentText.value = ''
      replyTo.value = null
      await loadComments()
    }
  } catch (e) {
    commentError.value = (e as Error).message
  } finally {
    commenting.value = false
  }
}

function canDeleteComment(c: CommentItem) {
  if (!auth.isLoggedIn) return false
  // 管理员、评论作者、文章作者可删
  if (auth.isAdmin) return true
  if (auth.user?.username === c.username) return true
  return auth.user?.username === article.value?.author_username
}

async function removeComment(c: CommentItem) {
  if (!confirm(`确定删除「${c.nickname}」的这条评论吗？`)) return
  try {
    await api.delete(`/api/comments/${c.id}`)
    await loadComments()
  } catch (e) {
    commentError.value = (e as Error).message
  }
}

// ── 删除文章（大确认窗口） ──
const deleteModal = ref(false)
const deleting = ref(false)
const deleteError = ref('')

async function doDelete() {
  if (!article.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await api.delete(`/api/articles/${article.value.id}`)
    deleteModal.value = false
    router.push('/articles')
  } catch (e) {
    deleteError.value = (e as Error).message
  } finally {
    deleting.value = false
  }
}

// ── 长按 1.2 秒删除（ease-out 缓动：由快到慢；松手快速回退） ──
const HOLD_MS = 1200
const holding = ref(false)
const pressProgress = ref(0)
let rafId: number | null = null
let holdStart = 0

function startHold() {
  if (deleting.value) return
  holdStart = performance.now()
  holding.value = true
  const tick = (now: number) => {
    const elapsed = now - holdStart
    const t = Math.min(1, elapsed / HOLD_MS)
    // 四次 ease-out：起步更快、接近满格时放缓
    pressProgress.value = (1 - Math.pow(1 - t, 4)) * 100
    if (t >= 1) {
      stopHold()
      doDelete()
      return
    }
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

function stopHold() {
  holding.value = false
  pressProgress.value = 0
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

onBeforeUnmount(() => {
  if (rafId !== null) cancelAnimationFrame(rafId)
})

// 正文渲染：改用与编辑器同内核的 MarkdownViewer（KaTeX/代码高亮等与编辑预览完全一致）
const contentHtml = computed(() => (article.value ? article.value.content : ''))

// 修改文章：作者本人或管理员可见
const canEdit = computed(
  () =>
    !!article.value &&
    auth.isLoggedIn &&
    (auth.isAdmin || auth.user?.username === article.value.author_username),
)

// ── 图片灯箱 ──
const lightbox = ref<{ imgs: string[]; index: number } | null>(null)
const zoom = ref(1)
const dragPos = ref({ x: 0, y: 0 })
const dragging = ref(false)
let dragStart = { x: 0, y: 0, ox: 0, oy: 0 }

function resetView() {
  zoom.value = 1
  dragPos.value = { x: 0, y: 0 }
}

function onPointerDown(e: PointerEvent) {
  if (zoom.value <= 1) return
  dragging.value = true
  dragStart = { x: e.clientX, y: e.clientY, ox: dragPos.value.x, oy: dragPos.value.y }
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!dragging.value) return
  dragPos.value = {
    x: dragStart.ox + (e.clientX - dragStart.x),
    y: dragStart.oy + (e.clientY - dragStart.y),
  }
}

function onPointerUp() {
  dragging.value = false
}

function collectImgs(): string[] {
  const el = contentRef.value
  if (!el) return []
  return Array.from(el.querySelectorAll('img')).map((i) => (i as HTMLImageElement).src)
}

function openLb(imgs: string[], index: number) {
  lightbox.value = { imgs, index }
  resetView()
}

function onContentClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (target.tagName === 'IMG') {
    const src = (target as HTMLImageElement).src
    const imgs = collectImgs()
    const index = imgs.indexOf(src)
    openLb(imgs, index >= 0 ? index : 0)
  }
}

function closeLb() {
  lightbox.value = null
}

function prevLb() {
  if (!lightbox.value) return
  resetView()
  lightbox.value.index =
    (lightbox.value.index - 1 + lightbox.value.imgs.length) % lightbox.value.imgs.length
}

function nextLb() {
  if (!lightbox.value) return
  resetView()
  lightbox.value.index = (lightbox.value.index + 1) % lightbox.value.imgs.length
}

function zoomBy(delta: number) {
  zoom.value = Math.min(3, Math.max(0.5, Math.round((zoom.value + delta) * 100) / 100))
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  zoomBy(e.deltaY < 0 ? 0.15 : -0.15)
}

const currentLbSrc = computed(() =>
  lightbox.value ? lightbox.value.imgs[lightbox.value.index] : '',
)

function onKeydown(e: KeyboardEvent) {
  // 优先关闭评论弹窗
  if (e.key === 'Escape' && commentsModal.value) {
    commentsModal.value = false
    return
  }
  if (!lightbox.value) return
  if (e.key === 'Escape') closeLb()
  else if (e.key === 'ArrowLeft') prevLb()
  else if (e.key === 'ArrowRight') nextLb()
}

// ── 大纲（目录）──
interface TocItem {
  level: number
  text: string
  el: HTMLElement
}
const tocItems = ref<TocItem[]>([])
const activeToc = ref(-1)
let tocObserver: MutationObserver | null = null
let tocScanTimer: number | null = null
let tocScrollRaf = 0

// 扫描正文标题生成目录
function scanToc() {
  const root = contentRef.value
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
  if (tocScanTimer !== null) window.clearTimeout(tocScanTimer)
  tocScanTimer = window.setTimeout(() => {
    tocScanTimer = null
    scanToc()
  }, 120)
}

function initTocObserver() {
  if (!contentRef.value) return
  if (!tocObserver) {
    tocObserver = new MutationObserver(() => scheduleTocScan())
    tocObserver.observe(contentRef.value, { childList: true, subtree: true })
  }
  scanToc()
}

// 点击目录项 → 平滑滚动到标题（期间暂不高亮跳动，等滚动稳定）
let tocJumpUntil = 0
function jumpToHeading(item: TocItem) {
  tocJumpUntil = Date.now() + 700
  activeToc.value = tocItems.value.indexOf(item)
  scrollToElement(item.el)
}

function onOutlineSelect(index: number) {
  const item = tocItems.value[index]
  if (item) jumpToHeading(item)
}

// 滚动时更新当前高亮的目录项
function updateActiveToc() {
  // 点击目录后的平滑滚动过程中不闪动高亮
  if (Date.now() < tocJumpUntil) return
  const items = tocItems.value
  if (!items.length) {
    activeToc.value = -1
    return
  }
  // 页面顶部以下 ~110px 处视作阅读位置（避开导航栏与留白）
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
  if (tocScrollRaf) cancelAnimationFrame(tocScrollRaf)
  tocScrollRaf = requestAnimationFrame(() => {
    tocScrollRaf = 0
    updateActiveToc()
  })
}

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onTocScroll, { passive: true })
  try {
    const data = await api.get<{ article: Article }>(`/api/articles/${route.params.id}`)
    article.value = data.article
    await loadComments()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
})

// 文章加载完成（article 就绪且 loading 结束）后初始化大纲
// 注意：article 赋值时 loading 仍为 true（spinner 分支），contentRef 尚未渲染，
// 必须等 loading 变 false 后再扫描
watch(
  [article, loading],
  () => {
    if (!article.value || loading.value) return
    tocItems.value = []
    activeToc.value = -1
    tocObserver?.disconnect()
    tocObserver = null
    // 同步文章信息给全局导航栏（评论数 / 修改删除权限）
    reading.setArticle({
      id: article.value.id,
      title: article.value.title,
      commentCount: comments.value.length,
      canEdit: canEdit.value,
    })
    nextTick(() => initTocObserver())
  },
)

// 导航栏「评论」按钮 → 打开本页评论弹窗
function onReadingComments() {
  openComments()
}

// 导航栏「删除」按钮 → 打开删除确认
function onReadingDelete() {
  if (canEdit.value) deleteModal.value = true
}

watch(
  () => comments.value.length,
  (n) => reading.setCommentCount(n),
)

watch(canEdit, (v) => reading.setCanEdit(v))

onMounted(() => {
  window.addEventListener('ccs:open-comments', onReadingComments)
  window.addEventListener('ccs:delete-article', onReadingDelete)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onTocScroll)
  window.removeEventListener('ccs:open-comments', onReadingComments)
  window.removeEventListener('ccs:delete-article', onReadingDelete)
  tocObserver?.disconnect()
  tocObserver = null
  if (tocScanTimer !== null) window.clearTimeout(tocScanTimer)
  if (tocScrollRaf) cancelAnimationFrame(tocScrollRaf)
  reading.clear()
})

function fmtDate(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function fmtTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}
</script>

<template>
  <div class="container wide">
    <div v-if="loading" class="loading"><span class="spinner"></span></div>
    <div v-else-if="error" class="alert alert-error">{{ error }}</div>

    <div v-else-if="article" class="article-layout" :class="{ 'layout-no-toc': !tocItems.length }">
      <!-- 左栏：个人信息 + 文章概括 -->
      <aside class="side side-left">
        <div class="card author-card">
          <router-link :to="`/user/${article.author_username}`" class="author-head">
            <img
              :src="article.author_avatar || generateAvatar(article.author_username)"
              class="author-avatar"
              alt=""
              loading="lazy"
              decoding="async"
            />
            <div class="author-head-info">
              <div class="author-name">
                {{ article.author_name }}
                <span class="badge" :class="article.author_role === 'admin' ? 'badge-blue' : 'badge-gray'">
                  {{ article.author_role === 'admin' ? '管理员' : '成员' }}
                </span>
              </div>
              <div class="author-username mono">@{{ article.author_username }}</div>
            </div>
          </router-link>

          <p v-if="article.author_signature" class="author-signature">
            {{ article.author_signature }}
          </p>
          <p v-if="article.author_created_at" class="muted" style="font-size: 12px">
            加入于 {{ fmtDate(article.author_created_at) }}
          </p>

          <router-link :to="`/user/${article.author_username}`" class="view-profile">
            查看个人主页
            <Icon name="arrowRight" :size="13" />
          </router-link>
        </div>

        <div class="card info-card">
          <h2 class="info-title">文章概括</h2>
          <img
            v-if="article.cover"
            :src="article.cover"
            class="info-cover"
            alt="封面"
            loading="lazy"
            decoding="async"
            @click="openLb([article.cover], 0)"
          />
          <div class="info-row">
            <span class="info-label">分类</span>
            <span class="badge badge-blue">{{ CATEGORY_LABELS[article.category] ?? article.category }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">发布于</span>
            <span class="muted">{{ fmtDate(article.published_at ?? article.created_at) }}</span>
          </div>
          <p v-if="article.summary" class="info-summary">{{ article.summary }}</p>
        </div>

      </aside>

      <!-- 中栏：正文（居中） -->
      <main class="main">
        <h1 class="title">{{ article.title }}</h1>

        <div
          ref="contentRef"
          class="content"
          @click="onContentClick"
        >
          <MarkdownViewer v-if="contentHtml" :content="contentHtml" />
        </div>
        <div class="foot muted">
          <router-link to="/">← 返回首页</router-link>
        </div>
      </main>

      <!-- 右栏：大纲（VitePress 式轻量导航） -->
      <aside v-if="tocItems.length" class="side side-right">
        <div class="toc-panel">
          <p class="toc-title">本页大纲</p>
          <OutlineSidebar :items="tocItems" :active-index="activeToc" @select="onOutlineSelect" />
        </div>
      </aside>
    </div>

    <!-- 图片灯箱 -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="lightbox" class="lb-mask" @click.self="closeLb" @wheel="onWheel">
        <button class="lb-btn lb-close" type="button" title="关闭（Esc）" @click="closeLb">
          <Icon name="x" :size="20" />
        </button>
        <button
          v-if="lightbox.imgs.length > 1"
          class="lb-btn lb-prev"
          type="button"
          title="上一张（←）"
          @click="prevLb"
        >
          <Icon name="chevronLeft" :size="26" />
        </button>
        <img
          :src="currentLbSrc"
          class="lb-img"
          :class="{ 'lb-dragging': dragging }"
          alt="预览"
          draggable="false"
          :style="{
            transform: `scale(${zoom}) translate(${dragPos.x}px, ${dragPos.y}px)`,
            cursor: zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'zoom-in',
          }"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        />
        <button
          v-if="lightbox.imgs.length > 1"
          class="lb-btn lb-next"
          type="button"
          title="下一张（→）"
          @click="nextLb"
        >
          <Icon name="chevronRight" :size="26" />
        </button>

        <!-- 缩放条 -->
        <div class="lb-zoombar">
          <span class="lb-counter">
            {{ lightbox.index + 1 }} / {{ lightbox.imgs.length }}
          </span>
          <div class="lb-zoom-controls">
            <button class="lb-zoom-btn" type="button" title="缩小" @click="zoomBy(-0.25)">
              <Icon name="minus" :size="16" />
            </button>
            <span class="lb-zoom-value">{{ Math.round(zoom * 100) }}%</span>
            <button class="lb-zoom-btn" type="button" title="放大" @click="zoomBy(0.25)">
              <Icon name="plus" :size="16" />
            </button>
            <button class="lb-zoom-btn" type="button" title="适应窗口（1:1）" @click="zoom = 1">
              <Icon name="maximize" :size="15" />
            </button>
          </div>
          <a
            class="lb-btn lb-download"
            :href="currentLbSrc"
            download
            target="_blank"
            rel="noopener"
          >
            <Icon name="download" :size="17" />
            下载
          </a>
        </div>
      </div>
      </transition>
    </teleport>
    <!-- 评论区弹窗 -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="commentsModal" class="cm-mask" @click.self="commentsModal = false">
          <div class="cm-modal">
            <div class="cm-head">
              <h3>
                评论
                <span class="comments-count">{{ comments.length }}</span>
              </h3>
              <button class="cm-close" type="button" title="关闭（Esc）" @click="commentsModal = false">
                <Icon name="x" :size="18" />
              </button>
            </div>

            <div v-if="commentError" class="alert alert-error" style="margin: 0 22px 10px; padding: 8px 12px; font-size: 13px">
              {{ commentError }}
            </div>

            <div class="cm-body">
              <div v-if="!comments.length" class="muted" style="font-size: 13.5px; text-align: center; padding: 40px 0">
                还没有评论，来抢沙发～
              </div>
              <TransitionGroup v-else name="comment" tag="ul" class="comment-list">
                <!-- 顶层评论 + 其下回复 -->
                <li v-for="c in topComments" :key="c.id" class="comment-group">
                  <div class="comment-item">
                    <router-link :to="`/user/${c.username}`" class="comment-avatar-link">
                      <img
                        :src="c.avatar || generateAvatar(c.username)"
                        class="comment-avatar"
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                    </router-link>
                    <div class="comment-body">
                      <div class="comment-head">
                        <router-link :to="`/user/${c.username}`" class="comment-nick">{{ c.nickname }}</router-link>
                        <span class="muted">{{ fmtTime(c.created_at) }}</span>
                        <button
                          v-if="canDeleteComment(c)"
                          class="comment-del"
                          type="button"
                          title="删除评论"
                          @click="removeComment(c)"
                        >
                          <Icon name="x" :size="12" />
                        </button>
                      </div>
                      <p class="comment-content">{{ c.content }}</p>
                      <button class="reply-btn" type="button" @click="startReply(c)">
                        <Icon name="message" :size="12" />
                        回复
                      </button>
                    </div>
                  </div>

                  <!-- 该评论下的回复（可多层，统一缩进展示） -->
                  <ul v-if="repliesOf(c.id).length" class="reply-list">
                    <li v-for="r in repliesOf(c.id)" :key="r.id" class="comment-item">
                      <router-link :to="`/user/${r.username}`" class="comment-avatar-link">
                        <img
                          :src="r.avatar || generateAvatar(r.username)"
                          class="comment-avatar comment-avatar-sm"
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      </router-link>
                      <div class="comment-body">
                        <div class="comment-head">
                          <router-link :to="`/user/${r.username}`" class="comment-nick">{{ r.nickname }}</router-link>
                          <span class="muted">{{ fmtTime(r.created_at) }}</span>
                          <button
                            v-if="canDeleteComment(r)"
                            class="comment-del"
                            type="button"
                            title="删除评论"
                            @click="removeComment(r)"
                          >
                            <Icon name="x" :size="12" />
                          </button>
                        </div>
                        <p class="comment-content">
                          <template v-if="parentOf(r)">
                            回复
                            <router-link :to="`/user/${parentOf(r)!.username}`" class="reply-at-link"
                              >@{{ parentOf(r)!.nickname }}</router-link
                            >：
                          </template>
                          {{ r.content }}
                        </p>
                        <button class="reply-btn" type="button" @click="startReply(r)">
                          <Icon name="message" :size="12" />
                          回复
                        </button>
                      </div>
                    </li>
                  </ul>
                </li>
              </TransitionGroup>
            </div>

            <div class="cm-foot">
              <template v-if="auth.isLoggedIn">
                <div v-if="replyTo" class="reply-target">
                  <span>
                    回复
                    <router-link
                      v-if="replyTo.username"
                      :to="`/user/${replyTo.username}`"
                      class="reply-at-link"
                      @click="commentsModal = false"
                    >@{{ replyTo.nickname }}</router-link>
                    ：{{ replyTo.content.slice(0, 30) }}{{ replyTo.content.length > 30 ? '…' : '' }}
                  </span>
                  <button class="reply-cancel" type="button" title="取消回复" @click="cancelReply">
                    <Icon name="x" :size="13" />
                  </button>
                </div>
                <textarea
                  v-model="commentText"
                  class="textarea"
                  style="min-height: 64px; font-size: 13.5px"
                  :placeholder="replyTo ? `回复 @${replyTo.nickname}…` : '友善发言，理性讨论…'"
                  maxlength="500"
                  @keydown.ctrl.enter="postComment"
                />
                <div class="cm-submit-row">
                  <span class="muted" style="font-size: 12px">Ctrl+Enter 快捷发表</span>
                  <button class="btn btn-sm btn-primary" :disabled="commenting" @click="postComment">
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

    <!-- 删除文章确认窗口 -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="deleteModal" class="del-mask" @click.self="deleteModal = false">
        <div class="del-modal">
          <div class="del-icon"><Icon name="x" :size="30" /></div>
          <h3 class="del-title">确定删除这篇文章吗？</h3>
          <p class="del-article">《{{ article?.title }}》</p>
          <div v-if="deleteError" class="alert alert-error">{{ deleteError }}</div>
          <p class="del-warn">
            删除后文章内容及其全部评论将<strong>永久删除，无法恢复</strong>。<br />
            请确认是否继续操作。
          </p>
          <div class="del-actions">
            <button
              class="btn btn-danger btn-hold"
              :class="{ 'is-holding': holding }"
              :disabled="deleting"
              @pointerdown.prevent="startHold"
              @pointerup="stopHold"
              @pointerleave="stopHold"
              @pointercancel="stopHold"
              @contextmenu.prevent
            >
              <span class="hold-bar" :style="{ width: pressProgress + '%' }"></span>
              <span class="hold-label">长按删除</span>
            </button>
            <button class="btn" :disabled="deleting" @click="deleteModal = false">取消</button>
          </div>
        </div>
      </div>
      </transition>
    </teleport>
  </div>
</template>

<style scoped>
.wide {
  max-width: 1320px;
}

/* 三栏：左（作者/概括/评论，加宽）｜中（正文，占大）｜右（大纲，更窄） */
.article-layout {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr) 190px;
  gap: 26px;
  align-items: start;
}

/* 无标题（无大纲）时正文占满右侧空间 */
.layout-no-toc {
  grid-template-columns: 280px minmax(0, 1fr);
}

.layout-no-toc .side-right {
  display: none;
}

/* ── 侧栏通用 ── */
.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.side-left {
  position: sticky;
  top: 66px;
}

.side-right {
  position: sticky;
  top: 66px;
}

/* ── 大纲（VitePress 式：细字 + 左侧竖条指示、无背景块）── */
.toc-panel {
  min-width: 0;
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
  /* 不限高度、不做内部滚动：条目平铺下去，靠整体平移来跟随阅读焦点 */
  position: relative; /* 作为条目的 offsetParent，便于计算居中位移 */
  transition: transform 0.28s ease;
}

.toc-item {
  display: block;
  flex: none; /* 关键：防止 flex 压缩导致条目录叠在一起 */
  border: none;
  background: transparent;
  text-align: left;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--text-2);
  padding: 3px 8px 3px 10px;
  /* border-radius: 5px; */
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  /* VitePress 式竖条：平时透明，激活/悬停点亮 */
  box-shadow: inset 2px 0 0 0 transparent;
  transition: color 0.15s, box-shadow 0.15s, background-color 0.15s;
  user-select: none; 
}

.toc-item:hover {
  background: var(--bg-soft);
  color: var(--text);
  text-decoration: none;
  box-shadow: inset 2px 0 0 0 var(--text-3);
}

.toc-item.active {
  color: var(--brand);
  background: var(--brand-light);
  font-weight: 600;
  box-shadow: inset 2px 0 0 0 var(--brand);
}

.author-card {
  padding: 20px;
}

.author-head {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--text);
  text-decoration: none;
  margin-bottom: 12px;
}

.author-head:hover {
  text-decoration: none;
}

.author-head:hover .author-name {
  color: var(--brand);
}

.author-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--card);
  box-shadow: 0 0 0 1px var(--border), 0 6px 16px rgba(0, 0, 0, 0.1);
  flex-shrink: 0;
}

.author-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.author-head-info {
  min-width: 0;
}

.author-name {
  font-weight: 700;
  font-size: 15.5px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  transition: color 0.15s;
}

.author-username {
  font-size: 12.5px;
  color: var(--text-3);
  margin-top: 2px;
}

.author-signature {
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.7;
  margin-bottom: 10px;
}

.view-profile {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 600;
  color: var(--brand);
}

.view-profile:hover {
  text-decoration: none;
  opacity: 0.85;
}

.info-card {
  padding: 20px;
}

.info-title {
  font-size: 14.5px;
  font-weight: 700;
  margin-bottom: 12px;
  letter-spacing: 0.5px;
}

.info-cover {
  width: 100%;
  max-height: 200px;
  object-fit: cover;
  border-radius: 10px;
  margin-bottom: 14px;
  cursor: zoom-in;
  border: 1px solid var(--border);
  transition: opacity 0.15s;
}

.info-cover:hover {
  opacity: 0.9;
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  font-size: 13px;
}

.info-label {
  color: var(--text-3);
  flex-shrink: 0;
}

.info-summary {
  color: var(--text-2);
  font-size: 13.5px;
  line-height: 1.8;
  border-left: 3px solid var(--brand);
  background: var(--bg-soft);
  padding: 10px 14px;
  border-radius: 0 8px 8px 0;
  margin: 12px 0;
}

.edit-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 4px;
}

/* ── 无标题操作/评论卡片 ── */
.side-card {
  padding: 18px 20px;
}

.article-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.action-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

/* 评论入口按钮 */
.comments-entry {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 10px 14px;
  border: 1px solid var(--border);
  background: var(--bg-soft);
  border-radius: 10px;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
  cursor: pointer;
  transition: all 0.15s;
}

.comments-entry:hover {
  border-color: var(--brand);
  background: var(--brand-light);
  color: var(--brand);
}

.comments-entry-icon {
  display: inline-flex;
  color: var(--brand);
}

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
  margin-left: auto;
}

/* ── 评论区弹窗 ── */
.cm-mask {
  position: fixed;
  inset: 0;
  background: rgba(10, 16, 30, 0.55);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 300;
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

.cm-submit-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
}

/* ── 弹窗过渡动画 ── */
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.22s ease;
}

.modal-enter-active .cm-modal,
.modal-leave-active .cm-modal,
.modal-enter-active .del-modal,
.modal-leave-active .del-modal,
.modal-enter-active .lb-img,
.modal-leave-active .lb-img {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .cm-modal,
.modal-enter-from .del-modal {
  transform: translateY(14px) scale(0.96);
  opacity: 0;
}

.modal-leave-to .cm-modal,
.modal-leave-to .del-modal {
  transform: translateY(8px) scale(0.97);
  opacity: 0;
}

.modal-enter-from .lb-img {
  transform: scale(0.92);
  opacity: 0;
}

.modal-leave-to .lb-img {
  transform: scale(0.95);
  opacity: 0;
}

/* ── 评论列表项动画 ── */
.comment-enter-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.comment-enter-from {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

.comment-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.comment-leave-to {
  opacity: 0;
  transform: translateX(8px);
}

.comment-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-bottom: 4px;
}

.comment-item {
  display: flex;
  gap: 10px;
}

.comment-avatar-link {
  flex-shrink: 0;
  line-height: 0;
}

.comment-avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--border);
}

.comment-avatar-fallback {
  background: var(--brand);
  color: var(--btn-text);
  font-weight: 700;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.comment-body {
  flex: 1;
  min-width: 0;
}

.comment-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.comment-nick {
  font-weight: 600;
  color: var(--text);
  font-size: 12.5px;
}

.comment-nick:hover {
  color: var(--brand);
  text-decoration: none;
}

.comment-del {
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

.comment-del:hover {
  background: var(--danger-bg);
  color: var(--danger);
}

.comment-content {
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--text);
  word-break: break-word;
  margin-top: 3px;
}

/* ── 回复功能（抖音式）── */
.comment-group {
  background: transparent;
}

/* 回复列表：整体缩进成一条"回复流" */
.reply-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 8px 0 2px 40px;
  padding: 8px 12px;
  background: var(--bg-soft);
  border-radius: 10px;
}

.comment-avatar-sm {
  width: 24px;
  height: 24px;
  font-size: 11px;
}

/* 每行下的回复入口 */
.reply-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 5px;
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

/* 回复内容中 @ 被回复者 */
.reply-at-link {
  color: var(--brand);
  font-weight: 600;
}

.reply-at-link:hover {
  text-decoration: underline;
}

/* 输入框上方的"正在回复"提示条 */
.reply-target {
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
  word-break: break-all;
}

.reply-cancel {
  margin-left: auto;
  flex-shrink: 0;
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

/* ── 删除确认大窗口 ── */
.del-mask {
  position: fixed;
  inset: 0;
  background: rgba(10, 16, 30, 0.6);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 300;
  padding: 20px;
}

.del-modal {
  width: 100%;
  max-width: 520px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 18px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.35);
  padding: 34px 36px;
  text-align: center;
}

.del-icon {
  width: 64px;
  height: 64px;
  margin: 0 auto 16px;
  border-radius: 50%;
  background: var(--danger-bg);
  color: var(--danger);
  display: flex;
  align-items: center;
  justify-content: center;
}

.del-title {
  font-size: 19px;
  font-weight: 800;
  margin-bottom: 8px;
}

.del-article {
  font-size: 14.5px;
  color: var(--text-2);
  margin-bottom: 16px;
  word-break: break-all;
}

.del-warn {
  font-size: 13.5px;
  color: var(--text-2);
  line-height: 1.8;
  background: var(--warning-bg);
  border-radius: 10px;
  padding: 12px 16px;
  margin-bottom: 20px;
}

.del-warn strong {
  color: var(--danger);
}

.del-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}

.del-actions .btn {
  min-width: 120px;
}

/* ── 长按删除按钮 ── */
.btn-hold {
  position: relative;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
}

.hold-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 0%;
  /* 红色进度条（略透明，保证按钮上的文字始终可读） */
  background: var(--danger);
  opacity: 0.5;
  pointer-events: none;
  /* 松手时：快速滑回起点 */
  transition: width 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}

/* 按住期间逐帧驱动进度，必须禁用过渡，保证曲线精确 */
.btn-hold.is-holding .hold-bar {
  transition: none;
}

.hold-label {
  position: relative;
  z-index: 1;
}

/* ── 右侧正文 ── */
.main {
  min-width: 0;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 34px 38px;
}

.title {
  font-size: 27px;
  font-weight: 800;
  letter-spacing: -0.3px;
  line-height: 1.4;
  margin-bottom: 18px;
}

.cover {
  width: 100%;
  max-height: 380px;
  object-fit: cover;
  border-radius: 10px;
  margin-bottom: 22px;
}

.content {
  font-size: 15.5px;
  line-height: 1.9;
}

/* 正文图片可点击（放大） */
.content :deep(img) {
  cursor: zoom-in;
}

/* 目录跳转时避开顶部导航栏 */
.content :deep(h1),
.content :deep(h2),
.content :deep(h3),
.content :deep(h4),
.content :deep(h5),
.content :deep(h6) {
  scroll-margin-top: 96px;
}

.foot {
  margin-top: 28px;
  padding-top: 16px;
}

/* ── 图片灯箱 ── */
.lb-mask {
  position: fixed;
  inset: 0;
  background: rgba(5, 10, 22, 0.78);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 300;
}

.lb-img {
  max-width: min(90vw, 1200px);
  max-height: 82vh;
  border-radius: 10px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5);
  object-fit: contain;
  transition: transform 0.15s ease;
  user-select: none;
  touch-action: none;
}

.lb-img.lb-dragging {
  transition: none;
}

.lb-btn {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(15, 25, 45, 0.75);
  color: #e6edfb;
  border-radius: 10px;
  cursor: pointer;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  transition: all 0.15s;
  z-index: 1;
}

.lb-btn:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}

.lb-close {
  top: 18px;
  right: 18px;
  width: 40px;
  height: 40px;
}

.lb-prev {
  left: 18px;
  top: 50%;
  transform: translateY(-50%);
  width: 46px;
  height: 46px;
}

.lb-next {
  right: 18px;
  top: 50%;
  transform: translateY(-50%);
  width: 46px;
  height: 46px;
}

.lb-download {
  padding: 8px 14px;
  text-decoration: none;
  /* 缩放条内为常规流元素，不绝对定位 */
  position: static;
}

.lb-download:hover {
  text-decoration: none;
}

/* 底部缩放条（毛玻璃） */
.lb-zoombar {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 14px;
  background: rgba(10, 18, 34, 0.5);
  backdrop-filter: blur(16px) saturate(1.6);
  -webkit-backdrop-filter: blur(16px) saturate(1.6);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 999px;
  padding: 7px 16px;
  z-index: 2;
  max-width: calc(100vw - 32px);
  box-shadow: 0 10px 36px rgba(0, 0, 0, 0.4);
}

.lb-counter {
  color: rgba(230, 237, 251, 0.85);
  font-size: 12.5px;
  letter-spacing: 1px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.lb-zoom-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.lb-zoom-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: #e6edfb;
  border-radius: 50%;
  cursor: pointer;
  transition: all 0.15s;
}

.lb-zoom-btn:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}

.lb-zoom-value {
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  min-width: 52px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

/* ── 首页风格统一覆盖 ── */
.wide {
  max-width: 1280px;
}

.article-layout {
  grid-template-columns: 190px minmax(0, 1fr) 150px;
  gap: 28px;
}

.layout-no-toc {
  grid-template-columns: 190px minmax(0, 1fr);
}

.side-left {
  gap: 32px;
}

/* 侧栏去卡片 */
.author-card,
.info-card,
.side-card {
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
  padding: 0;
}

.author-card,
.info-card,
.side-card {
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.author-avatar {
  width: 48px;
  height: 48px;
  border-radius: 0;
  border: none;
  box-shadow: none;
}

.author-avatar-fallback {
  background: var(--text);
  color: var(--bg);
  font-weight: 900;
  font-size: 16px;
}

.author-name {
  font-size: 15px;
  font-weight: 800;
}

.author-name .badge {
  background: none;
  padding: 0;
  border-radius: 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  color: var(--accent);
}

.author-name .badge::before {
  content: '[';
}

.author-name .badge::after {
  content: ']';
}

.author-username {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.04em;
}

.author-signature {
  font-size: 12.5px;
  color: var(--text-3);
}

.view-profile {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--accent);
}

.info-title {
  font-size: 16px;
  font-weight: 800;
}

.info-cover {
  border-radius: 10px;
  overflow: hidden;
}

.info-row {
  font-family: var(--font-mono);
  font-size: 11px;
}

.info-row .badge {
  background: none;
  padding: 0;
  border-radius: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--accent);
}

.info-row .badge::before {
  content: '[';
}

.info-row .badge::after {
  content: ']';
}

.info-summary {
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--text-2);
}

.comments-entry {
  background: none;
  border: none;
  padding: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--accent);
}

.comments-entry:hover {
  background: none;
  color: var(--accent);
  text-decoration: underline;
}

.comments-entry-icon {
  display: inline-flex;
}

.article-actions {
  display: flex;
  gap: 12px;
  margin-top: 18px;
}

.article-actions .btn {
  border-radius: 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.06em;
}

/* 正文 */
.title {
  font-size: clamp(2.25rem, 4vw, 2.75rem);
  font-weight: 900;
  line-height: 1.08;
  letter-spacing: -0.02em;
  color: var(--text);
  margin-bottom: 18px;
}

.content {
  max-width: none;
}

.foot {
  margin-top: 40px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  font-family: var(--font-mono);
  font-size: 11px;
}

/* 大纲 */
.toc-title {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
  margin: 0 0 12px;
}

.toc-nav {
  gap: 0;
}

.toc-item {
  font-family: var(--font-mono);
  font-size: 11.5px;
  padding: 4px 8px;
}

.toc-item:hover {
  background: transparent;
}

.toc-item.active {
  background: transparent;
  color: var(--accent);
  font-weight: 700;
  box-shadow: inset 2px 0 0 var(--accent);
}

/* 弹窗与评论 */
.cm-modal {
  border-radius: 0;
  border: 1px solid var(--border);
  box-shadow: none;
}

.cm-head {
  border-bottom: 1px solid var(--border);
}

.cm-close,
.lb-btn,
.lb-zoom-btn {
  border-radius: 0;
}

.comment-avatar,
.comment-avatar-sm {
  border-radius: 0;
}

.comment-avatar-fallback {
  background: var(--text);
  color: var(--bg);
}

.comment-item {
  border-radius: 0;
}


/* ── 首页风格补充：正文与按钮去卡片 ── */
.main {
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
  padding: 0;
}

.info-summary {
  background: transparent;
  border-left: 2px solid var(--accent);
  border-radius: 0;
  padding: 4px 0 4px 14px;
  margin: 14px 0;
}

.article-actions .btn-primary {
  background: transparent;
  border: 1px solid var(--accent);
  color: var(--accent);
}

.article-actions .btn-primary:hover {
  background: var(--accent);
  color: var(--btn-text);
}

.article-actions .btn-danger {
  background: transparent;
  border: 1px solid var(--danger);
  color: var(--danger);
}

.article-actions .btn-danger:hover {
  background: var(--danger);
  color: #fff;
}

</style>
