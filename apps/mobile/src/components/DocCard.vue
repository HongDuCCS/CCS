<script setup lang="ts">
// 文档卡片（文档中心 / 个人主页共用）
import { useRouter } from 'vue-router'
import type { DocListItem } from '@/types'
import { timeAgo, avatarSrc } from '@/utils/format'
import Icon from '@/components/Icon.vue'

const props = withDefaults(
  defineProps<{
    doc: DocListItem
    /** 个人主页内可隐藏作者行（作者即页面主人） */
    showAuthor?: boolean
  }>(),
  { showAuthor: true },
)

const router = useRouter()

function go() {
  router.push(`/docs/${props.doc.id}`)
}
</script>

<template>
  <div class="doc-card press" role="button" tabindex="0" @click="go" @keydown.enter="go">
    <div class="dc-main">
      <h3 class="dc-title ellipsis-2">{{ doc.title }}</h3>
      <p v-if="doc.summary" class="dc-summary ellipsis-2">{{ doc.summary }}</p>
      <div class="dc-foot">
        <template v-if="showAuthor">
          <span class="avatar-wrap">
            <img
              v-if="avatarSrc(doc.author_avatar)"
              :src="avatarSrc(doc.author_avatar)"
              class="dc-avatar"
              alt=""
              loading="lazy"
              decoding="async"
            />
            <span v-else class="dc-avatar dc-avatar-fallback">{{ (doc.author_name || '?').slice(0, 1) }}</span>
          </span>
          <span class="dc-author">{{ doc.author_name || '匿名' }}</span>
        </template>
        <span class="dc-time num">{{ timeAgo(doc.updated_at) }}更新</span>
      </div>
    </div>
    <div v-if="doc.cover" class="dc-cover">
      <img :src="doc.cover" alt="" loading="lazy" decoding="async" />
    </div>
    <div v-else class="dc-cover dc-cover-plain">
      <Icon name="fileText" :size="22" />
    </div>
  </div>
</template>

<style scoped>
.doc-card {
  display: flex;
  gap: 12px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 13px 14px;
  box-shadow: var(--shadow);
  cursor: pointer;
}

.dc-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.dc-title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--text);
}

.dc-summary {
  margin-top: 5px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-2);
  flex: 1;
}

.dc-foot {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
}

.avatar-wrap {
  display: inline-flex;
  flex-shrink: 0;
}

.dc-avatar {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  object-fit: cover;
}

.dc-avatar-fallback {
  background: var(--bg-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-weight: 600;
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dc-author {
  font-size: 12.5px;
  color: var(--text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dc-time {
  font-size: 11.5px;
  color: var(--text-3);
  margin-left: auto;
  flex-shrink: 0;
}

.dc-cover {
  width: 84px;
  height: 84px;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  align-self: center;
  background: var(--bg-soft);
}

.dc-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.dc-cover-plain {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  border: 1px solid var(--border);
}
</style>
