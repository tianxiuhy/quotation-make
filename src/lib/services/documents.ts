/** 招标材料服务层（MySQL）。 */
import { query, queryOne, insert, update, remove } from '../db/index-mysql'
import type { DocumentRow, RequirementRow } from '../db/schema-mysql'
import crypto from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs/promises'
import { config } from '../core/config'
import { NotFoundError, FileTypeError, FileTooLargeError } from '../core/errors'
import { parseFile } from '../parsers/document'
import { extractRequirements, type RequirementDraft } from './extraction'

const SUPPORTED = new Set(['.pdf', '.docx', '.xlsx', '.xls', '.txt', '.md', '.csv'])
const DOC_COLS = 'id, filename, original_name, file_path, file_size, status, raw_text, error_message, created_at'
const REQ_COLS = 'id, document_id, name, specification, quantity, unit, category_hint, notes, raw_excerpt, extra, created_at'

export async function uploadDocument(filename: string, buffer: Buffer): Promise<DocumentRow> {
  const ext = path.extname(filename).toLowerCase()
  if (!SUPPORTED.has(ext)) throw new FileTypeError(`不支持的文件类型 ${ext}`)
  if (buffer.length > config.maxUploadMB * 1024 * 1024) throw new FileTooLargeError(`文件超过 ${config.maxUploadMB}MB 限制`)
  const safeName = `${crypto.randomBytes(16).toString('hex')}${ext}`
  await fs.mkdir(config.uploadDir, { recursive: true })
  const filePath = path.join(config.uploadDir, safeName)
  await fs.writeFile(filePath, buffer)
  const id = await insert('tender_documents', {
    filename: safeName, originalName: filename, filePath, fileSize: buffer.length,
    status: 'uploaded', rawText: '', errorMessage: '', createdAt: new Date().toISOString(),
  })
  return getDocument(id)
}

export async function listDocuments(): Promise<DocumentRow[]> {
  return query<DocumentRow>(`SELECT ${DOC_COLS} FROM tender_documents ORDER BY id DESC`)
}

export async function getDocument(id: number): Promise<DocumentRow> {
  const doc = await queryOne<DocumentRow>(`SELECT ${DOC_COLS} FROM tender_documents WHERE id = ?`, [id])
  if (!doc) throw new NotFoundError(`招标材料 ID ${id} 不存在`)
  return doc
}

export async function parseDocument(id: number): Promise<DocumentRow> {
  const doc = await getDocument(id)
  try {
    const rawText = await parseFile(doc.filePath)
    await update('tender_documents', { rawText, status: 'parsed', errorMessage: '' }, 'id = ?', [id])
  } catch (err) {
    await update('tender_documents', {
      status: 'failed', errorMessage: err instanceof Error ? err.message : String(err),
    }, 'id = ?', [id])
  }
  return getDocument(id)
}

export async function extractDocument(id: number) {
  let doc = await getDocument(id)
  if (!doc.rawText) doc = await parseDocument(id)
  if (!doc.rawText) {
    return { document_id: id, status: doc.status, item_count: 0, message: doc.errorMessage || '未能提取到文本', items: [], method: '' }
  }
  const { items, method } = await extractRequirements(doc.rawText)
  await remove('requirement_items', 'document_id = ?', [id])
  for (const draft of items) {
    if (!draft.name) continue
    await insert('requirement_items', {
      documentId: id, name: draft.name, specification: draft.specification ?? '',
      quantity: draft.quantity ?? 1, unit: draft.unit ?? '', categoryHint: draft.category_hint ?? '',
      notes: draft.notes ?? '', rawExcerpt: draft.raw_excerpt ?? '',
      extra: JSON.stringify({ method }), createdAt: new Date().toISOString(),
    })
  }
  await update('tender_documents', { status: 'extracted', errorMessage: '' }, 'id = ?', [id])
  const created = await listRequirements(id)
  return { document_id: id, status: 'extracted', item_count: created.length, items: created, method }
}

export async function listRequirements(documentId: number): Promise<RequirementRow[]> {
  return query<RequirementRow>(`SELECT ${REQ_COLS} FROM requirement_items WHERE document_id = ? ORDER BY id ASC`, [documentId])
}

export async function createRequirement(data: Partial<RequirementRow> & { documentId: number; name: string }): Promise<RequirementRow> {
  await getDocument(data.documentId)
  const id = await insert('requirement_items', {
    documentId: data.documentId, name: data.name, specification: data.specification ?? '',
    quantity: data.quantity ?? 1, unit: data.unit ?? '', categoryHint: data.categoryHint ?? '',
    notes: data.notes ?? '', rawExcerpt: data.rawExcerpt ?? '', extra: '{}', createdAt: new Date().toISOString(),
  })
  const row = await queryOne<RequirementRow>(`SELECT ${REQ_COLS} FROM requirement_items WHERE id = ?`, [id])
  return row as RequirementRow
}

export async function updateRequirement(id: number, data: Partial<RequirementRow>): Promise<RequirementRow> {
  const found = await queryOne<RequirementRow>(`SELECT ${REQ_COLS} FROM requirement_items WHERE id = ?`, [id])
  if (!found) throw new NotFoundError(`需求项 ID ${id} 不存在`)
  const map: Record<string, string> = {
    name: 'name', specification: 'specification', quantity: 'quantity', unit: 'unit',
    categoryHint: 'category_hint', notes: 'notes', rawExcerpt: 'raw_excerpt',
  }
  const values: Record<string, unknown> = {}
  for (const [key, col] of Object.entries(map)) {
    if (data[key as keyof RequirementRow] !== undefined) values[col] = data[key as keyof RequirementRow]
  }
  if (Object.keys(values).length) await update('requirement_items', values, 'id = ?', [id])
  const row = await queryOne<RequirementRow>(`SELECT ${REQ_COLS} FROM requirement_items WHERE id = ?`, [id])
  return row as RequirementRow
}

export async function deleteRequirement(id: number): Promise<void> {
  await remove('requirement_items', 'id = ?', [id])
}

export async function deleteDocument(id: number): Promise<void> {
  const doc = await getDocument(id)
  fs.unlink(doc.filePath).catch(() => {})
  await remove('requirement_items', 'document_id = ?', [id])
  await remove('tender_documents', 'id = ?', [id])
}
