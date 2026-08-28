import MarkdownIt from 'markdown-it'

// 文章 Markdown 渲染（禁用原始 HTML，防 XSS）
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  typographer: true,
})

export function renderMarkdown(src: string): string {
  return md.render(src)
}
