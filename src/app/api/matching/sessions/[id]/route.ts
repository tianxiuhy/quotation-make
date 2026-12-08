import { handle } from '@/lib/core/errors'
import { getSessionWithResults } from '@/lib/services/matching-service'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => getSessionWithResults(Number((await params).id)))
}
