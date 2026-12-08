/** 报价单服务层（MySQL）。 */
import { query, queryOne, insert, update, remove, count } from '../db/index-mysql'
import type { QuoteRow } from '../db/schema-mysql'
import crypto from 'node:crypto'
import path from 'node:path'
import { config } from '../core/config'
import { NotFoundError } from '../core/errors'
import { getResults, getSession } from './matching-service'
import type { QuotePdfContext } from './pdf'
import { renderQuoteFromTemplate } from './template'

const COLS = 'id, quote_no, title, customer_name, session_id, document_id, items, subtotal, tax_rate, tax_amount, total, currency, valid_until, notes, company, contact, template_name, pdf_path, status, created_at, updated_at'

export interface QuoteItem {
  name: string; specification?: string; model?: string; sku?: string
  unit: string; quantity: number; unit_price: number; subtotal: number
  requirement_name?: string; match_confidence?: number; note?: string
}

export interface QuoteInput {
  title?: string; customer_name?: string; session_id?: number | null; document_id?: number | null
  items?: QuoteItem[]; tax_rate?: number; currency?: string; valid_until?: string
  notes?: string; company?: string; contact?: string; template_name?: string
}

function newQuoteNo(): string {
  const now = new Date()
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  return `Q${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}

function recalc(quote: { items: string | QuoteItem[]; taxRate?: number | null }) {
  const items: QuoteItem[] = typeof quote.items === 'string' ? JSON.parse(quote.items || '[]') : quote.items
  const subtotal = Math.round(items.reduce((s, i) => s + (Number(i.subtotal) || 0), 0) * 100) / 100
  const taxAmount = Math.round(subtotal * (Number(quote.taxRate) || 0) * 100) / 100
  return { subtotal, taxAmount, total: Math.round((subtotal + taxAmount) * 100) / 100 }
}

export async function createQuote(data: QuoteInput): Promise<QuoteRow> {
  const now = new Date().toISOString()
  const items = data.items || []
  const values = {
    quoteNo: newQuoteNo(), title: data.title || '产品报价单', customerName: data.customer_name || '',
    sessionId: data.session_id ?? null, documentId: data.document_id ?? null,
    items: JSON.stringify(items), taxRate: data.tax_rate ?? 0, currency: data.currency || '¥',
    validUntil: data.valid_until || '', notes: data.notes || '', company: data.company || '',
    contact: data.contact || '', templateName: data.template_name || 'default',
    pdfPath: '', status: 'draft', createdAt: now, updatedAt: now,
  }
  const totals = recalc({ ...values, items })
  const id = await insert('quotes', { ...values, ...totals })
  return getQuote(id)
}

export async function generateFromSession(data: QuoteInput & { session_id: number }): Promise<QuoteRow> {
  await getSession(data.session_id)
  const results = (await getResults(data.session_id, true)).filter((r) => r.rank === 1)
  const seen = new Set<number>()
  const items: QuoteItem[] = []
  for (const r of results) {
    if (seen.has(r.requirementId)) continue
    seen.add(r.requirementId)
    const product = r.productId
      ? await queryOne<{ name: string; model: string; sku: string; unit: string }>('SELECT name, model, sku, unit FROM products WHERE id = ?', [r.productId])
      : null
    const req = await queryOne<{ name: string; specification: string | null }>('SELECT name, specification FROM requirement_items WHERE id = ?', [r.requirementId])
    items.push({
      name: product?.name || req?.name || '未匹配项',
      specification: req?.specification || '', model: product?.model || '', sku: product?.sku || '',
      unit: product?.unit || '', quantity: r.matchedQuantity, unit_price: r.unitPrice,
      subtotal: r.subtotal, requirement_name: req?.name || '', match_confidence: r.confidence,
    })
  }
  const session = await getSession(data.session_id)
  const validUntil = data.valid_until || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  return createQuote({
    ...data, document_id: session.documentId, items, valid_until: validUntil,
  })
}

export async function getQuote(id: number): Promise<QuoteRow> {
  const found = await queryOne<QuoteRow>(`SELECT ${COLS} FROM quotes WHERE id = ?`, [id])
  if (!found) throw new NotFoundError(`报价单 ID ${id} 不存在`)
  return found
}

export async function listQuotes(opts: { page: number; pageSize: number; keyword?: string }) {
  const where: string[] = []
  const params: unknown[] = []
  if (opts.keyword) {
    where.push('(quote_no LIKE ? OR customer_name LIKE ?)')
    const kw = `%${opts.keyword}%`
    params.push(kw, kw)
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const total = await count(`SELECT COUNT(*) AS n FROM quotes ${clause}`, params)
  const items = await query<QuoteRow>(
    `SELECT ${COLS} FROM quotes ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, opts.pageSize, (opts.page - 1) * opts.pageSize],
  )
  return { total, page: opts.page, page_size: opts.pageSize, items }
}

export async function updateQuote(id: number, data: Partial<QuoteInput> & { status?: string }): Promise<QuoteRow> {
  const quote = await getQuote(id)
  const updates: Record<string, unknown> = {}
  const map: Record<string, string> = {
    title: 'title', customer_name: 'customerName', tax_rate: 'taxRate', currency: 'currency',
    valid_until: 'validUntil', notes: 'notes', company: 'company', contact: 'contact',
    template_name: 'templateName', status: 'status',
  }
  for (const [key, col] of Object.entries(map)) {
    if (data[key as keyof typeof data] !== undefined) updates[col] = data[key as keyof typeof data]
  }
  if (data.items !== undefined) updates.items = JSON.stringify(data.items)
  const merged = { ...quote, ...updates }
  const totals = recalc(merged as QuoteRow)
  await update('quotes', { ...updates, ...totals, updatedAt: new Date().toISOString() }, 'id = ?', [id])
  return getQuote(id)
}

export async function deleteQuote(id: number): Promise<void> {
  const quote = await getQuote(id)
  if (quote.pdfPath) import('node:fs').then((fs) => fs.unlinkSync(quote.pdfPath)).catch(() => {})
  await remove('quotes', 'id = ?', [id])
}

/** 批量删除报价单，返回实际删除数量。 */
export async function deleteQuotes(ids: number[]): Promise<number> {
  if (!ids.length) return 0
  const unique = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0)
  if (!unique.length) return 0
  const rows = await query<{ id: number; pdfPath: string | null }>(
    `SELECT id, pdf_path FROM quotes WHERE id IN (${unique.map(() => '?').join(',')})`, unique,
  )
  const fs = await import('node:fs')
  for (const row of rows) {
    if (row.pdfPath) { try { fs.unlinkSync(row.pdfPath) } catch { /* ignore */ } }
  }
  await remove('quotes', `id IN (${unique.map(() => '?').join(',')})`, unique)
  return rows.length
}

export function buildPdfContext(quote: QuoteRow): QuotePdfContext {
  const items = JSON.parse(quote.items || '[]') as QuotePdfContext['items']
  return {
    quote_no: quote.quoteNo, title: quote.title, customer_name: quote.customerName,
    company: quote.company, contact: quote.contact,
    items: items.map((item) => ({
      ...item,
      spec_display: [item.specification, item.model ? `型号：${item.model}` : ''].filter(Boolean).join('\n'),
    })),
    subtotal: quote.subtotal, tax_rate: quote.taxRate, tax_percent: Math.round((quote.taxRate || 0) * 100), tax_amount: quote.taxAmount,
    total: quote.total, currency: quote.currency, valid_until: quote.validUntil,
    notes: quote.notes || '', created_date: quote.createdAt?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    template_name: quote.templateName,
  }
}

export async function generatePdf(id: number): Promise<string> {
  const quote = await getQuote(id)
  const filename = `quote_${quote.quoteNo.replace(/[^\w-]/g, '_')}.pdf`
  const outputPath = path.join(config.exportDir, filename)
  const ctx = buildPdfContext(quote)
  await renderQuoteFromTemplate(ctx, outputPath, ctx.template_name)
  await update('quotes', { pdfPath: outputPath, status: 'finalized' }, 'id = ?', [id])
  return outputPath
}
