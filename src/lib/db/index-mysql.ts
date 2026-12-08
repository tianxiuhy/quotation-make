/** MySQL 数据访问：mysql2 连接池 + 轻量查询封装。
 *  行映射统一把 snake_case 列名转成业务层使用的 camelCase 字段，保持前端契约不变。
 *  凭据只来自 .env.local，不写入代码或文档。 */
import mysql, { type ResultSetHeader, type RowDataPacket } from 'mysql2/promise'

function env(key: string, fallback = ''): string {
  return process.env[key] ?? fallback
}

const pool = mysql.createPool({
  host: env('MYSQL_HOST'),
  port: Number(env('MYSQL_PORT') || 3306),
  user: env('MYSQL_USER'),
  password: env('MYSQL_PASSWORD'),
  database: env('MYSQL_DATABASE'),
  waitForConnections: true,
  connectionLimit: 10,
  connectTimeout: 10000,
  charset: 'utf8mb4',
})

export const mysqlPool = pool

/** DECIMAL 列由 mysql2 返回字符串，这里统一转成 number。 */
const NUMERIC_FIELDS = new Set([
  'price', 'cost', 'quantity', 'confidence', 'matched_quantity', 'unit_price',
  'subtotal', 'tax_rate', 'tax_amount', 'total', 'stock', 'file_size',
  'item_count', 'matched_count', 'rank',
])
/** tinyint(1) 布尔列转成 JS boolean。 */
const BOOLEAN_FIELDS = new Set(['enabled', 'confirmed', 'rejected', 'is_active'])

function camel(key: string): string {
  return key.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase())
}

/** 把一行 MySQL 结果映射为 camelCase 业务对象。 */
export function mapRow<T = Record<string, unknown>>(row: RowDataPacket | Record<string, unknown> | undefined | null): T | undefined {
  if (!row) return undefined
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    const name = camel(key)
    if (value === null || value === undefined) {
      out[name] = value
    } else if (NUMERIC_FIELDS.has(name)) {
      out[name] = Number(value)
    } else if (BOOLEAN_FIELDS.has(name)) {
      out[name] = Boolean(value)
    } else {
      out[name] = value
    }
  }
  return out as T
}

export function mapRows<T = Record<string, unknown>>(rows: RowDataPacket[]): T[] {
  return rows.map((row) => mapRow<T>(row) as T)
}

/** 参数化查询，返回映射后的行数组。 */
export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.execute(sql, params as never[])
  return mapRows<T>(rows as RowDataPacket[])
}

/** 取单行；不存在返回 undefined。 */
export async function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  const rows = await query<T>(sql, params)
  return rows[0]
}

/** 执行非查询 SQL（UPDATE/DELETE 等不返回行集），返回受影响行数。 */
export async function exec(sql: string, params: unknown[] = []): Promise<number> {
  const [result] = await pool.execute(sql, params as never[])
  return (result as ResultSetHeader).affectedRows
}

function safeIdent(name: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`非法的表名或列名: ${name}`)
  return `\`${name}\``
}

/** 业务层用 camelCase，库里是 snake_case；这里统一转换列名。 */
function snake(key: string): string {
  return key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)
}

/** 插入一行，返回自增主键。 */
export async function insert(table: string, values: Record<string, unknown>): Promise<number> {
  const keys = Object.keys(values)
  if (!keys.length) throw new Error('插入数据为空')
  const cols = keys.map((k) => safeIdent(snake(k))).join(', ')
  const marks = keys.map(() => '?').join(', ')
  const [result] = await pool.execute(
    `INSERT INTO ${safeIdent(table)} (${cols}) VALUES (${marks})`,
    keys.map((k) => values[k]) as never[],
  )
  return (result as ResultSetHeader).insertId
}

/** 按条件更新，返回受影响行数。 */
export async function update(
  table: string,
  values: Record<string, unknown>,
  where: string,
  params: unknown[] = [],
): Promise<number> {
  const keys = Object.keys(values)
  if (!keys.length) return 0
  const sets = keys.map((k) => `${safeIdent(snake(k))} = ?`).join(', ')
  const [result] = await pool.execute(
    `UPDATE ${safeIdent(table)} SET ${sets} WHERE ${where}`,
    [...keys.map((k) => values[k]), ...params] as never[],
  )
  return (result as ResultSetHeader).affectedRows
}

/** 按条件删除，返回受影响行数。 */
export async function remove(table: string, where: string, params: unknown[] = []): Promise<number> {
  const [result] = await pool.execute(
    `DELETE FROM ${safeIdent(table)} WHERE ${where}`,
    params as never[],
  )
  return (result as ResultSetHeader).affectedRows
}

/** 计数查询。 */
export async function count(sql: string, params: unknown[] = []): Promise<number> {
  const row = await queryOne<{ n: number }>(sql, params)
  return Number(row?.n || 0)
}
