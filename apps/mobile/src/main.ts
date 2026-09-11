import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
// 函数式组件（Toast/Dialog/ActionSheet 等）的样式：模板组件由 unplugin 自动按需引入
import 'vant/es/toast/style'
import 'vant/es/dialog/style'
import 'vant/es/action-sheet/style'
import './style.css'



createApp(App).use(createPinia()).use(router).mount('#app')

