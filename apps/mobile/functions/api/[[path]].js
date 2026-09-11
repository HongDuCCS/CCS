// Pages Functions 代理：将 /api/* 请求转发到后端 Worker
// 移动端独立 Pages 项目（ccs-m）需要自带一份代理（与桌面版 ccs 相同）
// 修改 Worker 地址时只需更新 WORKER_URL

const WORKER_URL = 'https://ccs-api.3262306142.workers.dev'

export async function onRequest(context) {
  const { request } = context
  const url = new URL(request.url)
  const target = new URL(url.pathname + url.search, WORKER_URL)

  const headers = new Headers(request.headers)
  headers.delete('host')

  const body =
    request.method === 'GET' || request.method === 'HEAD'
      ? undefined
      : await request.arrayBuffer()

  const proxy = await fetch(target.toString(), {
    method: request.method,
    headers,
    body,
    redirect: 'manual',
  })

  return new Response(proxy.body, {
    status: proxy.status,
    headers: proxy.headers,
  })
}
