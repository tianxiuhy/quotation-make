/** HTML 模板 → PDF：Handlebars 渲染 + Chrome headless；不可用时降级到 pdfkit 内置排版。 */
import Handlebars from 'handlebars'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { config } from '../core/config'
import type { QuotePdfContext } from './pdf'
import { renderQuotePdf } from './pdf'
import { loadConfig } from './template-config'

Handlebars.registerHelper('money', (n: unknown, currency: string) =>
  `${currency}${Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
Handlebars.registerHelper('inc', (n: number) => Number(n) + 1)

function findChrome(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean) as string[]
  return candidates.find((p) => fs.existsSync(p)) || null
}

function templatePath(name?: string): string {
  const raw = (!name || name === 'default' ? 'default' : name).replace(/\.html$/, '')
  if (raw.includes('/') || raw.includes('\\') || raw.includes('..')) throw new Error('无效的模板名称')
  const filePath = path.join(config.templateDir, `${raw}.html`)
  if (!fs.existsSync(filePath)) throw new Error(`模板 ${raw}.html 不存在`)
  return filePath
}


/** 报价单字段取值表，供自定义列引用。 */
const QUOTE_FIELDS: Record<string, keyof QuotePdfContext> = {
  quote_no: 'quote_no', title: 'title', customer_name: 'customer_name',
  company: 'company', contact: 'contact', created_date: 'created_date',
  valid_until: 'valid_until', currency: 'currency', subtotal: 'subtotal',
  tax_amount: 'tax_amount', total: 'total', notes: 'notes',
}

/** 把配置里的自定义列加工成模板可直接遍历的数据。 */
function decorate(ctx: QuotePdfContext, cfg: Record<string, unknown>) {
  const custom = Array.isArray(cfg.custom_columns)
    ? (cfg.custom_columns as Record<string, unknown>[]).filter((c) => c.enabled)
    : []
  const columns = custom.map((c) => ({
    key: String(c.key || ''),
    label: String(c.label || ''),
    width: Number(c.width || 10),
  }))
  const items = (ctx.items || []).map((item) => {
    const custom_cells: Record<string, string> = {}
    for (const col of custom) {
      if (col.source === 'field') {
        const field = QUOTE_FIELDS[String(col.value || '')]
        custom_cells[String(col.key)] = field ? String((ctx as unknown as Record<string, unknown>)[field] ?? '') : ''
      } else {
        custom_cells[String(col.key)] = String(col.value ?? '')
      }
    }
    return { ...item, custom_cells }
  })
  return { ...ctx, items, custom_columns: columns, cfg }
}

/** 用指定模板渲染 HTML：皮肤统一用 default.html，配置按模板标题取（找不到回退激活模板）。 */
export async function renderTemplateHtml(ctx: QuotePdfContext, templateName?: string): Promise<string> {
  const safeName = templateName && templateName !== 'default' ? templateName : undefined
  const source = fs.readFileSync(templatePath('default'), 'utf-8')
  const cfg = safeName ? await loadConfig(undefined, safeName) : await loadConfig()
  return Handlebars.compile(source)(decorate(ctx, cfg as unknown as Record<string, unknown>))
}

/** 用最新报价单数据 + 当前模板配置渲染 HTML，供编辑页实时预览。 */
export async function renderPreviewHtml(
  ctx: QuotePdfContext, source?: string, cfgOverride?: Record<string, unknown>,
): Promise<string> {
  const html = source || fs.readFileSync(templatePath('default'), 'utf-8')
  const cfg = cfgOverride || await loadConfig()
  return Handlebars.compile(html)(decorate(ctx, cfg as Record<string, unknown>))
}

function htmlToPdf(html: string, outputPath: string): boolean {
  const chrome = findChrome()
  if (!chrome) return false
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  const tmpHtml = path.join(config.exportDir, `.render-${Date.now()}-${Math.random().toString(36).slice(2)}.html`)
  fs.writeFileSync(tmpHtml, html, 'utf-8')
  try {
    const url = 'file://' + tmpHtml.replace(/ /g, '%20')
    const result = spawnSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
      '--disable-dev-shm-usage', '--no-pdf-header-footer',
      `--print-to-pdf=${outputPath}`, url,
    ], { timeout: 60000, stdio: 'ignore' })
    return result.status === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000
  } catch {
    return false
  } finally {
    try { fs.unlinkSync(tmpHtml) } catch { /* ignore */ }
  }
}

/** 优先模板渲染；模板缺失或 Chrome 不可用时降级到内置 pdfkit 排版。 */
export async function renderQuoteFromTemplate(
  ctx: QuotePdfContext, outputPath: string, templateName?: string,
): Promise<void> {
  try {
    if (htmlToPdf(await renderTemplateHtml(ctx, templateName), outputPath)) return
  } catch {
    // 降级
  }
  await renderQuotePdf(ctx, outputPath)
}
