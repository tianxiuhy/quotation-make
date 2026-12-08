import { handle } from '@/lib/core/errors'
import { sessionTotal } from '@/lib/services/matching-service'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => sessionTotal(Number((await params).id)))
}
