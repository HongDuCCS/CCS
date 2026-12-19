import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { setUnauthorizedHandler } from './api'
import { useAuthStore } from './stores/auth'
// 函数式组件（Toast/Dialog/ActionSheet 等）的样式：模板组件由 unplugin 自动按需引入
import 'vant/es/toast/style'
import 'vant/es/dialog/style'
import 'vant/es/action-sheet/style'
import './style.css'

const pinia = createPinia()
const app = createApp(App)
app.use(pinia)

// 统一处理运行期 401：清空登录态并带 redirect 回登录页（排除登录/改密等接口）
const auth = useAuthStore(pinia)
setUnauthorizedHandler(() => {
  auth.clearSession()
  const current = router.currentRoute.value
  if (current.name === 'login') return
  const redirect = current.matched.length ? current.fullPath : '/'
  void router.replace({ name: 'login', query: { redirect } })
})

app.use(router).mount('#app')
