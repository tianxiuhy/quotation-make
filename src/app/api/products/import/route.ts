import { NextRequest, NextResponse } from 'next/server'
import { handle, ValidationError } from '@/lib/core/errors'
import { buildTemplate, parseTemplate } from '@/lib/services/excel'
import { importFromRows } from '@/lib/services/products'
import { requireAdmin, requireUser } from '@/lib/services/auth'
import * as XLSX from 'xlsx'

export const dynamic = 'force-dynamic'

/** 下载 Excel 导入模板。 */
export async function GET() {
  try {
    await requireUser()
    const buffer = await buildTemplate()
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent('产品库导入模板.xlsx')}`,
      },
    })
  } catch (err) {
    return NextResponse.json({ error: { code: 'ERROR', message: String(err) } }, { status: 500 })
  }
}

/** 导入产品文件。 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    await requireAdmin()
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) throw new ValidationError('请选择文件')
    const ext = file.name.toLowerCase().split('.').pop()
    const buffer = Buffer.from(await file.arrayBuffer())
    if (ext === 'xlsx' || ext === 'xls') {
      return importFromRows(parseTemplate(buffer))
    }
    if (ext === 'json') {
      return importFromRows(JSON.parse(buffer.toString('utf-8')))
    }
    if (ext === 'csv') {
      const wb = XLSX.read(buffer, { type: 'buffer' })
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
      return importFromRows(rows as Record<string, unknown>[])
    }
    throw new ValidationError('仅支持 .xlsx / .csv / .json 产品文件')
  })
}
