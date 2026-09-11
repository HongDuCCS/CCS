<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/api'
import type { Article, Comment } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { fmtDateTime, avatarSrc } from '@/utils/format'
import MarkdownViewer from '@/components/MarkdownViewer.vue'
import PageBar from '@/components/PageBar.vue'
import CommentSection from '@/components/CommentSection.vue'

const route = useRoute()
const articleId = Number(route.params.id)

const article = ref<Article | null>(null)
const comments = ref<Comment[]>([])
const loading = ref(true)
const commentsLoading = ref(true)
const notFound = ref(false)
const netError = ref('')

const categoryLabel = computed(() =>
  article.value ? (CATEGORY_LABELS[article.value.category] ?? article.value.category) : '帖子',
)
const authorName = computed(() => article.value?.author_name ?? '')

async function loadArticle() {
  loading.value = true
  notFound.value = false
  netError.value = ''
  try {
    const data = await api.get<{ article: Article }>(`/api/articles/${articleId}`)
    article.value = data.article
  } catch (e) {
    // 404 = 帖子不存在；其他（网络）错误提示可重试
    const status = (e as { status?: number }).status ?? 0
    if (status === 404) notFound.value = true
    else netError.value = (e as Error).message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function loadComments() {
  commentsLoading.value = true
  try {
    const data = await api.get<{ items: Comment[] }>(`/api/articles/${articleId}/comments`)
    comments.value = data.items
  } catch {
    /* 评论加载失败不阻断阅读 */
  } finally {
    commentsLoading.value = false
  }
}

onMounted(() => {
  loadArticle()
  loadComments()
})
</script>

<template>
  <div class="page article-page">
    <!-- 顶栏显示当前文章标题（加载后填充） -->
    <PageBar :title="article?.title ?? ''" />

    <!-- 骨架 -->
    <div v-if="loading" key="loading" class="skel-wrap">
      <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 16px">
        <div class="skeleton" style="width: 42px; height: 42px; border-radius: 50%"></div>
        <div style="flex: 1">
          <div class="skeleton" style="height: 13px; width: 40%; margin-bottom: 7px"></div>
          <div class="skeleton" style="height: 11px; width: 26%"></div>
        </div>
      </div>
      <div class="skeleton" style="height: 24px; width: 90%; margin-bottom: 14px"></div>
      <div v-for="i in 7" :key="i" class="skeleton" style="height: 14px; margin-bottom: 12px"></div>
    </div>

    <!-- 加载失败（非 404） -->
    <div v-if="!loading && netError" key="net-error" class="state-wrap">
      <p class="state-title">{{ netError }}</p>
      <p class="state-text muted">网络不通畅，稍后再试</p>
      <button class="state-btn press" type="button" @click="loadArticle">重新加载</button>
    </div>

    <!-- 帖子不存在 -->
    <div v-if="!loading && !netError && notFound" key="not-found" class="state-wrap">
      <p class="state-title">帖子不存在或已删除</p>
      <p class="state-text muted">可能已被作者撤下</p>
      <router-link to="/"><van-button size="small" plain class="state-btn">回首页</van-button></router-link>
    </div>

    <article v-if="!loading && !netError && !notFound && article" key="article" class="art-body">
        <!-- 作者行（点击进入个人主页） -->
        <router-link :to="`/user/${article.author_username}`" class="author-row">
          <img
            v-if="avatarSrc(article.author_avatar)"
            :src="article.author_avatar"
            class="au-avatar"
            alt=""
            loading="lazy"
          />
          <span v-else class="au-avatar au-fallback">{{ authorName.slice(0, 1) }}</span>
          <div class="au-info">
            <div class="au-line">
              <span class="au-name">{{ authorName }}</span>
              <span v-if="article.author_role === 'admin'" class="role-admin">管理员</span>
            </div>
            <span class="au-sub muted num">
              {{ fmtDateTime(article.published_at ?? article.created_at) }} 发布
            </span>
          </div>
          <span class="cat-tag au-tag">{{ categoryLabel }}</span>
        </router-link>

        <!-- 标题与摘要 -->
        <header class="art-head">
          <h1 class="art-title">{{ article.title }}</h1>
          <p v-if="article.summary" class="art-summary">{{ article.summary }}</p>
        </header>

        <!-- 题图 -->
        <figure v-if="article.cover" class="art-fig">
          <img :src="article.cover" class="art-cover" alt="" />
        </figure>

        <!-- 正文 -->
        <MarkdownViewer :content="article.content" />

        <!-- 评论区（组件内含底部输入条） -->
        <CommentSection
          :items="comments"
          :loading="commentsLoading"
          :post-url="`/api/articles/${articleId}/comments`"
          delete-base="/api/comments"
          :author-username="article.author_username"
          placeholder="友善评论，理性发言…"
          @refresh="loadComments"
        />
    </article>
  </div>
</template>

<style scoped>
.article-page {
  padding-bottom: calc(66px + env(safe-area-inset-bottom));
}

/* 骨架 */
.skel-wrap {
  padding: 16px 18px 30px;
}

/* 正文容器 */
.art-body {
  padding: 0 18px 16px;
}

/* 作者行 */
.author-row {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 14px 0 12px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 18px;
  color: var(--text);
}

.author-row:hover {
  text-decoration: none;
}

.au-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.au-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 700;
  font-size: 17px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.au-info {
  flex: 1;
  min-width: 0;
}

.au-line {
  display: flex;
  align-items: center;
  gap: 7px;
}

.au-name {
  font-size: 15px;
  font-weight: 700;
}

.au-sub {
  display: block;
  margin-top: 1px;
  font-size: 12px;
}

.au-tag {
  flex-shrink: 0;
}

/* 标题区 */
.art-head {
  margin-bottom: 4px;
}

.art-title {
  font-size: 21px;
  font-weight: 800;
  line-height: 1.45;
  letter-spacing: 0.01em;
  color: var(--text);
}

.art-summary {
  margin-top: 9px;
  font-size: 14px;
  line-height: 1.75;
  color: var(--text-2);
  padding: 9px 12px;
  background: var(--bg-soft);
  border-radius: 8px;
  border-left: 3px solid var(--border-strong);
}

/* 题图 */
.art-fig {
  margin: 14px 0 6px;
}

.art-cover {
  width: 100%;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

/* 空态 / 错误态 */
.state-wrap {
  text-align: center;
  padding: 80px 20px;
}

.state-title {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 6px;
}

.state-text {
  font-size: 13px;
}

.state-btn {
  margin-top: 20px;
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--text);
  font-size: 13px;
  padding: 8px 24px;
  border-radius: 8px;
}
</style>
