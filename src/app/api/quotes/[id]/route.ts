import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { assertQuoteAccess, updateQuote, deleteQuote } from '@/lib/services/quotes'
import { requireUser } from '@/lib/services/auth'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  return handle(async () => assertQuoteAccess(Number((await params).id), await requireUser()))
}

export async function PUT(req: NextRequest, { params }: Params) {
  return handle(async () => {
    await assertQuoteAccess(Number((await params).id), await requireUser())
    return updateQuote(Number((await params).id), await req.json())
  })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return handle(async () => {
    await assertQuoteAccess(Number((await params).id), await requireUser())
    deleteQuote(Number((await params).id))
    return { ok: true }
  })
}
