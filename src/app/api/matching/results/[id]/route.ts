import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { updateResult, enrichResults } from '@/lib/services/matching-service'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const body = await req.json()
    const mapped: Record<string, unknown> = {}
    if (body.product_id !== undefined) mapped.productId = body.product_id
    if (body.matched_quantity !== undefined) mapped.matchedQuantity = body.matched_quantity
    if (body.unit_price !== undefined) mapped.unitPrice = body.unit_price
    if (body.confirmed !== undefined) mapped.confirmed = body.confirmed
    if (body.rejected !== undefined) mapped.rejected = body.rejected
    const updated = await updateResult(Number((await params).id), mapped)
    return (await enrichResults([updated]))[0]
  })
}
