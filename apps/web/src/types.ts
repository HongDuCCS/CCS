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

/** 首页右侧在线列表项 */
export interface OnlineUser {
  id: number
  username: string
  nickname: string
  avatar?: string | null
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
