/** 报价系统账号与会话：手机号验证码登录，固定演示验证码。 */
import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import { mysqlPool, query, queryOne, insert, remove } from '../db/index-mysql'
import { ForbiddenError, UnauthorizedError, ValidationError } from '../core/errors'

export const ADMIN_PHONE = '12345678900'
export const FIXED_CODE = '111111'
export const SESSION_COOKIE = 'quote_session'
const SESSION_DAYS = 7

export type UserRole = 'admin' | 'user'

export interface AuthUser {
  id: number
  phone: string
  role: UserRole
  created_at: string | null
  last_login_at: string | null
}

let schemaReady: Promise<void> | null = null

/** 首次使用时确保专用账号表存在；不使用库里已有的通用 users 表，避免污染其他系统。 */
export function ensureAuthSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await mysqlPool.execute(`
        CREATE TABLE IF NOT EXISTS quote_users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          phone VARCHAR(20) NOT NULL UNIQUE,
          role VARCHAR(20) NOT NULL DEFAULT 'user',
          created_at VARCHAR(40),
          last_login_at VARCHAR(40)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `)
      await mysqlPool.execute(`
        CREATE TABLE IF NOT EXISTS quote_auth_tokens (
          token VARCHAR(64) PRIMARY KEY,
          user_id INT NOT NULL,
          expires_at VARCHAR(40) NOT NULL,
          created_at VARCHAR(40),
          INDEX idx_quote_auth_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `)
      await mysqlPool.execute(
        "INSERT IGNORE INTO quote_users (phone, role, created_at) VALUES (?, 'admin', ?)",
        [ADMIN_PHONE, new Date().toISOString()],
      )
    })()
  }
  return schemaReady
}

function normalizePhone(raw: unknown): string {
  const phone = String(raw ?? '').trim()
  if (!/^1\d{10}$/.test(phone)) throw new ValidationError('请输入 11 位手机号')
  return phone
}

function toAuthUser(row: Record<string, unknown>): AuthUser {
  return {
    id: Number(row.id),
    phone: String(row.phone),
    role: row.role === 'admin' ? 'admin' : 'user',
    created_at: row.created_at ? String(row.created_at) : null,
    last_login_at: row.last_login_at ? String(row.last_login_at) : null,
  }
}

/** 演示环境不真正发短信，只做手机号格式校验。 */
export async function sendCode(rawPhone: unknown): Promise<{ ok: true; hint: string }> {
  normalizePhone(rawPhone)
  await ensureAuthSchema()
  return { ok: true, hint: `演示验证码：${FIXED_CODE}` }
}

export async function loginWithPhone(rawPhone: unknown, code: unknown): Promise<{ user: AuthUser; token: string; expiresAt: string }> {
  const phone = normalizePhone(rawPhone)
  if (String(code ?? '').trim() !== FIXED_CODE) throw new ValidationError('验证码不正确')
  await ensureAuthSchema()

  let row = await queryOne<Record<string, unknown>>('SELECT * FROM quote_users WHERE phone = ?', [phone])
  const expectedRole: UserRole = phone === ADMIN_PHONE ? 'admin' : 'user'
  if (!row) {
    const id = await insert('quote_users', {
      phone, role: expectedRole, createdAt: new Date().toISOString(), lastLoginAt: new Date().toISOString(),
    })
    row = await queryOne<Record<string, unknown>>('SELECT * FROM quote_users WHERE id = ?', [id])
  } else if (row.role !== expectedRole) {
    await mysqlPool.execute('UPDATE quote_users SET role = ? WHERE id = ?', [expectedRole, row.id] as never[])
    row = await queryOne<Record<string, unknown>>('SELECT * FROM quote_users WHERE id = ?', [row.id])
  }
  if (!row) throw new ValidationError('账号初始化失败，请重试')

  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()
  await insert('quote_auth_tokens', { token, userId: Number(row.id), expiresAt, createdAt: new Date().toISOString() })
  await mysqlPool.execute('UPDATE quote_users SET last_login_at = ? WHERE id = ?', [new Date().toISOString(), row.id] as never[])

  return { user: toAuthUser(row), token, expiresAt }
}

export async function logoutToken(token: string | undefined): Promise<void> {
  if (!token) return
  await remove('quote_auth_tokens', 'token = ?', [token])
}

export async function userByToken(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null
  await ensureAuthSchema()
  const row = await queryOne<Record<string, unknown>>(
    `SELECT u.* FROM quote_auth_tokens t
       JOIN quote_users u ON u.id = t.user_id
      WHERE t.token = ? AND t.expires_at > ?`,
    [token, new Date().toISOString()],
  )
  return row ? toAuthUser(row) : null
}

export async function currentUser(): Promise<AuthUser | null> {
  const store = await cookies()
  return userByToken(store.get(SESSION_COOKIE)?.value)
}

export async function requireUser(): Promise<AuthUser> {
  const user = await currentUser()
  if (!user) throw new UnauthorizedError()
  return user
}

export async function requireAdmin(): Promise<AuthUser> {
  const user = await requireUser()
  if (user.role !== 'admin') throw new ForbiddenError('仅管理员可执行此操作')
  return user
}

export async function setSessionCookie(token: string, expiresAt: string): Promise<void> {
  const store = await cookies()
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: '/',
    expires: new Date(expiresAt),
  })
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies()
  store.delete(SESSION_COOKIE)
}

export async function currentToken(): Promise<string | undefined> {
  const store = await cookies()
  return store.get(SESSION_COOKIE)?.value
}
