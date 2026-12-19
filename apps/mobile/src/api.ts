// 统一 API 请求封装：同源 /api（生产 Pages 绑定 Worker 路由；本地 dev 由 Vite proxy 转发）

/** 带 HTTP 状态码的错误（用于区分 401/404 与网络故障） */
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type UnauthorizedHandler = () => void

let unauthorizedHandler: UnauthorizedHandler | null = null

/** 注册全局 401 回调（由 main.ts 注入，避免 api 反向依赖 store / router） */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler
}

// 登录失败、改密失败（原密码错误）以及主动退出返回的 401 不代表会话失效，不能触发全局跳登录
const AUTH_401_EXEMPT = new Set(['/api/auth/login', '/api/auth/change-password', '/api/auth/logout'])

function isAuth401Exempt(path: string) {
  return AUTH_401_EXEMPT.has(path.split('?')[0])
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers ?? {}),
      },
    })
  } catch {
    throw new ApiError('网络连接失败，请检查网络后重试', 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const message = data?.error ?? `请求失败（${res.status}）`
    if (res.status === 401 && !isAuth401Exempt(path)) {
      try {
        unauthorizedHandler?.()
      } catch {
        /* 回调异常不影响抛出原始请求错误 */
      }
    }
    throw new ApiError(message, res.status)
  }
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
}
