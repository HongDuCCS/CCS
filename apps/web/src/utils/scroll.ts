import type Lenis from 'lenis'

let lenis: Lenis | null = null

/** 由 App.vue 在全局 Lenis 实例创建 / 销毁时注册 */
export function registerLenis(instance: Lenis | null) {
  lenis = instance
}

export function scrollToTop() {
  if (lenis) {
    lenis.scrollTo(0)
    return
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

export function scrollToElement(el: HTMLElement) {
  if (lenis) {
    lenis.scrollTo(el)
    return
  }
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
