/** 报价单模板配置：存 MySQL quote_templates 表，支持多模板。 */
import fs from 'node:fs'
import path from 'node:path'
import { query, queryOne, insert, update, remove, exec } from '../db/index-mysql'
import { config } from '../core/config'
import { ValidationError, NotFoundError, ForbiddenError } from '../core/errors'

export interface ColumnConfig {
  label: string
  width: number
  enabled: boolean
}

export interface CustomColumn {
  key: string
  label: string
  width: number
  enabled: boolean
  source: 'text' | 'field'
  value: string
}

export interface TemplateConfig {
  title: string
  company: string
  contact: string
  show_quote_no: boolean
  show_company: boolean
  meta: {
    customer_name: boolean
    created_date: boolean
    valid_until: boolean
    currency: boolean
  }
  columns: Record<string, ColumnConfig>
  custom_columns: CustomColumn[]
  notes: string
}

export const COLUMN_KEYS = ['no', 'name', 'spec', 'unit', 'qty', 'price', 'subtotal'] as const

export const DEFAULT_CONFIG: TemplateConfig = {
  title: '箱包产品报价单',
  company: '鹏城信息',
  contact: '',
  show_quote_no: true,
  show_company: true,
  meta: { customer_name: true, created_date: true, valid_until: true, currency: true },
  columns: {
    no: { label: '#', width: 4, enabled: true },
    name: { label: '产品名称', width: 26, enabled: true },
    spec: { label: '规格 / 型号', width: 30, enabled: true },
    unit: { label: '单位', width: 6, enabled: true },
    qty: { label: '数量', width: 6, enabled: true },
    price: { label: '单价', width: 14, enabled: true },
    subtotal: { label: '小计', width: 14, enabled: true },
  },
  custom_columns: [],
  notes: '1. 本报价有效期以报价日期为准。\n2. 价格含税情况以双方合同为准。\n3. 具体交付时间按合同约定执行。',
}

export interface TemplateSummary {
  id: number
  title: string
  is_active: boolean
  created_by: number | null
  created_at: string | null
  updated_at: string | null
}

export interface TemplateActor {
  id: number
  role: string
}

const DUP_MESSAGE = '报价单已存在，请重新命名'

/** 管理员可管理全部模板；普通用户只能管理自己创建的模板。 */
async function assertCanManageTemplate(id: number, actor?: TemplateActor): Promise<void> {
  if (!actor) return
  const row = await queryOne<{ createdBy: number | null }>('SELECT created_by FROM quote_templates WHERE id = ?', [id])
  if (!row) throw new NotFoundError(`模板 ID ${id} 不存在`)
  if (actor.role === 'admin') return
  if (Number(row.createdBy || 0) !== Number(actor.id)) {
    throw new ForbiddenError('他人创建的报价单模板只允许使用，不能修改或删除')
  }
}

function normalize(raw: Partial<TemplateConfig> | null | undefined): TemplateConfig {
  return {
    ...DEFAULT_CONFIG,
    ...(raw || {}),
    meta: { ...DEFAULT_CONFIG.meta, ...(raw?.meta || {}) },
    columns: { ...DEFAULT_CONFIG.columns, ...(raw?.columns || {}) },
    custom_columns: Array.isArray(raw?.custom_columns) ? raw!.custom_columns! : [],
  }
}

/** 读取本地 config.json，仅用于首次初始化 MySQL 种子数据。 */
function legacyConfig(): TemplateConfig {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(config.templateDir, 'config.json'), 'utf-8'))
    return normalize(raw as Partial<TemplateConfig>)
  } catch {
    return normalize(DEFAULT_CONFIG)
  }
}

/** 确保库里至少有一个模板（首次部署时从原 config.json 迁入）。 */
async function ensureSeed(): Promise<void> {
  const row = await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM quote_templates')
  if (Number(row?.n || 0) > 0) return
  const seed = legacyConfig()
  await insert('quote_templates', {
    title: seed.title || DEFAULT_CONFIG.title,
    configJson: JSON.stringify(seed),
    html: null,
    isActive: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  })
}

export async function listTemplates(): Promise<TemplateSummary[]> {
  await ensureSeed()
  return query<TemplateSummary>(
    'SELECT id, title, is_active, created_by, created_at, updated_at FROM quote_templates ORDER BY is_active DESC, id ASC',
  )
}

export async function getTemplateById(id: number) {
  await ensureSeed()
  const row = await queryOne<{ id: number; title: string; configJson: string; html: string | null; isActive: boolean; createdBy: number | null }>(
    'SELECT id, title, config_json, html, is_active, created_by FROM quote_templates WHERE id = ?', [id],
  )
  if (!row) throw new NotFoundError(`模板 ID ${id} 不存在`)
  return { ...row, config: normalize(JSON.parse(row.configJson || '{}') as Partial<TemplateConfig>) }
}

/** 取当前激活模板的配置；指定 id 时取对应模板。 */
export async function loadConfig(templateId?: number, title?: string): Promise<TemplateConfig> {
  await ensureSeed()
  let row
  if (templateId) {
    row = await queryOne<{ configJson: string }>('SELECT config_json FROM quote_templates WHERE id = ?', [templateId])
  } else if (title) {
    row = await queryOne<{ configJson: string }>('SELECT config_json FROM quote_templates WHERE title = ?', [title])
    // 报价单绑定的模板被删除/改名时回退到当前激活模板，避免渲染失败
    if (!row) row = await queryOne<{ configJson: string }>('SELECT config_json FROM quote_templates WHERE is_active = 1 ORDER BY id DESC LIMIT 1')
  } else {
    row = await queryOne<{ configJson: string }>('SELECT config_json FROM quote_templates WHERE is_active = 1 ORDER BY id DESC LIMIT 1')
    if (!row) row = await queryOne<{ configJson: string }>('SELECT config_json FROM quote_templates ORDER BY id ASC LIMIT 1')
  }
  if (!row) return normalize(DEFAULT_CONFIG)
  try {
    return normalize(JSON.parse(row.configJson || '{}') as Partial<TemplateConfig>)
  } catch {
    return normalize(DEFAULT_CONFIG)
  }
}

/** 保存配置到指定模板；未指定 id 时写当前激活模板。 */
export async function saveConfig(next: TemplateConfig, templateId?: number, actor?: TemplateActor): Promise<TemplateConfig> {
  await ensureSeed()
  const title = (next.title || '').trim()
  if (!title) throw new ValidationError('报价单标题不能为空')
  let id = templateId
  if (!id) {
    const active = await queryOne<{ id: number }>('SELECT id FROM quote_templates WHERE is_active = 1 ORDER BY id DESC LIMIT 1')
    id = active?.id
  }
  if (!id) throw new NotFoundError('没有可保存的模板')
  await assertCanManageTemplate(id, actor)
  const dup = await queryOne<{ id: number }>('SELECT id FROM quote_templates WHERE title = ? AND id <> ?', [title, id])
  if (dup) throw new ValidationError(DUP_MESSAGE)
  await update('quote_templates', {
    title, configJson: JSON.stringify(next), updatedAt: new Date().toISOString(),
  }, 'id = ?', [id])
  return next
}

/** 新建模板：默认用干净的默认配置；仅当指定 copyFromId 时复制该模板配置（列 key 重新生成）。标题必须唯一。 */
export async function createTemplate(title: string, copyFromId?: number, actor?: TemplateActor): Promise<TemplateSummary> {
  await ensureSeed()
  const name = (title || '').trim()
  if (!name) throw new ValidationError('请输入新的报价单标题')
  const dup = await queryOne<{ id: number }>('SELECT id FROM quote_templates WHERE title = ?', [name])
  if (dup) throw new ValidationError(DUP_MESSAGE)

  let cfg: TemplateConfig
  if (copyFromId) {
    const source = await loadConfig(copyFromId)
    cfg = normalize(source)
    // 复制来的自定义列重新生成 key，避免模板间共享同一标识
    cfg.custom_columns = (cfg.custom_columns || []).map((c) => ({
      ...c, key: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    }))
  } else {
    cfg = normalize(DEFAULT_CONFIG)
  }
  cfg.title = name
  const now = new Date().toISOString()
  const id = await insert('quote_templates', {
    title: name, configJson: JSON.stringify(cfg), html: null,
    isActive: 0, createdBy: actor?.id ?? null, createdAt: now, updatedAt: now,
  })
  const row = await queryOne<TemplateSummary>(
    'SELECT id, title, is_active, created_by, created_at, updated_at FROM quote_templates WHERE id = ?', [id],
  )
  return row as TemplateSummary
}

export async function activateTemplate(id: number, actor?: TemplateActor): Promise<void> {
  await ensureSeed()
  await assertCanManageTemplate(id, actor)
  await exec('UPDATE quote_templates SET is_active = 0')
  await update('quote_templates', { isActive: 1, updatedAt: new Date().toISOString() }, 'id = ?', [id])
}

export async function deleteTemplate(id: number, actor?: TemplateActor): Promise<void> {
  await ensureSeed()
  await assertCanManageTemplate(id, actor)
  const [cnt] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM quote_templates')
  if (Number(cnt?.n || 0) <= 1) throw new ValidationError('至少保留一个报价单模板')
  const row = await queryOne<{ isActive: boolean }>('SELECT is_active FROM quote_templates WHERE id = ?', [id])
  if (!row) throw new NotFoundError(`模板 ID ${id} 不存在`)
  await remove('quote_templates', 'id = ?', [id])
  if (row.isActive) {
    const next = await queryOne<{ id: number }>('SELECT id FROM quote_templates ORDER BY id ASC LIMIT 1')
    if (next) await update('quote_templates', { isActive: 1 }, 'id = ?', [next.id])
  }
}
