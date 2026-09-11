// Markdown 渲染 sanitize 白名单扩展
// 放行：视频嵌入 iframe（仅 YouTube / Bilibili）+ 常用样式属性（彩色文字、对齐等）
import type { Schema } from 'hast-util-sanitize'

export function extendSanitizeSchema(schema: Schema): Schema {
  // 允许 iframe 标签
  schema.tagNames = [...(schema.tagNames ?? []), 'iframe']

  schema.attributes = {
    ...schema.attributes,
    // 视频嵌入：仅放行 YouTube / Bilibili 播放器
    // 注意：hast-util-sanitize v4 属性值只支持精确字符串或 RegExp（无前缀匹配）
    iframe: [
      [
        'src',
        /^https:\/\/www\.youtube\.com\/embed\//,
        /^https:\/\/www\.youtube-nocookie\.com\/embed\//,
        /^https:\/\/player\.bilibili\.com\//,
      ],
      'allowfullscreen',
      'allowFullScreen', // rehype-raw 将 allowfullscreen 解析为驼峰形式
      'allow',
      'width',
      'height',
      'frameborder',
      'scrolling',
      'title',
    ],
    // 样式属性放行（彩色文字、对齐、间距等内联样式）
    // 合并默认属性（如 div 的 itemScope/itemType），避免误删
    p: [...(schema.attributes?.p ?? []), 'style', 'align'],
    div: [...(schema.attributes?.div ?? []), 'style', 'align'],
    span: [...(schema.attributes?.span ?? []), 'style', 'align'],
    h1: [...(schema.attributes?.h1 ?? []), 'style', 'align'],
    h2: [...(schema.attributes?.h2 ?? []), 'style', 'align'],
    h3: [...(schema.attributes?.h3 ?? []), 'style', 'align'],
    h4: [...(schema.attributes?.h4 ?? []), 'style', 'align'],
    h5: [...(schema.attributes?.h5 ?? []), 'style', 'align'],
    h6: [...(schema.attributes?.h6 ?? []), 'style', 'align'],
    blockquote: [...(schema.attributes?.blockquote ?? []), 'style'],
    ul: [...(schema.attributes?.ul ?? []), 'style'],
    ol: [...(schema.attributes?.ol ?? []), 'style'],
    li: [...(schema.attributes?.li ?? []), 'style'],
    table: [...(schema.attributes?.table ?? []), 'style'],
    thead: [...(schema.attributes?.thead ?? []), 'style'],
    tbody: [...(schema.attributes?.tbody ?? []), 'style'],
    tr: [...(schema.attributes?.tr ?? []), 'style'],
    td: [...(schema.attributes?.td ?? []), 'style'],
    th: [...(schema.attributes?.th ?? []), 'style'],
    a: [...(schema.attributes?.a ?? []), 'style'],
    img: [...(schema.attributes?.img ?? []), 'style', 'align'],
    strong: [...(schema.attributes?.strong ?? []), 'style'],
    em: [...(schema.attributes?.em ?? []), 'style'],
    del: [...(schema.attributes?.del ?? []), 'style'],
    code: [...(schema.attributes?.code ?? []), 'style'],
    pre: [...(schema.attributes?.pre ?? []), 'style'],
    hr: [...(schema.attributes?.hr ?? []), 'style'],
    br: [...(schema.attributes?.br ?? [])],
  }

  schema.protocols = {
    ...schema.protocols,
    src: ['http', 'https'],
  }

  return schema
}
