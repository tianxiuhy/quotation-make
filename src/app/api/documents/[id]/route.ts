import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { getDocument, deleteDocument } from '@/lib/services/documents'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  return handle(async () => getDocument(Number((await params).id)))
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return handle(async () => { deleteDocument(Number((await params).id)); return { ok: true } })
}
