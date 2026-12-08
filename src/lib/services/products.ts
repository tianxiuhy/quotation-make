/** 产品库服务层（MySQL）。 */
import { query, queryOne, insert, update, remove, count } from '../db/index-mysql'
import type { Product } from '../db/schema-mysql'
import { NotFoundError, ValidationError } from '../core/errors'

export interface ProductInput {
  sku: string; name: string; category?: string; brand?: string; model?: string
  unit?: string; price?: number; cost?: number; description?: string
  keywords?: string; tags?: string[]; stock?: number; enabled?: boolean
}

const COLS = 'id, sku, name, category, brand, model, unit, price, cost, description, keywords, tags, stock, enabled, search_text, created_at, updated_at'

function buildSearchText(p: Partial<ProductInput>): string {
  return [p.name, p.sku, p.category, p.brand, p.model, p.description, p.keywords,
    ...(p.tags || [])].filter(Boolean).join(' ')
}

export async function listProducts(opts: { keyword?: string; category?: string; enabled?: boolean; page: number; pageSize: number }) {
  const where: string[] = []
  const params: unknown[] = []
  if (opts.keyword) {
    const kw = `%${opts.keyword}%`
    where.push('(name LIKE ? OR sku LIKE ? OR category LIKE ? OR brand LIKE ? OR model LIKE ? OR keywords LIKE ?)')
    params.push(kw, kw, kw, kw, kw, kw)
  }
  if (opts.category) { where.push('category = ?'); params.push(opts.category) }
  if (opts.enabled !== undefined) { where.push('enabled = ?'); params.push(opts.enabled ? 1 : 0) }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const total = await count(`SELECT COUNT(*) AS n FROM products ${clause}`, params)
  const items = await query<Product>(
    `SELECT ${COLS} FROM products ${clause} ORDER BY id ASC LIMIT ? OFFSET ?`,
    [...params, opts.pageSize, (opts.page - 1) * opts.pageSize],
  )
  return { total, page: opts.page, page_size: opts.pageSize, items }
}

export async function getProduct(id: number): Promise<Product> {
  const found = await queryOne<Product>(`SELECT ${COLS} FROM products WHERE id = ?`, [id])
  if (!found) throw new NotFoundError(`产品 ID ${id} 不存在`)
  return found
}

async function findBySku(sku: string): Promise<Product | undefined> {
  return queryOne<Product>(`SELECT ${COLS} FROM products WHERE sku = ?`, [sku])
}

export async function createProduct(data: ProductInput): Promise<Product> {
  if (await findBySku(data.sku)) throw new ValidationError(`产品编码 ${data.sku} 已存在`)
  const now = new Date().toISOString()
  const id = await insert('products', {
    sku: data.sku, name: data.name,
    category: data.category || '', brand: data.brand || '', model: data.model || '',
    unit: data.unit || '个', price: data.price ?? 0, cost: data.cost ?? 0,
    description: data.description || '', keywords: data.keywords || '',
    tags: JSON.stringify(data.tags || []), stock: data.stock ?? 0,
    enabled: data.enabled ?? true ? 1 : 0, searchText: buildSearchText(data),
    createdAt: now, updatedAt: now,
  })
  return getProduct(id)
}

export async function updateProduct(id: number, data: Partial<ProductInput>): Promise<Product> {
  const existing = await getProduct(id)
  if (data.sku && data.sku !== existing.sku && await findBySku(data.sku)) {
    throw new ValidationError(`产品编码 ${data.sku} 已存在`)
  }
  const merged = { ...existing, ...data }
  const updates: Record<string, unknown> = {}
  for (const key of ['sku', 'name', 'category', 'brand', 'model', 'unit', 'price', 'cost',
    'description', 'keywords', 'stock'] as const) {
    if (data[key] !== undefined) updates[key] = data[key]
  }
  if (data.tags !== undefined) updates.tags = JSON.stringify(data.tags)
  if (data.enabled !== undefined) updates.enabled = data.enabled ? 1 : 0
  updates.searchText = buildSearchText({
    name: merged.name, sku: merged.sku, category: merged.category ?? undefined,
    brand: merged.brand ?? undefined, model: merged.model ?? undefined,
    description: merged.description ?? undefined, keywords: merged.keywords ?? undefined,
    tags: safeParseArray(merged.tags),
  })
  updates.updatedAt = new Date().toISOString()
  await update('products', updates, 'id = ?', [id])
  return getProduct(id)
}

export async function deleteProduct(id: number): Promise<void> {
  await getProduct(id)
  await remove('products', 'id = ?', [id])
}

export async function listCategories(): Promise<string[]> {
  const rows = await query<{ category: string }>('SELECT DISTINCT category FROM products WHERE category <> \'\' ORDER BY category')
  return rows.map((r) => r.category).filter(Boolean)
}

export async function allEnabledProducts(): Promise<Product[]> {
  return query<Product>(`SELECT ${COLS} FROM products WHERE enabled = 1 ORDER BY id ASC`)
}

function safeParseArray(value: string | unknown[] | null | undefined): string[] {
  if (Array.isArray(value)) return value.map(String)
  try {
    const p = JSON.parse(value || '[]')
    return Array.isArray(p) ? p.map(String) : []
  } catch { return [] }
}

export interface ImportResult { created: number; updated: number; skipped: number; errors: string[] }

export async function bulkImport(items: ProductInput[]): Promise<ImportResult> {
  let created = 0, updated = 0, skipped = 0
  const errors: string[] = []
  for (const item of items) {
    const existing = await findBySku(item.sku)
    if (existing) {
      try {
        const { sku: _sku, ...rest } = item
        await updateProduct(existing.id, rest)
        updated++
      } catch (err) { skipped++; errors.push(`${item.sku}: ${err instanceof Error ? err.message : String(err)}`) }
    } else {
      try { await createProduct(item); created++ }
      catch (err) { skipped++; errors.push(`${item.sku}: ${err instanceof Error ? err.message : String(err)}`) }
    }
  }
  return { created, updated, skipped, errors }
}

export async function importFromRows(rows: Record<string, unknown>[]): Promise<ImportResult> {
  const items: ProductInput[] = []
  const errors: string[] = []
  rows.forEach((row, idx) => {
    const normalized: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(row)) {
      if (value !== undefined && value !== null && value !== '') normalized[key.trim().toLowerCase()] = value
    }
    if (typeof normalized.tags === 'string') {
      normalized.tags = String(normalized.tags).split(',').map((t) => t.trim()).filter(Boolean)
    }
    for (const field of ['price', 'cost', 'stock']) {
      if (normalized[field] !== undefined) normalized[field] = Number(normalized[field]) || 0
    }
    if (typeof normalized.enabled === 'string') {
      normalized.enabled = ['1', 'true', 'yes', '是'].includes(String(normalized.enabled).toLowerCase())
    }
    try {
      items.push({
        sku: String(normalized.sku || '').trim(),
        name: String(normalized.name || '').trim(),
        category: String(normalized.category || ''), brand: String(normalized.brand || ''),
        model: String(normalized.model || ''), unit: String(normalized.unit || '个'),
        price: Number(normalized.price) || 0, cost: Number(normalized.cost) || 0,
        description: String(normalized.description || ''), keywords: String(normalized.keywords || ''),
        tags: (normalized.tags as string[]) || [], stock: Number(normalized.stock) || 0,
        enabled: normalized.enabled !== false,
      })
    } catch (err) { errors.push(`第 ${idx + 1} 行: ${err instanceof Error ? err.message : String(err)}`) }
  })
  const result = await bulkImport(items)
  result.errors = [...errors, ...result.errors]
  return result
}
