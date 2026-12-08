/** Drizzle schema：与现有 SQLite 数据结构一致，便于数据迁移。 */
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const products = sqliteTable('products', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').default('').notNull(),
  brand: text('brand').default('').notNull(),
  model: text('model').default('').notNull(),
  unit: text('unit').default('个').notNull(),
  price: real('price').default(0).notNull(),
  cost: real('cost').default(0).notNull(),
  description: text('description').default('').notNull(),
  keywords: text('keywords').default('').notNull(),
  tags: text('tags').default('[]').notNull(),
  stock: integer('stock').default(0).notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).default(true).notNull(),
  searchText: text('search_text').default('').notNull(),
  createdAt: text('created_at'),
  updatedAt: text('updated_at'),
})

export const documents = sqliteTable('tender_documents', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  filename: text('filename').notNull(),
  originalName: text('original_name').notNull(),
  filePath: text('file_path').notNull(),
  fileSize: integer('file_size').default(0).notNull(),
  status: text('status').default('uploaded').notNull(),
  rawText: text('raw_text').default('').notNull(),
  errorMessage: text('error_message').default('').notNull(),
  createdAt: text('created_at'),
})

export const requirements = sqliteTable('requirement_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  documentId: integer('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  specification: text('specification').default('').notNull(),
  quantity: real('quantity').default(1).notNull(),
  unit: text('unit').default('').notNull(),
  categoryHint: text('category_hint').default('').notNull(),
  notes: text('notes').default('').notNull(),
  rawExcerpt: text('raw_excerpt').default('').notNull(),
  extra: text('extra').default('{}').notNull(),
  createdAt: text('created_at'),
})

export const matchSessions = sqliteTable('match_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  documentId: integer('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  status: text('status').default('pending').notNull(),
  method: text('method').default('').notNull(),
  itemCount: integer('item_count').default(0).notNull(),
  matchedCount: integer('matched_count').default(0).notNull(),
  errorMessage: text('error_message').default('').notNull(),
  createdAt: text('created_at'),
})

export const matchResults = sqliteTable('match_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: integer('session_id').notNull().references(() => matchSessions.id, { onDelete: 'cascade' }),
  requirementId: integer('requirement_id').notNull().references(() => requirements.id, { onDelete: 'cascade' }),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  rank: integer('rank').default(1).notNull(),
  confidence: real('confidence').default(0).notNull(),
  matchReason: text('match_reason').default('').notNull(),
  matchedQuantity: real('matched_quantity').default(1).notNull(),
  unitPrice: real('unit_price').default(0).notNull(),
  subtotal: real('subtotal').default(0).notNull(),
  confirmed: integer('confirmed', { mode: 'boolean' }).default(false).notNull(),
  rejected: integer('rejected', { mode: 'boolean' }).default(false).notNull(),
  alternatives: text('alternatives').default('[]').notNull(),
  createdAt: text('created_at'),
})

export const quotes = sqliteTable('quotes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  quoteNo: text('quote_no').notNull().unique(),
  title: text('title').default('箱包产品报价单').notNull(),
  customerName: text('customer_name').default('').notNull(),
  sessionId: integer('session_id'),
  documentId: integer('document_id'),
  items: text('items').default('[]').notNull(),
  subtotal: real('subtotal').default(0).notNull(),
  taxRate: real('tax_rate').default(0).notNull(),
  taxAmount: real('tax_amount').default(0).notNull(),
  total: real('total').default(0).notNull(),
  currency: text('currency').default('¥').notNull(),
  validUntil: text('valid_until').default('').notNull(),
  notes: text('notes').default('').notNull(),
  company: text('company').default('').notNull(),
  contact: text('contact').default('').notNull(),
  templateName: text('template_name').default('default').notNull(),
  pdfPath: text('pdf_path').default('').notNull(),
  status: text('status').default('draft').notNull(),
  createdAt: text('created_at'),
  updatedAt: text('updated_at'),
})

export type Product = typeof products.$inferSelect
export type NewProduct = typeof products.$inferInsert
export type DocumentRow = typeof documents.$inferSelect
export type RequirementRow = typeof requirements.$inferSelect
export type MatchSessionRow = typeof matchSessions.$inferSelect
export type MatchResultRow = typeof matchResults.$inferSelect
export type QuoteRow = typeof quotes.$inferSelect
