// 滚动入场指令：元素进入视口时淡入上浮
// 用法：v-reveal 或 v-reveal="{ delay: 100 }"
export const vReveal = {
  mounted(el: HTMLElement, binding: { value?: { delay?: number } }) {
    el.classList.add('reveal-init')
    const delay = binding.value?.delay ?? 0
    if (delay) el.style.transitionDelay = `${delay}ms`

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            el.classList.add('reveal-in')
            io.unobserve(el)
          }
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    )
    io.observe(el)
  },
}
