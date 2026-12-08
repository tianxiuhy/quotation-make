import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { updateRequirement, deleteRequirement } from '@/lib/services/documents'

type Params = { params: Promise<{ id: string }> }

export async function PUT(req: NextRequest, { params }: Params) {
  return handle(async () => {
    const body = await req.json()
    const mapped: Record<string, unknown> = {}
    if (body.name !== undefined) mapped.name = body.name
    if (body.specification !== undefined) mapped.specification = body.specification
    if (body.quantity !== undefined) mapped.quantity = body.quantity
    if (body.unit !== undefined) mapped.unit = body.unit
    if (body.category_hint !== undefined) mapped.categoryHint = body.category_hint
    if (body.notes !== undefined) mapped.notes = body.notes
    return updateRequirement(Number((await params).id), mapped)
  })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return handle(async () => { deleteRequirement(Number((await params).id)); return { ok: true } })
}
