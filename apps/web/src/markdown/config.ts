// 编辑器 / 文章渲染共用的 Markdown 插件配置
// 保证两处（编辑预览、文章详情）渲染管线完全一致：
// GFM、代码高亮、数学公式 + 同一 sanitize 白名单
import gfm from '@bytemd/plugin-gfm'
import highlight from '@bytemd/plugin-highlight'
import math from '@bytemd/plugin-math'
import { extendSanitizeSchema } from '../utils/sanitize'

export function createMarkdownPlugins() {
  return [gfm(), highlight(), math()]
}

export function getSanitize() {
  return extendSanitizeSchema
}
