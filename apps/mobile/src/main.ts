import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
// 函数式组件（Toast/Dialog/ActionSheet 等）的样式：模板组件由 unplugin 自动按需引入
import 'vant/es/toast/style'
import 'vant/es/dialog/style'
import 'vant/es/action-sheet/style'
import './style.css'

export function isPhone(): boolean {
    if (typeof navigator === 'undefined') return false;

    const ua = navigator.userAgent;
    const maxTouchPoints = navigator.maxTouchPoints || 0;
    const isIPad = /Macintosh/i.test(ua) && maxTouchPoints > 1;

    const isTablet =
        isIPad ||
        /iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua);

    if (isTablet) return false;

    return /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
}

if (isPhone()) {
    window.location.assign('https://co-create-m.pages.dev');
} else {
    window.location.assign('https://co-create.pages.dev');
}

createApp(App).use(createPinia()).use(router).mount('#app')

