import type { ApiError } from '@/types'

const BASE = '/api'
export const BASE_URL = BASE

/** 后端 Drizzle 返回 camelCase，前端沿用旧版 snake_case 契约，统一在边界转换。 */
function toSnake(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toSnake)
  if (value && typeof value === 'object' && !(value instanceof File) && !(value instanceof Blob)) {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      const snakeKey = key.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase())
      // quotes.items 在 SQLite 里以 JSON 字符串存储，还原为数组供前端渲染。
      if (snakeKey === 'items' && typeof item === 'string' && item.trimStart().startsWith('[')) {
        try {
          out[snakeKey] = JSON.parse(item)
          continue
        } catch {
          // 解析失败时保留原值
        }
      }
      out[snakeKey] = toSnake(item)
    }
    return out
  }
  return value
}

export class ApiClientError extends Error {
  code: string
  status: number
  details?: unknown

  constructor(message: string, code: string, status: number, details?: unknown) {
    super(message)
    this.code = code
    this.status = status
    this.details = details
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, { ...options, headers })
  } catch {
    throw new ApiClientError('无法连接服务器，请检查后端服务是否已启动', 'NETWORK_ERROR', 0)
  }

  if (!response.ok) {
    let payload: ApiError | null = null
    try {
      payload = (await response.json()) as ApiError
    } catch {
      // 非 JSON 响应
    }
    const message = payload?.error?.message || `请求失败 (${response.status})`
    throw new ApiClientError(message, payload?.error?.code || 'HTTP_ERROR', response.status, payload?.error?.details)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return toSnake(await response.json()) as T
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<T>(path, { method: 'POST', body: form })
  },
  downloadUrl: (path: string) => `${BASE}${path}`,
}