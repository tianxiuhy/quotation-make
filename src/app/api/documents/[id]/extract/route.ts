import { handle } from '@/lib/core/errors'
import { extractDocument } from '@/lib/services/documents'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => extractDocument(Number((await params).id)))
}
