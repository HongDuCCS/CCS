// 不放行 style；iframe 仅允许 YouTube/Bilibili 嵌入，且不放行 allow。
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
