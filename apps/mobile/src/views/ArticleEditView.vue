<script setup lang="ts">
// 写文章 / 编辑文章（移动端）
// - 管理员：保存即发布；普通成员：保存为投稿，等待管理员审核
// - 分类为「社区新闻」的文章仅管理员可发布
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import { useAuthStore } from '@/stores/auth'
import type { Article } from '@/types'
import { CATEGORY_LABELS } from '@/types'
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant'
import MarkdownEditor from '@/components/MarkdownEditor.vue'
import PageBar from '@/components/PageBar.vue'
import Icon from '@/components/Icon.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const editId = computed(() => {
  const id = route.params.id
  return id ? Number(id) : null
})
const isEdit = computed(() => editId.value != null)

const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const coverBusy = ref(false)
const coverInput = ref<HTMLInputElement | null>(null)

const title = ref('')
const summary = ref('')
const category = ref('project')
const cover = ref('')
const content = ref('')

// 基于「加载完成 / 保存成功」时的字段快照判断是否有未保存修改（含摘要、分类、封面）
function snapshot() {
  return JSON.stringify({
    title: title.value,
    summary: summary.value,
    category: category.value,
    cover: cover.value,
    content: content.value,
  })
}
const baseline = ref(snapshot())
function resetBaseline() {
  baseline.value = snapshot()
}

// 分类可选项：社区新闻仅管理员
const categories = computed(() =>
  Object.entries(CATEGORY_LABELS).filter(([key]) => key !== 'news' || auth.isAdmin),
)

async function loadArticle() {
  if (editId.value == null) return
  loading.value = true
  loadError.value = ''
  try {
    const data = await api.get<{ article: Article }>(`/api/articles/${editId.value}`)
    title.value = data.article.title
    summary.value = data.article.summary ?? ''
    category.value = data.article.category ?? 'project'
    cover.value = data.article.cover ?? ''
    content.value = data.article.content ?? ''
    resetBaseline()
  } catch (e) {
    const status = (e as { status?: number }).status ?? 0
    loadError.value = status === 404 ? '文章不存在或已被删除' : (e as Error).message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function onPickCover(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  coverBusy.value = true
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? '上传失败')
    cover.value = data.url
  } catch (err) {
    showFailToast((err as Error).message || '上传失败')
  } finally {
    coverBusy.value = false
  }
}

async function submit() {
  if (saving.value) return
  const t = title.value.trim()
  const c = content.value.trim()
  if (!t) {
    showFailToast('标题不能为空')
    return
  }
  if (!c) {
    showFailToast('正文不能为空')
    return
  }
  // 提交瞬间的表单快照；保存请求在途期间继续编辑的内容不应被标成已保存
  const submittedBaseline = snapshot()
  saving.value = true
  try {
    const body = {
      title: t,
      summary: summary.value.trim(),
      category: category.value,
      cover: cover.value.trim(),
      content: content.value,
    }
    if (isEdit.value) {
      await api.patch(`/api/articles/${editId.value}`, body)
      showSuccessToast('已保存')
      baseline.value = submittedBaseline
      if (auth.isAdmin) router.replace(`/article/${editId.value}`)
      else router.replace('/my-articles')
    } else {
      const res = await api.post<{ ok: boolean; id: number; message?: string }>('/api/articles', body)
      showSuccessToast(res.message || '已保存')
      baseline.value = submittedBaseline
      if (auth.isAdmin) router.replace(`/article/${res.id}`)
      else router.replace('/my-articles')
    }
  } catch (e) {
    showFailToast((e as Error).message || '保存失败')
  } finally {
    saving.value = false
  }
}

// ── 离开确认：写文章是底部导航的一个栏目，切走会丢内容 ──
const dirty = computed(() => snapshot() !== baseline.value)

onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  try {
    await showConfirmDialog({
      title: '离开写文章？',
      message: '当前内容还没有保存，离开后会丢失。',
      confirmButtonText: '离开',
      cancelButtonText: '继续写',
      confirmButtonColor: 'var(--danger)',
    })
    return true
  } catch {
    return false
  }
})

onMounted(loadArticle)
</script>

<template>
  <div class="page write-page">
    <PageBar :title="isEdit ? '编辑文章' : '写文章'">
      <template #right>
        <button class="bar-save press" type="button" :disabled="saving" @click="submit">
          {{ saving ? '保存中' : '保存' }}
        </button>
      </template>
    </PageBar>

    <div v-if="loading" key="loading" class="skel-wrap">
      <div class="skeleton" style="height: 44px; margin-bottom: 12px"></div>
      <div class="skeleton" style="height: 44px; margin-bottom: 12px"></div>
      <div class="skeleton" style="height: 320px"></div>
    </div>

    <div v-if="!loading && loadError" key="error" class="state-wrap">
      <p class="state-title">{{ loadError }}</p>
      <router-link to="/my-articles"><van-button size="small" plain class="state-btn">回我的文章</van-button></router-link>
    </div>

    <div v-if="!loading && !loadError" key="form" class="write-form">
      <!-- 分类 -->
      <div class="field">
        <label class="field-label">分类</label>
        <div class="chips">
          <button
            v-for="[key, label] in categories"
            :key="key"
            class="chip press"
            :class="{ active: category === key }"
            type="button"
            @click="category = key"
          >
            {{ label }}
          </button>
        </div>
        <p v-if="!auth.isAdmin" class="field-hint muted">社区新闻分类仅管理员可发布，投稿会先进入待审核</p>
      </div>

      <!-- 标题 -->
      <div class="field">
        <label class="field-label">标题</label>
        <input v-model="title" class="input" maxlength="120" placeholder="给它起个标题" />
      </div>

      <!-- 摘要 -->
      <div class="field">
        <label class="field-label">摘要<span class="muted">（选填，列表里展示）</span></label>
        <input v-model="summary" class="input" maxlength="300" placeholder="一句话概括这篇内容" />
      </div>

      <!-- 封面 -->
      <div class="field">
        <label class="field-label">封面<span class="muted">（选填）</span></label>
        <div class="cover-row">
          <input v-model="cover" class="input" placeholder="图片 URL，或点右侧上传" />
          <button class="btn-upload press" type="button" :disabled="coverBusy" @click="coverInput?.click()">
            <Icon name="image" :size="15" />
          </button>
          <input ref="coverInput" type="file" accept="image/*" hidden @change="onPickCover" />
        </div>
        <img v-if="cover" :src="cover" class="cover-preview" alt="" />
      </div>

      <!-- 正文 -->
      <div class="field">
        <label class="field-label">正文</label>
        <MarkdownEditor v-model="content" />
      </div>

      <!-- 保存 -->
      <div class="submit-bar">
        <button class="btn-submit press" type="button" :disabled="saving" @click="submit">
          {{ saving ? '保存中…' : isEdit ? '保存修改' : auth.isAdmin ? '发布文章' : '提交投稿' }}
        </button>
        <p v-if="!auth.isAdmin" class="muted submit-hint">投稿后需管理员审核，通过后会在「我的文章」中显示为已发布</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.write-page {
  background: var(--bg);
  padding-bottom: calc(var(--tabbar-space) + env(safe-area-inset-bottom));
}

.bar-save {
  border: none;
  background: transparent;
  color: var(--brand);
  font-size: 14px;
  font-weight: 700;
  padding: 8px 10px;
}

.bar-save:disabled {
  opacity: 0.5;
}

.skel-wrap {
  padding: 16px;
}

.write-form {
  padding: 14px 16px 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field-label {
  display: block;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
  margin-bottom: 7px;
}

.field-hint {
  font-size: 11.5px;
  margin-top: 7px;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
  padding: 7px 14px;
  border-radius: 999px;
}

.chip.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-brand);
}

.input {
  width: 100%;
  height: 42px;
  padding: 0 13px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  color: var(--text);
  font-size: 14.5px;
  font-family: inherit;
  outline: none;
}

.input::placeholder {
  color: var(--text-3);
}

.input:focus {
  border-color: var(--border-strong);
}

.cover-row {
  display: flex;
  gap: 8px;
}

.btn-upload {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  color: var(--text-2);
}

.cover-preview {
  margin-top: 10px;
  width: 100%;
  max-height: 200px;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid var(--border);
}

.submit-bar {
  margin-top: 6px;
}

.btn-submit {
  width: 100%;
  height: 46px;
  border: none;
  border-radius: 12px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 15px;
  font-weight: 700;
}

.btn-submit:disabled {
  opacity: 0.55;
}

.submit-hint {
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.7;
  text-align: center;
}

.state-wrap {
  text-align: center;
  padding: 70px 20px;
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
