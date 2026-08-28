// Pages Functions 代理：将 /images/* 请求转发到后端 Worker（图片读取）

const WORKER_URL = 'https://ccs-api.3262306142.workers.dev'

export async function onRequest(context) {
  const { request } = context
  const url = new URL(request.url)
  const target = new URL(url.pathname + url.search, WORKER_URL)

  const headers = new Headers(request.headers)
  headers.delete('host')

  const proxy = await fetch(target.toString(), {
    method: request.method,
    headers,
    redirect: 'manual',
  })

  return new Response(proxy.body, {
    status: proxy.status,
    headers: proxy.headers,
  })
}
