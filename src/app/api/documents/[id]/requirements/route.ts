import { handle } from '@/lib/core/errors'
import { listRequirements } from '@/lib/services/documents'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => listRequirements(Number((await params).id)))
}
