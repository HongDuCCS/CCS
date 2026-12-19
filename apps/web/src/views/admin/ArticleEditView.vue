<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import { CATEGORY_LABELS } from '@/types'
import { useAuthStore } from '@/stores/auth'
import MarkdownEditor from '@/components/MarkdownEditor.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const isEdit = ref(false)
const id = ref(0)
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const notice = ref('')
const coverInput = ref<HTMLInputElement | null>(null)
const coverUploading = ref(false)
const showCancel = ref(false)

const form = ref({
  title: '',
  summary: '',
  category: 'news',
  cover: '',
  content: '',
})

// 已加载/已保存内容的快照；与当前表单不一致即为有未保存修改
const snapshot = ref('')
let bypassLeaveGuard = false
const dirty = computed(
  () => !loading.value && JSON.stringify(form.value) !== snapshot.value,
)

const categories = Object.entries(CATEGORY_LABELS)

async function onPickCover(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  coverUploading.value = true
  try {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? '上传失败')
    form.value.cover = data.url
  } catch (err) {
    error.value = (err as Error).message
  } finally {
    coverUploading.value = false
  }
}

onMounted(async () => {
  // 从分类页跳转写文章时，预选该分类（新闻分类仅管理员可见入口，这里再兜底校验）
  const preset = String(route.query.category ?? '')
  if (!route.params.id && CATEGORY_LABELS[preset]) {
    form.value.category = preset
  }

  if (route.params.id) {
    isEdit.value = true
    id.value = Number(route.params.id)
    try {
      // 用公开接口拿详情（仅已发布文章可读）；
      // 草稿一律通过编辑接口全量提交，避免泄露
      const data = await api.get<{ article: any }>(`/api/articles/${id.value}`)
      form.value = {
        title: data.article.title,
        summary: data.article.summary,
        category: data.article.category,
        cover: data.article.cover,
        content: data.article.content,
      }
    } catch (e) {
      error.value = (e as Error).message
    }
  }
  snapshot.value = JSON.stringify(form.value)
  loading.value = false
})

async function save(publish: boolean) {
  error.value = ''
  notice.value = ''
  if (!form.value.title.trim()) {
    error.value = '请填写标题'
    return
  }
  if (!form.value.content.trim()) {
    error.value = '请填写正文'
    return
  }
  // 以提交瞬间的内容为基线：保存请求在途期间用户继续编辑的内容不能被误判为已保存
  const submittedSnapshot = JSON.stringify(form.value)
  saving.value = true
  try {
    if (isEdit.value) {
      await api.patch(`/api/articles/${id.value}`, { ...form.value })
      snapshot.value = submittedSnapshot
      notice.value = '保存成功'
      router.push('/articles')
    } else {
      const res = await api.post<{ message: string }>('/api/articles', { ...form.value })
      snapshot.value = submittedSnapshot
      notice.value = res.message
      router.push('/articles')
    }
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

function confirmLeave(): void {
  showCancel.value = false
  bypassLeaveGuard = true
  void router.push('/articles').finally(() => {
    bypassLeaveGuard = false
  })
}

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (!dirty.value || bypassLeaveGuard) return
  e.preventDefault()
  e.returnValue = ''
}

onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

onBeforeRouteLeave(() => {
  if (bypassLeaveGuard || !dirty.value) return true
  return window.confirm('有未保存的修改，确定要离开吗？')
})
</script>

<template>
  <div class="container narrow tool-page">
    <div class="page-head">
      <h1 class="page-title">{{ isEdit ? '编辑文章' : '写文章' }}</h1>
      <router-link to="/articles" class="back-link">← 返回文章管理</router-link>
    </div>

    <div class="card" style="padding: 26px 28px">
      <div v-if="error" class="alert alert-error">{{ error }}</div>
      <div v-if="notice" class="alert alert-success">{{ notice }}</div>
      <div v-if="loading" class="loading"><span class="spinner"></span></div>

    <template v-else>
      <form @submit.prevent="save(false)">
        <div class="form-item">
          <label>标题 <span class="required-star-red">*</span></label>
          <input v-model="form.title" class="input" placeholder="文章标题" maxlength="120" />
        </div>

        <div class="row">
          <div class="form-item" style="flex: 1">
            <label>分类{{ auth.isAdmin ? '' : '（新闻仅管理员可发布）' }}</label>
            <select v-model="form.category" class="select">
              <option
                v-for="[key, label] in categories"
                :key="key"
                :value="key"
                :disabled="!auth.isAdmin && key === 'news'"
              >
                {{ label }}{{ !auth.isAdmin && key === 'news' ? '（仅管理员）' : '' }}
              </option>
            </select>
          </div>
          <div class="form-item" style="flex: 2.2">
            <label>封面图（可选，支持本地上传）</label>
            <div class="cover-row">
              <input v-model="form.cover" class="input" placeholder="图片 URL，或点击右侧上传" />
              <button class="btn" type="button" :disabled="coverUploading" @click="coverInput?.click()">
                {{ coverUploading ? '上传中…' : '上传图片' }}
              </button>
              <input
                ref="coverInput"
                type="file"
                accept="image/*"
                hidden
                @change="onPickCover"
              />
            </div>
            <img v-if="form.cover" :src="form.cover" class="cover-preview" alt="封面预览" loading="lazy" decoding="async" />
          </div>
        </div>

        <div class="form-item">
          <label>摘要（可选，首页展示）</label>
          <input v-model="form.summary" class="input" placeholder="一句话概括这篇文章" maxlength="300" />
        </div>

        <div class="form-item">
          <label>正文 <span class="required-star-red">*</span> （格式，支持图片本地上传）</label>
          <MarkdownEditor v-model="form.content" />
        </div>

        <div class="actions">
          <button class="btn btn-primary" :disabled="saving" type="submit">
            {{ saving ? '保存中…' : isEdit ? '保存修改' : '提交' }}
          </button>
          <button class="btn" type="button" :disabled="saving" @click="showCancel = true">
            取消
          </button>
          <span v-if="!auth.isAdmin && !isEdit" class="muted" style="margin-left: auto">
            提交后为草稿，等待管理员审核发布
          </span>
        </div>
      </form>
    </template>
  </div>
    <!-- 取消确认弹窗 -->
    <teleport to="body">
      <transition name="modal">
        <div v-if="showCancel" class="del-mask" @click.self="showCancel = false">
          <div class="del-modal">
            <h3 class="del-title">确定要取消编辑吗？</h3>
            <p class="del-warn">未保存的内容将会丢失，确定要离开吗？</p>
            <div class="del-actions">
              <button class="btn btn-danger" @click="confirmLeave">确定离开</button>
              <button class="btn" @click="showCancel = false">继续编辑</button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>
  </div>


</template>

<style scoped>
.narrow {
  max-width: 860px;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.back-link {
  font-size: 13.5px;
  color: var(--text-2);
}

.back-link:hover {
  color: var(--brand);
}

.row {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}

.cover-row {
  display: flex;
  gap: 10px;
}

.cover-row .input {
  flex: 1;
}

.cover-preview {
  max-width: 260px;
  max-height: 140px;
  object-fit: cover;
  border-radius: 10px;
  margin-top: 10px;
  border: 1px solid var(--border);
}

.actions {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 18px;
}

/* ── 取消确认弹窗 ── */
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
  max-width: 420px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 18px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.35);
  padding: 30px 32px;
  text-align: center;
}

.del-title {
  font-size: 18px;
  font-weight: 800;
  margin-bottom: 10px;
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

.del-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.22s ease;
}

.modal-enter-active .del-modal,
.modal-leave-active .del-modal {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .del-modal {
  transform: translateY(14px) scale(0.96);
  opacity: 0;
}

.modal-leave-to .del-modal {
  transform: translateY(8px) scale(0.97);
  opacity: 0;
}

.required-star-red {
  color: red;
}
</style>
