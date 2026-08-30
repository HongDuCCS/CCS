// 文章 Markdown 渲染：与编辑器（bytemd）使用同一套引擎
// 支持：GFM（表格/任务列表/删除线）、代码高亮、数学公式（KaTeX）、自动 sanitize（防 XSS）
import { getProcessor } from 'bytemd'
import gfm from '@bytemd/plugin-gfm'
import highlight from '@bytemd/plugin-highlight'
import math from '@bytemd/plugin-math'

// 与编辑器一致的语言子集
const highlightSubset = [
  'js',
  'ts',
  'jsx',
  'tsx',
  'python',
  'cpp',
  'c',
  'java',
  'go',
  'rust',
  'bash',
  'shell',
  'json',
  'html',
  'css',
  'sql',
  'markdown',
  'yaml',
]

let processor: ReturnType<typeof getProcessor> | null = null

function getProcessorInstance() {
  if (!processor) {
    processor = getProcessor({
      plugins: [gfm(), highlight({ subset: highlightSubset }), math()],
    })
  }
  return processor
}

export function renderMarkdown(src: string): string {
  const p = getProcessorInstance()
  return p.processSync(src).toString()
}
