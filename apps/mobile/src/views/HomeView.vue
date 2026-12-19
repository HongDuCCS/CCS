<script setup lang="ts">
import { computed } from 'vue'
import { useArticleFeed } from '@/composables/useArticleFeed'
import ArticleCard from '@/components/ArticleCard.vue'
import PageBar from '@/components/PageBar.vue'

const { items, loading, finished, refreshing, error, loadError, loadMore, refresh } = useArticleFeed()

const firstLoading = computed(() => loading.value && items.value.length === 0)
</script>

<template>
  <div class="page home">
    <PageBar :back="false" brand show-search show-theme />

    <!-- 帖子信息流 -->
    <div class="feed">
      <van-pull-refresh v-model="refreshing" @refresh="refresh">
        <template v-if="error">
          <div class="feed-state">
            <p class="state-text muted">{{ error }}</p>
            <button class="state-btn press" type="button" @click="refresh">重新加载</button>
          </div>
        </template>

        <!-- 骨架 -->
        <template v-else-if="firstLoading">
          <div v-for="i in 4" :key="i" class="skel-card">
            <div style="display: flex; gap: 12px">
              <div style="flex: 1; display: flex; flex-direction: column; gap: 9px; padding: 2px 0">
                <div class="skeleton" style="height: 12px; width: 36%"></div>
                <div class="skeleton" style="height: 16px; width: 92%"></div>
                <div class="skeleton" style="height: 13px; width: 70%"></div>
              </div>
              <div class="skeleton" style="width: 84px; height: 84px; flex-shrink: 0"></div>
            </div>
          </div>
        </template>

        <template v-else>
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
          <div v-if="!items.length && !loading" class="feed-state">
            <p class="state-title">还没有帖子</p>
            <p class="state-text muted">第一篇内容正在路上，敬请期待</p>
          </div>
        </template>
      </van-pull-refresh>
    </div>
  </div>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg);
}

/* ══ 信息流 ══ */
.feed {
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

.skel-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px;
  margin-bottom: 10px;
}

.feed-state {
  text-align: center;
  padding: 54px 20px;
}

.state-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 6px;
}

.state-text {
  font-size: 13px;
}

.state-btn {
  margin-top: 18px;
  border: 1px solid var(--border-strong);
  background: var(--card);
  color: var(--text);
  font-size: 13px;
  padding: 8px 24px;
  border-radius: 8px;
}
</style>
