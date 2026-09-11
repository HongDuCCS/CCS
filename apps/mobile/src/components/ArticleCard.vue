<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { ArticleListItem } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { fmtDate, avatarSrc } from '@/utils/format'

const props = defineProps<{ article: ArticleListItem }>()
const router = useRouter()

const categoryLabel = computed(
  () => CATEGORY_LABELS[props.article.category] ?? props.article.category ?? '其他',
)
const authorName = computed(() => props.article.author_name || '匿名')
const authorInitial = computed(() => authorName.value.slice(0, 1))

function go() {
  router.push(`/article/${props.article.id}`)
}
</script>

<template>
  <div class="post-card press" role="button" tabindex="0" @click="go" @keydown.enter="go">
    <div class="pc-main">
      <div class="pc-head">
        <span class="cat-tag">{{ categoryLabel }}</span>
        <time class="pc-date num">{{ fmtDate(article.published_at ?? article.created_at) }}</time>
      </div>
      <h3 class="pc-title ellipsis-2">{{ article.title }}</h3>
      <p v-if="article.summary" class="pc-summary ellipsis-2">{{ article.summary }}</p>
      <div class="pc-foot">
        <span class="avatar-wrap">
          <img
            v-if="avatarSrc(article.author_avatar)"
            :src="article.author_avatar"
            class="pc-avatar"
            alt=""
            loading="lazy"
            decoding="async"
          />
          <span v-else class="pc-avatar pc-avatar-fallback">{{ authorInitial }}</span>
        </span>
        <span class="pc-author">{{ authorName }}</span>
      </div>
    </div>
    <div v-if="article.cover" class="pc-cover">
      <img :src="article.cover" alt="" loading="lazy" decoding="async" />
    </div>
  </div>
</template>

<style scoped>
.post-card {
  display: flex;
  gap: 12px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 13px 14px;
  box-shadow: var(--shadow);
  cursor: pointer;
}

.pc-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.pc-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.pc-date {
  font-size: 11.5px;
  color: var(--text-3);
  margin-left: auto;
  flex-shrink: 0;
}

.pc-title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--text);
}

.pc-summary {
  margin-top: 5px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-2);
  flex: 1;
}

.pc-foot {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
}

.avatar-wrap {
  display: inline-flex;
  flex-shrink: 0;
}

.pc-avatar {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  object-fit: cover;
}

.pc-avatar-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 600;
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pc-author {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pc-cover {
  width: 96px;
  height: 96px;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  align-self: center;
  background: var(--bg-soft);
}

.pc-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
