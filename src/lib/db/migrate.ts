/** 从旧版 Python 系统的 SQLite 迁移数据到 Next.js 版本。 */
import Database from 'better-sqlite3'
import path from 'node:path'
import fs from 'node:fs'
import { sqlite } from './index'

const OLD_DB = process.env.OLD_DB_PATH || path.join(process.cwd(), '..', 'backend', 'storage', 'quotes.db')

async function main() {
  if (!fs.existsSync(OLD_DB)) {
    console.log(`旧数据库不存在: ${OLD_DB}，跳过迁移`)
    return
  }
  const old = new Database(OLD_DB, { readonly: true })
  const tables = ['products', 'tender_documents', 'requirement_items', 'match_sessions', 'match_results', 'quotes']
  let total = 0

  for (const table of tables) {
    const rows = old.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[]
    if (!rows.length) continue
    const columns = Object.keys(rows[0])
    const placeholders = columns.map(() => '?').join(',')
    const insert = sqlite.prepare(
      `INSERT OR REPLACE INTO ${table} (${columns.join(',')}) VALUES (${placeholders})`
    )
    const transaction = sqlite.transaction((items: Record<string, unknown>[]) => {
      for (const row of items) {
        insert.run(...columns.map((c) => {
          const v = row[c]
          if (typeof v === 'object' && v !== null) return JSON.stringify(v)
          return v ?? null
        }))
      }
    })
    transaction(rows)
    total += rows.length
    console.log(`  迁移 ${table}: ${rows.length} 条`)
  }
  old.close()
  console.log(`数据迁移完成，共 ${total} 条`)
}

main().catch((err) => {
  console.error('迁移失败:', err)
  process.exit(1)
})
