import { onMounted, ref, watch, type Ref } from 'vue'
import { api } from '@/api'
import type { ArticleListItem } from '@/types'

export interface ArticleFeedOptions {
  /** 分类 key（空串 = 全部）；传 ref 以便分类切换时自动重置 */
  category?: Ref<string>
  /** 搜索关键词；传 ref，变化即自动重新加载 */
  keyword?: Ref<string>
  pageSize?: number
}

/**
 * 移动端信息流核心逻辑：下拉刷新 + 触底加载更多。
 * 返回 van-pull-refresh / van-list 所需的全部状态与处理函数。
 */
export function useArticleFeed(options: ArticleFeedOptions = {}) {
  const pageSize = options.pageSize ?? 10

  const items = ref<ArticleListItem[]>([])
  const total = ref(0)
  const loading = ref(false) // 加载中（初次与触底共用）
  const refreshing = ref(false) // 下拉刷新中
  const finished = ref(false) // 没有更多了
  const error = ref('')
  const page = ref(1)

  let requestSeq = 0

  async function fetchPage(p: number, reset: boolean) {
    const seq = ++requestSeq
    const params = new URLSearchParams({ page: String(p), pageSize: String(pageSize) })
    const category = options.category?.value
    if (category) params.set('category', category)
    const keyword = options.keyword?.value
    if (keyword) params.set('q', keyword)

    const data = await api.get<{ items: ArticleListItem[]; pages: number; total?: number }>(
      `/api/articles?${params.toString()}`,
    )
    if (seq !== requestSeq) return // 请求已被更新的覆盖（避免竞态）
    if (reset) {
      items.value = []
      total.value = data.total ?? 0
    }
    items.value.push(...data.items)
    finished.value = p >= data.pages || data.items.length === 0
    page.value = p + 1
  }

  /** 初次加载 / 参数变化重置 */
  async function load() {
    if (loading.value) return
    loading.value = true
    error.value = ''
    try {
      await fetchPage(1, true)
    } catch (e) {
      error.value = (e as Error).message || '加载失败'
    } finally {
      loading.value = false
    }
  }

  /** 触底加载更多（van-list onLoad） */
  async function loadMore() {
    if (loading.value || finished.value) return
    loading.value = true
    try {
      await fetchPage(page.value, false)
    } catch {
      // 触底失败静默，下次滚动自动重试
    } finally {
      loading.value = false
    }
  }

  /** 下拉刷新（van-pull-refresh onRefresh） */
  async function refresh() {
    refreshing.value = true
    requestSeq++ // 丢弃在途请求
    try {
      await fetchPage(1, true)
    } catch (e) {
      error.value = (e as Error).message || '刷新失败'
    } finally {
      refreshing.value = false
    }
  }

  // 分类 / 关键词变化 → 自动重置并重新加载
  const watchers = [options.category, options.keyword].filter(
    (r): r is Ref<string> => !!r,
  )
  if (watchers.length) {
    watch(watchers, () => {
      requestSeq++
      loading.value = false
      finished.value = false
      items.value = []
      load()
    })
  }

  onMounted(load)

  return { items, total, loading, finished, refreshing, error, load, loadMore, refresh }
}
