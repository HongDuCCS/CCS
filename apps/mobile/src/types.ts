export type Role = 'admin' | 'member'

export interface User {
  id: number
  username: string
  nickname: string
  role: Role
  status: string
  avatar?: string
  signature?: string
  contact?: string
}

/** 公开的用户资料（个人资料页） */
export interface PublicUser {
  username: string
  nickname: string
  avatar: string
  signature: string
  contact: string
  role: Role
  created_at: string
}

/** 用户搜索结果 */
export interface UserSearchItem {
  id: number
  username: string
  nickname: string
  avatar: string
  signature: string
}

export interface Article {
  id: number
  title: string
  summary: string
  content: string
  category: string
  cover: string
  status: 'draft' | 'published'
  author_name: string
  author_username: string
  author_avatar?: string
  author_signature?: string
  author_role?: Role
  author_contact?: string
  author_created_at?: string
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface ArticleListItem {
  id: number
  title: string
  summary: string
  category: string
  cover: string
  status: 'draft' | 'published'
  author_name: string
  author_username: string
  author_avatar?: string
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface Application {
  id: number
  username: string
  nickname: string
  contact: string
  intro: string
  fields: string
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  reviewed_at: string | null
}

export interface AdminUser {
  id: number
  username: string
  nickname: string
  role: Role
  status: 'active' | 'banned'
  avatar?: string
  signature?: string
  contact?: string
  created_at: string
}

export interface AdminStats {
  users: number
  admins: number
  pending_applications: number
  articles: number
  pending_articles: number
  published_articles: number
}

export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  pages: number
}

export const CATEGORY_LABELS: Record<string, string> = {
  news: '社区新闻',
  project: '项目动态',
  knowledge: '知识分享',
  event: '活动通知',
}

/** 文章 / 文档通用的评论项（parent_id 非空 = 回复某条评论） */
export interface Comment {
  id: number
  parent_id: number | null
  content: string
  created_at: string
  username: string
  nickname: string
  avatar: string | null
}

/** 通知项（article_id 与 doc_id 二者之一有值） */
export interface NotificationItem {
  id: number
  type: string
  content: string
  read_at: string | null
  created_at: string
  article_id: number | null
  article_title: string | null
  doc_id: number | null
  doc_title: string | null
  actor_name: string | null
  actor_avatar: string | null
}

/** 文档树节点（顶层 is_folder=1 且 parent_id=null 的是「文档」；其余为文档内部的文件/文件夹） */
export interface DocNode {
  id: number
  parent_id: number | null
  title: string
  is_folder: number
  author_id: number
  author_name: string
  author_username: string
  author_avatar?: string | null
  cover?: string
  summary?: string
  created_at?: string
  updated_at: string
}

/** 文档卡片（列表流） */
export interface DocListItem extends DocNode {
  cover: string
  summary: string
  author_avatar: string | null
  created_at: string
}

/** 文档 / 文件详情 */
export interface DocDetail extends DocListItem {
  content: string
  author_signature: string | null
  author_role: Role | null
}

/** 文档搜索结果（以文档为单位，matched_file = 命中的内部文件标题） */
export interface DocSearchItem {
  id: number
  title: string
  summary: string
  cover: string
  updated_at: string
  author_name: string
  author_username: string
  author_avatar: string | null
  matched_file: string | null
}
