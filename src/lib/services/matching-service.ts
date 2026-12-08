/** 匹配服务层（MySQL）：编排需求→产品匹配、持久化、人工复核。 */
import { query, queryOne, insert, update, remove } from '../db/index-mysql'
import type { MatchResultRow, MatchSessionRow } from '../db/schema-mysql'
import { NotFoundError } from '../core/errors'
import { allEnabledProducts } from './products'
import { listRequirements, getDocument } from './documents'
import { matchRequirement } from './matching'

const SESSION_COLS = 'id, document_id, status, method, item_count, matched_count, error_message, created_at'
const RESULT_COLS = 'id, session_id, requirement_id, product_id, `rank`, confidence, match_reason, matched_quantity, unit_price, subtotal, confirmed, rejected, alternatives, created_at'

/** 异步匹配（支持大模型精排）。 */
export async function runMatchingAsync(documentId: number, useLlm = true): Promise<MatchSessionRow> {
  await getDocument(documentId)
  const reqs = await listRequirements(documentId)
  if (!reqs.length) throw new NotFoundError('该招标材料没有需求项，请先执行需求提取')
  const products = await allEnabledProducts()
  if (!products.length) throw new NotFoundError('产品库为空，请先导入产品')

  const oldSessions = await query<{ id: number }>('SELECT id FROM match_sessions WHERE document_id = ?', [documentId])
  for (const s of oldSessions) {
    await remove('match_results', 'session_id = ?', [s.id])
    await remove('match_sessions', 'id = ?', [s.id])
  }

  const now = new Date().toISOString()
  const sessionId = await insert('match_sessions', {
    documentId, status: 'running', method: '', itemCount: reqs.length, matchedCount: 0,
    errorMessage: '', createdAt: now,
  })

  const methods = new Set<string>()
  let matchedCount = 0
  for (const req of reqs) {
    const { candidates, method } = await matchRequirement({
      name: req.name, specification: req.specification ?? undefined,
      category_hint: req.categoryHint ?? undefined, notes: req.notes ?? undefined,
    }, products, useLlm)
    methods.add(method)
    if (!candidates.length) {
      await insert('match_results', {
        sessionId, requirementId: req.id, productId: null, rank: 1,
        confidence: 0, matchReason: '产品库中未找到匹配产品，请人工指定',
        matchedQuantity: req.quantity || 1, unitPrice: 0, subtotal: 0,
        confirmed: 0, rejected: 0, alternatives: '[]', createdAt: now,
      })
      continue
    }
    matchedCount++
    for (let rank = 1; rank <= candidates.length; rank++) {
      const cand = candidates[rank - 1]
      const subtotal = Math.round(Number(cand.product.price) * Number(req.quantity || 1) * 100) / 100
      const alternatives = candidates.filter((c) => c.product.id !== cand.product.id).map((c) => ({
        product_id: c.product.id, name: c.product.name, sku: c.product.sku, confidence: c.confidence,
      }))
      await insert('match_results', {
        sessionId, requirementId: req.id, productId: cand.product.id,
        rank, confidence: cand.confidence, matchReason: cand.reason,
        matchedQuantity: req.quantity || 1, unitPrice: cand.product.price, subtotal,
        confirmed: rank === 1 && cand.confidence >= 0.75 ? 1 : 0, rejected: 0,
        alternatives: JSON.stringify(alternatives), createdAt: now,
      })
    }
  }
  await update('match_sessions', {
    status: 'completed', method: methods.has('llm') ? 'hybrid' : 'keyword',
    itemCount: reqs.length, matchedCount,
  }, 'id = ?', [sessionId])
  return getSession(sessionId)
}

export async function listSessions(documentId?: number): Promise<MatchSessionRow[]> {
  return documentId
    ? query<MatchSessionRow>(`SELECT ${SESSION_COLS} FROM match_sessions WHERE document_id = ? ORDER BY id DESC`, [documentId])
    : query<MatchSessionRow>(`SELECT ${SESSION_COLS} FROM match_sessions ORDER BY id DESC`)
}

export async function getSession(id: number): Promise<MatchSessionRow> {
  const found = await queryOne<MatchSessionRow>(`SELECT ${SESSION_COLS} FROM match_sessions WHERE id = ?`, [id])
  if (!found) throw new NotFoundError(`匹配会话 ID ${id} 不存在`)
  return found
}

export async function getResults(sessionId: number, onlyConfirmed = false): Promise<MatchResultRow[]> {
  await getSession(sessionId)
  const rows = await query<MatchResultRow>(
    `SELECT ${RESULT_COLS} FROM match_results WHERE session_id = ? ORDER BY requirement_id ASC, \`rank\` ASC`,
    [sessionId],
  )
  return onlyConfirmed ? rows.filter((r) => r.confirmed && !r.rejected) : rows
}

export async function updateResult(id: number, data: Partial<MatchResultRow>): Promise<MatchResultRow> {
  const found = await queryOne<MatchResultRow>(`SELECT ${RESULT_COLS} FROM match_results WHERE id = ?`, [id])
  if (!found) throw new NotFoundError(`匹配结果 ID ${id} 不存在`)
  const updates: Record<string, unknown> = {}
  if (data.productId !== undefined) {
    const product = await queryOne<{ price: number }>('SELECT price FROM products WHERE id = ?', [data.productId])
    if (!product) throw new NotFoundError('指定的产品不存在')
    updates.productId = data.productId
    updates.unitPrice = product.price
  }
  if (data.matchedQuantity !== undefined) updates.matchedQuantity = data.matchedQuantity
  if (data.unitPrice !== undefined) updates.unitPrice = data.unitPrice
  if (data.confirmed !== undefined) updates.confirmed = data.confirmed ? 1 : 0
  if (data.rejected !== undefined) updates.rejected = data.rejected ? 1 : 0
  const merged = { ...found, ...updates }
  const subtotal = Math.round(Number(merged.unitPrice) * Number(merged.matchedQuantity) * 100) / 100
  await update('match_results', { ...updates, subtotal }, 'id = ?', [id])
  const row = await queryOne<MatchResultRow>(`SELECT ${RESULT_COLS} FROM match_results WHERE id = ?`, [id])
  return row as MatchResultRow
}

/** 全选/全不选：将该会话所有 rank=1 的匹配结果统一设为勾选或未勾选。 */
export async function setAllResultsConfirmed(sessionId: number, confirmed: boolean) {
  await getSession(sessionId)
  await update('match_results', {
    confirmed: confirmed ? 1 : 0,
    rejected: confirmed ? 0 : 1,
  }, 'session_id = ? AND `rank` = 1', [sessionId])
  return enrichResults(await getResults(sessionId))
}

export async function sessionTotal(sessionId: number): Promise<{ session_id: number; total: number; confirmed_count: number }> {
  const results = await getResults(sessionId, true)
  return {
    session_id: sessionId,
    total: Math.round(results.reduce((s, r) => s + Number(r.subtotal), 0) * 100) / 100,
    confirmed_count: results.length,
  }
}

/** 复核界面需要同时展示需求与产品信息，联表补齐。 */
export async function enrichResults(rows: MatchResultRow[]) {
  return Promise.all(rows.map(async (r) => {
    const req = await queryOne<{ name: string; specification: string | null }>(
      'SELECT name, specification FROM requirement_items WHERE id = ?', [r.requirementId])
    const prod = r.productId
      ? await queryOne<{ name: string; sku: string; model: string; unit: string }>(
        'SELECT name, sku, model, unit FROM products WHERE id = ?', [r.productId])
      : null
    let alternatives: unknown[] = []
    try {
      const parsed = JSON.parse(r.alternatives || '[]')
      if (Array.isArray(parsed)) alternatives = parsed
    } catch { alternatives = [] }
    return {
      ...r,
      requirementName: req?.name || '',
      requirementSpec: req?.specification || '',
      productName: prod?.name || '',
      productSku: prod?.sku || '',
      productModel: prod?.model || '',
      unit: prod?.unit || '',
      alternatives,
    }
  }))
}

/** 会话详情带复核结果。 */
export async function getSessionWithResults(id: number) {
  const session = await getSession(id)
  return { ...session, results: await enrichResults(await getResults(id)) }
}

/** 给会话列表补展示字段（供 /matching/sessions 使用）。 */
export async function sessionsWithResults(documentId?: number) {
  const sessions = await listSessions(documentId)
  return Promise.all(sessions.map(async (s) => {
    const results = await enrichResults(await getResults(s.id))
    return {
      ...s,
      results: results.map((r) => ({
        ...r,
        requirement_name: r.requirementName, requirement_spec: r.requirementSpec,
        product_name: r.productName, product_sku: r.productSku,
        product_model: r.productModel, unit: r.unit,
      })),
    }
  }))
}
