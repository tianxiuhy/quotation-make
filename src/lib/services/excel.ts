/** Excel 导入模板生成与解析（exceljs）。 */
import ExcelJS from 'exceljs'
import * as XLSX from 'xlsx'
import { ValidationError } from '../core/errors'

const COLUMNS = [
  { field: 'sku', header: '产品编码 *', required: true, example: 'SKU-0001', width: 18, desc: '必填且唯一，重复会更新已有产品' },
  { field: 'name', header: '产品名称 *', required: true, example: '示例产品', width: 28, desc: '必填' },
  { field: 'category', header: '分类', required: false, example: '计算机设备', width: 16, desc: '' },
  { field: 'brand', header: '品牌', required: false, example: '', width: 14, desc: '' },
  { field: 'model', header: '型号规格', required: false, example: '', width: 24, desc: '' },
  { field: 'unit', header: '单位', required: false, example: '个', width: 10, desc: '个/台/套/项/年 等' },
  { field: 'price', header: '单价', required: false, example: 0, width: 12, desc: '数字，单位元' },
  { field: 'cost', header: '成本价', required: false, example: 0, width: 12, desc: '数字，单位元' },
  { field: 'stock', header: '库存', required: false, example: 0, width: 10, desc: '整数' },
  { field: 'keywords', header: '检索关键词', required: false, example: '关键词1,关键词2', width: 32, desc: '英文逗号分隔，用于智能匹配' },
  { field: 'tags', header: '标签', required: false, example: '标签1,标签2', width: 20, desc: '英文逗号分隔' },
  { field: 'description', header: '产品描述', required: false, example: '', width: 40, desc: '技术参数，用于智能匹配' },
  { field: 'enabled', header: '启用', required: false, example: '是', width: 10, desc: '是/否，留空默认启用' },
]

const HEADER_TO_FIELD: Record<string, string> = {}
for (const col of COLUMNS) {
  HEADER_TO_FIELD[col.header] = col.field
  HEADER_TO_FIELD[col.header.replace(' *', '')] = col.field
}

export async function buildTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('产品导入')
  ws.mergeCells(1, 1, 1, COLUMNS.length)
  const title = ws.getCell(1, 1)
  title.value = '产品库批量导入模板'
  title.font = { name: '微软雅黑', size: 14, bold: true, color: { argb: 'FF1F4E79' } }
  ws.getRow(1).height = 26

  ws.mergeCells(2, 1, 2, COLUMNS.length)
  const note = ws.getCell(2, 1)
  note.value = '填写说明：带 * 为必填项；产品编码唯一，重复将覆盖更新；关键词/描述填写越完整，智能匹配越准确。请勿修改表头行。'
  note.font = { name: '微软雅黑', size: 9, italic: true, color: { argb: 'FF666666' } }
  ws.getRow(2).height = 22

  const headerRow = ws.getRow(3)
  COLUMNS.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1)
    cell.value = col.header
    cell.font = { name: '微软雅黑', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col.required ? 'FFC00000' : 'FF1F4E79' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    ws.getColumn(i + 1).width = col.width
  })
  headerRow.height = 22

  const sampleRow = ws.getRow(4)
  const sample: Record<string, unknown> = {
    sku: 'DEMO-0001', name: '示例：商务办公笔记本', category: '计算机设备', brand: '示例品牌',
    model: 'Pro 14 i7/32G/1T', unit: '台', price: 8999, cost: 7600, stock: 100,
    keywords: '笔记本,电脑,办公,商务', tags: '热销,办公终端',
    description: '14英寸商务轻薄本，i7处理器，32G内存，1T固态硬盘', enabled: '是',
  }
  COLUMNS.forEach((col, i) => {
    const cell = sampleRow.getCell(i + 1)
    cell.value = sample[col.field] as ExcelJS.CellValue
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF1F8' } }
  })
  sampleRow.height = 20

  for (let r = 5; r <= 24; r++) ws.getRow(r).height = 18

  const enabledCol = COLUMNS.findIndex((c) => c.field === 'enabled') + 1
  const letter = ws.getColumn(enabledCol).letter
  // exceljs 4.x 的类型定义未暴露 dataValidations，但运行时可用
  ;(ws as unknown as { dataValidations: { add: (range: string, opts: unknown) => void } })
    .dataValidations.add(`${letter}4:${letter}200`, {
      type: 'list', allowBlank: true, formulae: ['"是,否"'],
    })

  ws.views = [{ state: 'frozen', ySplit: 3 }]
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 24, column: COLUMNS.length } }

  const help = wb.addWorksheet('填写说明')
  help.addRow(['字段', '说明', '示例'])
  help.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  help.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }
  for (const col of COLUMNS) help.addRow([col.header, col.desc || (col.required ? '必填' : '选填'), String(col.example)])
  help.getColumn(1).width = 18
  help.getColumn(2).width = 56
  help.getColumn(3).width = 28

  const buffer = await wb.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

export function parseTemplate(raw: Buffer): Record<string, unknown>[] {
  const wb = XLSX.read(raw, { type: 'buffer' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  if (!ws) throw new ValidationError('Excel 文件为空')
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' })

  let headerIdx = -1
  let headerMap: Record<number, string> = {}
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const mapping: Record<number, string> = {}
    rows[i].forEach((value, colIdx) => {
      const key = String(value ?? '').trim()
      if (HEADER_TO_FIELD[key]) mapping[colIdx] = HEADER_TO_FIELD[key]
    })
    if (Object.values(mapping).includes('sku') && Object.values(mapping).includes('name')) {
      headerIdx = i
      headerMap = mapping
      break
    }
  }
  if (headerIdx < 0) throw new ValidationError('未找到表头行，请使用系统提供的模板，确保包含「产品编码」「产品名称」列')

  const result: Record<string, unknown>[] = []
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i]
    const item: Record<string, unknown> = {}
    for (const [colIdxStr, field] of Object.entries(headerMap)) {
      const colIdx = Number(colIdxStr)
      const value = row[colIdx]
      if (value !== undefined && value !== null && String(value).trim()) item[field] = value
    }
    const sku = String(item.sku || '').trim()
    if (!sku || !item.name) continue
    if (sku.toUpperCase() === 'DEMO-0001' || sku.startsWith('示例')) continue
    result.push(item)
  }
  return result
}
