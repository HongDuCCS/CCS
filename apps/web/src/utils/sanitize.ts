// Markdown 渲染 sanitize 白名单扩展
// 安全约束：
// - 不放开 style 属性：hast-util-sanitize 只能按属性名白名单，无法过滤 CSS 值，
//   允许 style 会让成员内容注入全屏遮罩/点击劫持。
// - iframe 仅允许 YouTube / Bilibili 播放器地址，且不放行 allow（避免授予摄像头/麦克风权限）。
import type { Schema } from 'hast-util-sanitize'

export function extendSanitizeSchema(schema: Schema): Schema {
  schema.tagNames = [...(schema.tagNames ?? []), 'iframe']

  schema.attributes = {
    ...schema.attributes,
    iframe: [
      [
        'src',
        /^https:\/\/www\.youtube\.com\/embed\//,
        /^https:\/\/www\.youtube-nocookie\.com\/embed\//,
        /^https:\/\/player\.bilibili\.com\//,
      ],
      'allowfullscreen',
      'allowFullScreen',
      'width',
      'height',
      'frameborder',
      'scrolling',
      'title',
    ],
    p: [...(schema.attributes?.p ?? []), 'align'],
    div: [...(schema.attributes?.div ?? []), 'align'],
    img: [...(schema.attributes?.img ?? []), 'align'],
  }

  schema.protocols = {
    ...schema.protocols,
    src: ['http', 'https'],
  }

  return schema
}
