import { handle } from '@/lib/core/errors'
import { parseDocument } from '@/lib/services/documents'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => parseDocument(Number((await params).id)))
}
