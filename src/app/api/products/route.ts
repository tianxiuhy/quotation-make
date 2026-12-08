import { NextRequest } from 'next/server'
import { handle, ValidationError } from '@/lib/core/errors'
import {
  listProducts, createProduct, bulkImport, importFromRows,
} from '@/lib/services/products'
import { requireAdmin } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return handle(async () => {
    const p = req.nextUrl.searchParams
    return listProducts({
      keyword: p.get('keyword') || '',
      category: p.get('category') || '',
      enabled: p.get('enabled') === null ? undefined : p.get('enabled') === 'true',
      page: Number(p.get('page') || 1),
      pageSize: Number(p.get('page_size') || 20),
    })
  })
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    await requireAdmin()
    const body = await req.json()
    if (Array.isArray(body.products)) return bulkImport(body.products)
    if (!body.sku || !body.name) throw new ValidationError('产品编码和产品名称必填')
    return createProduct(body)
  })
}
