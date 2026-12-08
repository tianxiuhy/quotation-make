/** Drizzle MySQL schema：与业务表结构一致。 */
import { int, mysqlTable, text, varchar, decimal, boolean, index, uniqueIndex } from 'drizzle-orm/mysql-core'

export const products = mysqlTable('products', {
  id: int('id').autoincrement().primaryKey(),
  sku: varchar('sku', { length: 100 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  category: varchar('category', { length: 100 }).default('').notNull(),
  brand: varchar('brand', { length: 100 }).default('').notNull(),
  model: varchar('model', { length: 255 }).default('').notNull(),
  unit: varchar('unit', { length: 50 }).default('个').notNull(),
  price: decimal('price', { precision: 12, scale: 2 }).default('0').notNull(),
  cost: decimal('cost', { precision: 12, scale: 2 }).default('0').notNull(),
  description: text('description'),
  keywords: text('keywords'),
  tags: text('tags').default('[]').notNull(),
  stock: int('stock').default(0).notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  searchText: text('search_text'),
  createdAt: varchar('created_at', { length: 40 }),
  updatedAt: varchar('updated_at', { length: 40 }),
})

export const documents = mysqlTable('tender_documents', {
  id: int('id').autoincrement().primaryKey(),
  filename: varchar('filename', { length: 255 }).notNull(),
  originalName: varchar('original_name', { length: 255 }).notNull(),
  filePath: varchar('file_path', { length: 500 }).notNull(),
  fileSize: int('file_size').default(0).notNull(),
  status: varchar('status', { length: 50 }).default('uploaded').notNull(),
  rawText: text('raw_text'),
  errorMessage: text('error_message'),
  createdAt: varchar('created_at', { length: 40 }),
})

export const requirements = mysqlTable('requirement_items', {
  id: int('id').autoincrement().primaryKey(),
  documentId: int('document_id').notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  specification: text('specification'),
  quantity: decimal('quantity', { precision: 12, scale: 2 }).default('1').notNull(),
  unit: varchar('unit', { length: 50 }).default('').notNull(),
  categoryHint: varchar('category_hint', { length: 100 }).default('').notNull(),
  notes: text('notes'),
  rawExcerpt: text('raw_excerpt'),
  extra: text('extra').default('{}').notNull(),
  createdAt: varchar('created_at', { length: 40 }),
}, (t) => [index('idx_req_doc').on(t.documentId)])

export const matchSessions = mysqlTable('match_sessions', {
  id: int('id').autoincrement().primaryKey(),
  documentId: int('document_id').notNull(),
  status: varchar('status', { length: 50 }).default('pending').notNull(),
  method: varchar('method', { length: 50 }).default('').notNull(),
  itemCount: int('item_count').default(0).notNull(),
  matchedCount: int('matched_count').default(0).notNull(),
  errorMessage: text('error_message'),
  createdAt: varchar('created_at', { length: 40 }),
})

export const matchResults = mysqlTable('match_results', {
  id: int('id').autoincrement().primaryKey(),
  sessionId: int('session_id').notNull(),
  requirementId: int('requirement_id').notNull(),
  productId: int('product_id'),
  rank: int('rank').default(1).notNull(),
  confidence: decimal('confidence', { precision: 6, scale: 4 }).default('0').notNull(),
  matchReason: text('match_reason'),
  matchedQuantity: decimal('matched_quantity', { precision: 12, scale: 2 }).default('1').notNull(),
  unitPrice: decimal('unit_price', { precision: 12, scale: 2 }).default('0').notNull(),
  subtotal: decimal('subtotal', { precision: 12, scale: 2 }).default('0').notNull(),
  confirmed: boolean('confirmed').default(false).notNull(),
  rejected: boolean('rejected').default(false).notNull(),
  alternatives: text('alternatives').default('[]').notNull(),
  createdAt: varchar('created_at', { length: 40 }),
}, (t) => [index('idx_match_session').on(t.sessionId), index('idx_match_req').on(t.requirementId)])

export const quotes = mysqlTable('quotes', {
  id: int('id').autoincrement().primaryKey(),
  quoteNo: varchar('quote_no', { length: 100 }).notNull().unique(),
  title: varchar('title', { length: 255 }).default('箱包产品报价单').notNull(),
  customerName: varchar('customer_name', { length: 255 }).default('').notNull(),
  sessionId: int('session_id'),
  documentId: int('document_id'),
  items: text('items').default('[]').notNull(),
  subtotal: decimal('subtotal', { precision: 12, scale: 2 }).default('0').notNull(),
  taxRate: decimal('tax_rate', { precision: 6, scale: 4 }).default('0').notNull(),
  taxAmount: decimal('tax_amount', { precision: 12, scale: 2 }).default('0').notNull(),
  total: decimal('total', { precision: 12, scale: 2 }).default('0').notNull(),
  currency: varchar('currency', { length: 20 }).default('¥').notNull(),
  validUntil: varchar('valid_until', { length: 40 }).default('').notNull(),
  notes: text('notes'),
  company: varchar('company', { length: 255 }).default('').notNull(),
  contact: varchar('contact', { length: 100 }).default('').notNull(),
  templateName: varchar('template_name', { length: 100 }).default('default').notNull(),
  pdfPath: varchar('pdf_path', { length: 500 }).default('').notNull(),
  createdBy: int('created_by'),
  status: varchar('status', { length: 50 }).default('draft').notNull(),
  createdAt: varchar('created_at', { length: 40 }),
  updatedAt: varchar('updated_at', { length: 40 }),
})

export const quoteTemplates = mysqlTable('quote_templates', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: 100 }).notNull().unique(),
  configJson: text('config_json').notNull(),
  html: text('html'),
  isActive: boolean('is_active').default(false).notNull(),
  createdBy: int('created_by'),
  createdAt: varchar('created_at', { length: 40 }),
  updatedAt: varchar('updated_at', { length: 40 }),
})

export const quoteUsers = mysqlTable('quote_users', {
  id: int('id').autoincrement().primaryKey(),
  phone: varchar('phone', { length: 20 }).notNull().unique(),
  role: varchar('role', { length: 20 }).default('user').notNull(),
  createdAt: varchar('created_at', { length: 40 }),
  lastLoginAt: varchar('last_login_at', { length: 40 }),
})

export const quoteAuthTokens = mysqlTable('quote_auth_tokens', {
  token: varchar('token', { length: 64 }).primaryKey(),
  userId: int('user_id').notNull(),
  expiresAt: varchar('expires_at', { length: 40 }).notNull(),
  createdAt: varchar('created_at', { length: 40 }),
})

/** DECIMAL 列经数据层转成 number，这里覆盖 Drizzle 默认的 string 推断。 */
export type Product = Omit<typeof products.$inferSelect, 'price' | 'cost'> & { price: number; cost: number }
export type NewProduct = typeof products.$inferInsert
export type DocumentRow = typeof documents.$inferSelect
export type RequirementRow = Omit<typeof requirements.$inferSelect, 'quantity'> & { quantity: number }
export type MatchSessionRow = typeof matchSessions.$inferSelect
export type MatchResultRow = Omit<typeof matchResults.$inferSelect, 'confidence' | 'matchedQuantity' | 'unitPrice' | 'subtotal'> & {
  confidence: number; matchedQuantity: number; unitPrice: number; subtotal: number
}
export type QuoteRow = Omit<typeof quotes.$inferSelect, 'subtotal' | 'taxRate' | 'taxAmount' | 'total'> & {
  subtotal: number; taxRate: number; taxAmount: number; total: number
}
export type QuoteTemplateRow = typeof quoteTemplates.$inferSelect
export type QuoteUserRow = typeof quoteUsers.$inferSelect
export type QuoteAuthTokenRow = typeof quoteAuthTokens.$inferSelect
