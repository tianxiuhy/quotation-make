/** 数据库连接：better-sqlite3 + Drizzle，单例复用。 */
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import path from 'node:path'
import fs from 'node:fs'
import * as schema from './schema'

const dataDir = path.join(process.cwd(), 'data')
fs.mkdirSync(dataDir, { recursive: true })

const dbPath = process.env.DATABASE_PATH || path.join(dataDir, 'quotes.db')

const globalForDb = globalThis as unknown as { sqlite?: Database.Database }

export const sqlite = globalForDb.sqlite ?? new Database(dbPath)
if (process.env.NODE_ENV !== 'production') globalForDb.sqlite = sqlite

sqlite.pragma('journal_mode = WAL')
sqlite.pragma('foreign_keys = ON')

export const db = drizzle(sqlite, { schema })

export function initDb() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT DEFAULT '', brand TEXT DEFAULT '', model TEXT DEFAULT '',
      unit TEXT DEFAULT '个', price REAL DEFAULT 0, cost REAL DEFAULT 0,
      description TEXT DEFAULT '', keywords TEXT DEFAULT '', tags TEXT DEFAULT '[]',
      stock INTEGER DEFAULT 0, enabled INTEGER DEFAULT 1, search_text TEXT DEFAULT '',
      created_at TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS tender_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL, original_name TEXT NOT NULL, file_path TEXT NOT NULL,
      file_size INTEGER DEFAULT 0, status TEXT DEFAULT 'uploaded',
      raw_text TEXT DEFAULT '', error_message TEXT DEFAULT '', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS requirement_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL REFERENCES tender_documents(id) ON DELETE CASCADE,
      name TEXT NOT NULL, specification TEXT DEFAULT '', quantity REAL DEFAULT 1,
      unit TEXT DEFAULT '', category_hint TEXT DEFAULT '', notes TEXT DEFAULT '',
      raw_excerpt TEXT DEFAULT '', extra TEXT DEFAULT '{}', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS match_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL REFERENCES tender_documents(id) ON DELETE CASCADE,
      status TEXT DEFAULT 'pending', method TEXT DEFAULT '', item_count INTEGER DEFAULT 0,
      matched_count INTEGER DEFAULT 0, error_message TEXT DEFAULT '', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS match_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES match_sessions(id) ON DELETE CASCADE,
      requirement_id INTEGER NOT NULL REFERENCES requirement_items(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      rank INTEGER DEFAULT 1, confidence REAL DEFAULT 0, match_reason TEXT DEFAULT '',
      matched_quantity REAL DEFAULT 1, unit_price REAL DEFAULT 0, subtotal REAL DEFAULT 0,
      confirmed INTEGER DEFAULT 0, rejected INTEGER DEFAULT 0,
      alternatives TEXT DEFAULT '[]', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_no TEXT NOT NULL UNIQUE, title TEXT DEFAULT '箱包产品报价单', customer_name TEXT DEFAULT '',
      session_id INTEGER, document_id INTEGER, items TEXT DEFAULT '[]',
      subtotal REAL DEFAULT 0, tax_rate REAL DEFAULT 0, tax_amount REAL DEFAULT 0,
      total REAL DEFAULT 0, currency TEXT DEFAULT '¥', valid_until TEXT DEFAULT '',
      notes TEXT DEFAULT '', company TEXT DEFAULT '', contact TEXT DEFAULT '',
      template_name TEXT DEFAULT 'default', pdf_path TEXT DEFAULT '',
      status TEXT DEFAULT 'draft', created_at TEXT, updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
    CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    CREATE INDEX IF NOT EXISTS idx_req_doc ON requirement_items(document_id);
    CREATE INDEX IF NOT EXISTS idx_match_session ON match_results(session_id);
  `)
}

initDb()
