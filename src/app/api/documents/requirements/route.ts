import { NextRequest } from 'next/server'
import { handle, ValidationError } from '@/lib/core/errors'
import { createRequirement } from '@/lib/services/documents'

export async function POST(req: NextRequest) {
  return handle(async () => {
    const body = await req.json()
    if (!body.document_id || !body.name) throw new ValidationError('文档 ID 和产品名称必填')
    return createRequirement({
      documentId: body.document_id, name: body.name,
      specification: body.specification, quantity: body.quantity, unit: body.unit,
      categoryHint: body.category_hint, notes: body.notes, rawExcerpt: body.raw_excerpt,
    })
  })
}
