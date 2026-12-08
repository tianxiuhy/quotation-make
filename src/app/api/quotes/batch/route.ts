import { NextRequest } from 'next/server'
import { handle, ValidationError } from '@/lib/core/errors'
import { deleteQuotes } from '@/lib/services/quotes'
import { requireUser } from '@/lib/services/auth'

/** 批量删除报价单：body { ids: number[] }。 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const body = await req.json() as { ids?: number[] }
    if (!Array.isArray(body.ids)) throw new ValidationError('缺少要删除的报价单 ID 列表')
    const deleted = await deleteQuotes(body.ids.map(Number), await requireUser())
    return { deleted }
  })
}
