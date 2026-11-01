<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/Icon.vue'
import ArticlesTable from '@/components/ArticlesTable.vue'
import { CATEGORY_LABELS } from '@/types'

const auth = useAuthStore()

// ── 筛选器 ──
// 与 CATEGORY_LABELS 对应，决定分类 chip 的顺序
const CATEGORY_KEYS = ['news', 'project', 'knowledge', 'event'] as const

const filterOpen = ref(false)

// 多选集合：初始 = 全部选中
const selCats = ref<string[]>([...CATEGORY_KEYS])
const selSts = ref<string[]>(['published', 'draft'])

// 「全部」激活态：分类与状态都全选时高亮
const allActive = computed(
  () => selCats.value.length === CATEGORY_KEYS.length && selSts.value.length === 2,
)

// 有筛选项被取消时，漏斗按钮上显示小红点
const hasActiveFilters = computed(
  () => selCats.value.length !== CATEGORY_KEYS.length || selSts.value.length !== 2,
)

// 多选核心：已选则移除，未选则加入（纯函数，返回新数组）
function toggleIn(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

// 注意：模板里 ref 会被自动解包，不能把 ref 本身当参数传进函数，
// 所以用两个 handler 在函数体内访问 .value
function toggleCat(key: string) {
  selCats.value = toggleIn(selCats.value, key)
}

function toggleStatus(key: string) {
  const next = toggleIn(selSts.value, key)
  // 已上架/未上架至少保留一个，不允许全部取消
  if (next.length === 0) return
  selSts.value = next
}

// 「全部」= 重置筛选器 = 全选（分类 + 状态）
function selectAll() {
  selCats.value = [...CATEGORY_KEYS]
  selSts.value = ['published', 'draft']
}

function resetFilters() {
  selectAll()
}
</script>

<template>
  <div class="container tool-page">
    <div class="page-head">
      <!-- 漏斗紧挨标题，筛选条在漏斗右侧向右展开 -->
      <div class="head-left">
        <h1 class="page-title">文章管理</h1>

        <!-- 漏斗 + 悬浮筛选面板：向右展开，不挤占布局、不挤压右侧按钮 -->
        <div class="filter-anchor">
          <button
            type="button"
            class="funnel-btn"
            :class="{ open: filterOpen, 'has-filter': hasActiveFilters }"
            :aria-expanded="filterOpen"
            aria-label="筛选文章"
            @click="filterOpen = !filterOpen"
          >
            <Icon name="funnel" :size="16" />
          </button>

          <div class="filter-bar" :class="{ open: filterOpen }">
            <div class="fb-inner">
              <button
                type="button"
                class="chip chip-all"
                :class="{ active: allActive }"
                @click="selectAll"
              >
                全部
              </button>

            <button
              v-for="key in CATEGORY_KEYS"
              :key="key"
              type="button"
              class="chip"
              :class="{ active: selCats.includes(key) }"
              @click="toggleCat(key)"
            >
              {{ CATEGORY_LABELS[key] }}
            </button>

            <button
              type="button"
              class="chip"
              :class="{ active: selSts.includes('published') }"
              @click="toggleStatus('published')"
            >
              已上架
            </button>
            <button
              type="button"
              class="chip"
              :class="{ active: selSts.includes('draft') }"
              @click="toggleStatus('draft')"
            >
              未上架
            </button>

            <button type="button" class="btn btn-sm fb-reset" @click="resetFilters">
              重置筛选器
            </button>
          </div>
        </div>
        </div>
      </div>

      <div class="head-actions">
        <router-link :to="`/user/${auth.user?.username}`" class="back-link">返回我的资料</router-link>
        <router-link to="/articles/new" class="btn btn-primary write-btn">
          <Icon name="pen" :size="15" />
          写新文章
        </router-link>
      </div>
    </div>

    <p v-if="!auth.isAdmin" class="muted" style="margin-bottom: 12px">
      这里显示你的投稿。成员投稿默认为草稿，经管理员审核发布后才会在首页展示。
    </p>

    <ArticlesTable :categories="selCats" :statuses="selSts" />
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}

/* 标题 + 漏斗 + 筛选条（漏斗紧挨标题，筛选条向右展开） */
.head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}

.head-left .page-title {
  margin-bottom: 0;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.back-link {
  font-size: 13.5px;
  color: var(--text-2);
}

.back-link:hover {
  color: var(--brand);
}

.write-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* ── 漏斗按钮 ── */
.funnel-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-2);
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease, transform 0.15s ease;
}

.funnel-btn:hover {
  color: var(--brand);
  border-color: var(--brand);
}

.funnel-btn:active {
  transform: scale(0.92);
}

.funnel-btn.open {
  color: var(--brand);
  border-color: var(--brand);
  background: var(--brand-light);
}

/* 有筛选生效时的小红点 */
.funnel-btn.has-filter::after {
  content: '';
  position: absolute;
  top: 5px;
  right: 5px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--danger);
  border: 2px solid var(--card);
}

/* ── 悬浮筛选面板：向右平滑展开，不挤占布局 ── */
.filter-anchor {
  position: relative;
  display: inline-flex;
}

.filter-bar {
  position: absolute;
  /* 与漏斗按钮同一行，从漏斗右侧向右展开 */
  top: 50%;
  left: calc(100% + 8px);
  transform: translateY(-50%);
  z-index: 60;
  max-width: 0;
  opacity: 0;
  overflow: hidden;
  background: var(--card);
  border: 1px solid transparent;
  border-radius: 12px;
  /* 与项目缓动曲线一致 */
  transition:
    max-width 0.38s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.3s ease,
    border-color 0.2s ease,
    box-shadow 0.25s ease;
}

.filter-bar.open {
  max-width: min(720px, calc(100vw - 190px));
  opacity: 1;
  border-color: var(--border);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.16);
}

.fb-inner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  /* 窄屏时条内横向滚动，保持单行、高度恒定 */
  overflow-x: auto;
  /* 隐藏滚动条：避免展开动画中途内容临时溢出时闪出滚动条 */
  scrollbar-width: none; /* Firefox */
}

.fb-inner::-webkit-scrollbar {
  display: none; /* Chrome / Safari / Edge */
}

/* ── 多选 chip ── */
.chip {
  flex: none;
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}

.chip:hover {
  color: var(--brand);
  border-color: var(--brand);
}

.chip.active {
  background: var(--brand-light);
  border-color: var(--brand);
  color: var(--brand);
}

/* 「全部」激活时用实心主题色，和其他 chip 区分开 */
.chip-all.active {
  background: var(--brand);
  color: #fff;
}

/* 「重置筛选器」与前面的 chip 之间多留一点空间，视觉上分组 */
.fb-reset {
  flex: none;
  margin-left: 4px;
}
</style>
