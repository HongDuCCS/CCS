export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

export function scrollToElement(el: HTMLElement) {
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
