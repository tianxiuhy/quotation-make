import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { getQuote, updateQuote, deleteQuote } from '@/lib/services/quotes'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  return handle(async () => getQuote(Number((await params).id)))
}

export async function PUT(req: NextRequest, { params }: Params) {
  return handle(async () => updateQuote(Number((await params).id), await req.json()))
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return handle(async () => { deleteQuote(Number((await params).id)); return { ok: true } })
}
