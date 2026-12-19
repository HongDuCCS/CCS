<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useArticleFeed } from '@/composables/useArticleFeed'
import { CATEGORY_LABELS } from '@/types'
import ArticleCard from '@/components/ArticleCard.vue'
import DocFeedList from '@/components/DocFeedList.vue'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const route = useRoute()
const router = useRouter()

// 文章分类 + 文档（文档作为分类页里的一个栏目）
const CATS = [
  ...Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label })),
  { key: 'docs', label: '文档' },
]
const DEFAULT_CAT = 'news'

/** 分类图标（顶部滑条展示） */
const CAT_ICONS: Record<string, string> = {
  news: 'news',
  project: 'rocket',
  knowledge: 'book',
  event: 'calendar',
  docs: 'fileText',
}

// ── 两种模式：栏目浏览（?c=news） / 检索结果（?q=文字） ──
const isSearch = computed(() => {
  const q = route.query.q
  return typeof q === 'string' && q.trim().length > 0
})
const keyword = ref('')
const activeKey = ref(
  !isSearch.value && CATS.some((c) => c.key === route.query.c)
    ? String(route.query.c)
    : DEFAULT_CAT,
)

watch(
  () => route.query,
  () => {
    if (isSearch.value) {
      keyword.value = String(route.query.q).trim()
    } else {
      keyword.value = ''
      const c = route.query.c
      if (typeof c === 'string' && CATS.some((x) => x.key === c)) activeKey.value = c
    }
  },
  { immediate: true },
)

// 检索词变化即触发 feed 重置（category 置空表示全栏目）
const searchMode = computed(() => keyword.value.length > 0)
const category = computed(() => (searchMode.value ? '' : activeKey.value))
/** 「文档」栏目：展示文档卡片流而不是文章列表 */
const docsMode = computed(() => !searchMode.value && activeKey.value === 'docs')

const { items, total, loading, finished, refreshing, error, loadError, loadMore, refresh } =
  useArticleFeed({ category, keyword })

const activeIndex = computed(() => CATS.findIndex((c) => c.key === activeKey.value))

function onTabChange(index: number) {
  const key = CATS[index].key
  activeKey.value = key
  router.replace({ query: { c: key } })
}

function clearSearch() {
  router.replace({ query: { c: activeKey.value } })
}
</script>

<template>
  <div class="page cat-page">
    <PageBar title="分类" show-search />

    <!-- 栏目切换（图标 + 文字，可横滑） -->
    <van-tabs
      v-if="!searchMode"
      :model-value="activeIndex"
      class="cat-tabs"
      line-width="22"
      line-height="2.5"
      @change="onTabChange"
    >
      <van-tab v-for="c in CATS" :key="c.key">
        <template #title>
          <span class="tab-item">
            <Icon :name="CAT_ICONS[c.key] ?? 'pin'" :size="18" class="tab-item-ic" />
            <span class="tab-item-label">{{ c.label }}</span>
          </span>
        </template>
      </van-tab>
    </van-tabs>

    <!-- 检索提示条 -->
    <div v-else class="search-bar-note">
      <span class="note-text muted">
        「{{ keyword }}」共 {{ total }} 篇
      </span>
      <button class="note-clear press" type="button" @click="clearSearch">
        <Icon name="x" :size="12" /> 返回栏目
      </button>
    </div>

    <!-- 文章列表 / 文档列表 -->
    <div class="dir-wrap">
      <!-- 「文档」栏目：文档卡片流 -->
      <DocFeedList
        v-if="docsMode"
        empty-text="还没有文档"
        empty-hint="在桌面网页版「文档中心」新建一篇试试"
      />

      <van-pull-refresh v-if="!docsMode" v-model="refreshing" @refresh="refresh">
        <div v-if="error" key="error">
          <p class="paper-note">{{ error }}</p>
        </div>

        <div v-if="!error && loading && !items.length" key="loading">
          <div v-for="i in 5" :key="i" class="skel-line">
            <div class="skeleton" style="height: 13px; width: 96%"></div>
            <div class="skeleton" style="height: 11px; width: 40%"></div>
          </div>
        </div>

        <div v-if="!error && (!loading || items.length)" key="list">
          <div class="feed-list">
            <ArticleCard v-for="a in items" :key="a.id" :article="a" />
          </div>
          <van-list
            v-model:loading="loading"
            v-model:error="loadError"
            :finished="finished"
            finished-text="— 没有更多了 —"
            error-text="加载失败，点击重试"
            @load="loadMore"
          />
          <div v-if="!items.length && !loading" class="empty-dir">
            <p class="state-title">{{ searchMode ? '没有检索到相关内容' : '该栏目暂无帖子' }}</p>
            <p class="muted">换个栏目或关键词看看吧</p>
          </div>
        </div>
      </van-pull-refresh>
    </div>
  </div>
</template>

<style scoped>
.cat-page {
  height: 100%;
  overflow: hidden;
  background: var(--bg);
  display: flex;
  flex-direction: column;
}

.cat-tabs {
  flex-shrink: 0;
  background: transparent;
  border-bottom: 1px solid var(--border);
}

.cat-tabs :deep(.van-tab) {
  padding: 0 2px;
  color: var(--text-2);
}

.cat-tabs :deep(.van-tab--active) {
  color: var(--text);
}

.cat-tabs :deep(.van-tabs__line) {
  background: var(--text);
  border-radius: 2px;
}

/* 图标 + 文字（竖排更像 App 分类导航） */
.tab-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 52px;
}

.tab-item-label {
  font-size: 11.5px;
  line-height: 1;
  letter-spacing: 0.06em;
}

.search-bar-note {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-shrink: 0;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border);
}

.note-text {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note-clear {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: 1px solid var(--border-strong);
  background: transparent;
  border-radius: 6px;
  color: var(--text-2);
  font-size: 11.5px;
  padding: 3px 9px;
  flex-shrink: 0;
}

.dir-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 10px 12px calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.feed-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skel-line {
  display: flex;
  flex-direction: column;
  gap: 9px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 15px 14px;
  margin-bottom: 10px;
}

.paper-note {
  text-align: center;
  color: var(--text-3);
  font-size: 13px;
  padding: 34px 0;
}

.empty-dir {
  text-align: center;
  padding: 54px 20px;
}

.state-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 6px;
}
</style>

<!-- 图标随激活态变色（穿透 vant 内部结构，故放非 scoped 块） -->
<style>
.cat-tabs .tab-item-ic {
  color: var(--text-3);
  transition: color 0.2s ease;
}

.cat-tabs .van-tab--active .tab-item-ic {
  color: var(--brand);
}
</style>
