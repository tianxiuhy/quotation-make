import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { getResults, enrichResults } from '@/lib/services/matching-service'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => enrichResults(await getResults(
    Number((await params).id),
    req.nextUrl.searchParams.get('only_confirmed') === 'true',
  )))
}
