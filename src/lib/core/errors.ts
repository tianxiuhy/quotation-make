/** 类型化错误体系 + 统一响应。 */
import { NextResponse } from 'next/server'

export class AppError extends Error {
  constructor(
    message: string,
    public code = 'INTERNAL_ERROR',
    public status = 500,
  ) {
    super(message)
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) { super(message, 'NOT_FOUND', 404) }
}
export class ValidationError extends AppError {
  constructor(message: string) { super(message, 'VALIDATION_ERROR', 422) }
}
export class UnauthorizedError extends AppError {
  constructor(message = '请先登录') { super(message, 'UNAUTHORIZED', 401) }
}
export class ForbiddenError extends AppError {
  constructor(message = '没有权限执行此操作') { super(message, 'FORBIDDEN', 403) }
}
export class FileTypeError extends AppError {
  constructor(message: string) { super(message, 'UNSUPPORTED_FILE_TYPE', 415) }
}
export class FileTooLargeError extends AppError {
  constructor(message: string) { super(message, 'FILE_TOO_LARGE', 413) }
}
export class LLMServiceError extends AppError {
  constructor(message: string) { super(message, 'LLM_SERVICE_ERROR', 502) }
}
export class ParseError extends AppError {
  constructor(message: string) { super(message, 'PARSE_ERROR', 422) }
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: err.status },
    )
  }
  console.error('未处理异常:', err)
  return NextResponse.json(
    { error: { code: 'INTERNAL_ERROR', message: '服务内部错误' } },
    { status: 500 },
  )
}

/** 包装业务 Route Handler：统一登录校验与错误处理。
 *  认证路由、健康检查等公开接口不要使用本函数。 */
export function handle<T>(fn: () => Promise<T>): Promise<NextResponse> {
  return (async () => {
    const { requireUser } = await import('../services/auth')
    await requireUser()
    return fn()
  })().then((data) => NextResponse.json(data)).catch(errorResponse)
}
