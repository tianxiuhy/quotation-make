import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { getProduct, updateProduct, deleteProduct } from '@/lib/services/products'
import { requireAdmin } from '@/lib/services/auth'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  return handle(async () => getProduct(Number((await params).id)))
}

export async function PUT(req: NextRequest, { params }: Params) {
  return handle(async () => {
    await requireAdmin()
    return updateProduct(Number((await params).id), await req.json())
  })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return handle(async () => {
    await requireAdmin()
    deleteProduct(Number((await params).id))
    return { ok: true }
  })
}
