/** PDF 渲染：pdfkit + 内置中文字体子集，纯 Node 实现，无浏览器依赖。 */
import PDFDocument from 'pdfkit'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '../core/config'

export interface QuotePdfContext {
  quote_no: string
  title: string
  customer_name: string
  company: string
  contact: string
  items: {
    name: string; specification?: string; model?: string; sku?: string
    unit: string; quantity: number; unit_price: number; subtotal: number
    spec_display?: string
  }[]
  subtotal: number
  tax_rate: number
  tax_percent?: number
  tax_amount: number
  total: number
  currency: string
  valid_until: string
  notes: string
  created_date: string
  template_name?: string
}

function findFont(): string {
  // 完整字体优先：子集字体若漏掉 ASCII/¥ 等字符，会导致金额与编号在 PDF 中消失。
  const candidates = [
    path.join(process.cwd(), 'public', 'fonts', 'ArialUnicode.ttf'),
    path.join(process.cwd(), 'public', 'fonts', 'ArialUnicode-subset.ttf'),
  ]
  for (const p of candidates) if (fs.existsSync(p)) return p
  throw new Error('未找到中文字体文件')
}

const money = (n: number, currency: string) => `${currency}${Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function renderQuotePdf(ctx: QuotePdfContext, outputPath: string): Promise<void> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  const doc = new PDFDocument({ size: 'A4', margin: 45, bufferPages: true })
  const stream = fs.createWriteStream(outputPath)
  return new Promise<void>((resolve, reject) => {
    stream.on('finish', resolve)
    stream.on('error', reject)
    doc.on('error', reject)
    doc.pipe(stream)
  doc.registerFont('CJK', findFont())

  const primary = '#1F4E79'
  const gray = '#666666'
  const light = '#F4F7FA'
  const width = doc.page.width - 90

  // 标题区
  doc.font('CJK').fontSize(20).fillColor(primary).text(ctx.title || '箱包产品报价单')
  doc.fontSize(9).fillColor(gray).text(`QUOTATION · ${ctx.quote_no}`)
  doc.moveDown(0.5)
  doc.fontSize(10).fillColor(primary).text(`${ctx.company || '鹏城信息'}　　${ctx.contact || ''}`, { align: 'right' })
  doc.moveTo(45, doc.y + 6).lineTo(45 + width, doc.y + 6).lineWidth(1.2).strokeColor(primary).stroke()
  doc.moveDown(1)

  // 元信息
  const metaY = doc.y
  doc.roundedRect(45, metaY, width, 42, 4).fillAndStroke(light, '#DDE3EA')
  doc.fontSize(9).fillColor('#1a1a1a')
  doc.text(`客户名称：${ctx.customer_name || '—'}`, 58, metaY + 9)
  doc.text(`报价日期：${ctx.created_date}`, 58, metaY + 24)
  doc.text(`有效期至：${ctx.valid_until || '—'}`, 320, metaY + 9)
  doc.text(`币种：${ctx.currency}`, 320, metaY + 24)
  doc.y = metaY + 52

  // 表格
  const columns = [
    { label: '#', w: 22, key: 'no' },
    { label: '产品名称', w: 130, key: 'name' },
    { label: '规格 / 型号', w: 130, key: 'spec' },
    { label: '单位', w: 32, key: 'unit' },
    { label: '数量', w: 40, key: 'qty' },
    { label: '单价', w: 62, key: 'price' },
    { label: '小计', w: 62, key: 'subtotal' },
  ]
  const tableX = 45
  let y = doc.y

  function drawTableHeader() {
    doc.rect(tableX, y, width, 24).fill(primary)
    doc.font('CJK').fontSize(9).fillColor('#ffffff')
    let x = tableX + 4
    for (const col of columns) {
      doc.text(col.label, x, y + 7, { width: col.w - 6, align: col.key === 'qty' || col.key === 'price' || col.key === 'subtotal' ? 'right' : 'left' })
      x += col.w
    }
    y += 24
  }
  drawTableHeader()

  const rows = ctx.items || []
  if (!rows.length) {
    doc.font('CJK').fontSize(10).fillColor(gray).text('暂无报价明细', tableX + 4, y + 10, { width, align: 'center' })
    y += 30
  }

  for (let i = 0; i < rows.length; i++) {
    const item = rows[i]
    if (y > doc.page.height - 120) {
      doc.addPage()
      y = 45
      drawTableHeader()
    }
    const spec = [item.specification, item.model ? `型号：${item.model}` : ''].filter(Boolean).join('\n')
    const cells: Record<string, string> = {
      no: String(i + 1),
      name: item.name + (item.sku ? `\n编码：${item.sku}` : ''),
      spec: spec || '—',
      unit: item.unit || '',
      qty: String(item.quantity),
      price: money(item.unit_price, ctx.currency),
      subtotal: money(item.subtotal, ctx.currency),
    }
    const lineCount = Math.max(cells.name.split('\n').length, cells.spec.split('\n').length)
    const rowH = Math.max(28, lineCount * 13 + 8)
    if (i % 2 === 1) doc.rect(tableX, y, width, rowH).fill('#FAFBFC')
    doc.font('CJK').fontSize(8).fillColor('#1a1a1a')
    let x = tableX + 4
    for (const col of columns) {
      doc.save()
      doc.rect(x, y + 2, col.w - 4, rowH - 4).clip()
      doc.text(cells[col.key], x + 1, y + 6, {
        width: col.w - 6,
        align: ['qty', 'price', 'subtotal'].includes(col.key) ? 'right' : 'left',
        lineBreak: false,
        ellipsis: true,
        height: rowH - 8,
      })
      doc.restore()
      x += col.w
    }
    doc.moveTo(tableX, y + rowH).lineTo(tableX + width, y + rowH).lineWidth(0.4).strokeColor('#DDE3EA').stroke()
    y += rowH
  }

  // 合计区
  y += 16
  const totalsX = tableX + width - 200
  doc.font('CJK').fontSize(9).fillColor(gray)
  doc.text('小计', totalsX, y, { width: 120, align: 'right' })
  doc.text(money(ctx.subtotal, ctx.currency), totalsX + 120, y, { width: 78, align: 'right' })
  doc.text(`税额（税率 ${Math.round((ctx.tax_rate || 0) * 100)}%）`, totalsX, y + 16, { width: 120, align: 'right' })
  doc.text(money(ctx.tax_amount, ctx.currency), totalsX + 120, y + 16, { width: 78, align: 'right' })
  doc.moveTo(totalsX, y + 34).lineTo(totalsX + 198, y + 34).lineWidth(1.2).strokeColor(primary).stroke()
  doc.fontSize(12).fillColor(primary)
  doc.text('合计', totalsX, y + 42, { width: 120, align: 'right' })
  doc.text(money(ctx.total, ctx.currency), totalsX + 120, y + 42, { width: 78, align: 'right' })

  // 备注
  let noteY = y + 76
  if (noteY > doc.page.height - 100) { doc.addPage(); noteY = 45 }
  doc.font('CJK').fontSize(11).fillColor(primary).text('备注与条款', 45, noteY)
  noteY += 20
  const notes = ctx.notes || '1. 本报价有效期以报价日期为准。\n2. 价格含税情况以双方合同为准。\n3. 具体交付时间按合同约定执行。'
  doc.fontSize(9).fillColor('#444444').text(notes, 45, noteY, { width })

    doc.end()
  })
}
