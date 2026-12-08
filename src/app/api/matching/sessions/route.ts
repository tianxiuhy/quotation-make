import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { sessionsWithResults } from '@/lib/services/matching-service'

export async function GET(req: NextRequest) {
  return handle(async () => {
    const docId = req.nextUrl.searchParams.get('document_id')
    return sessionsWithResults(docId ? Number(docId) : undefined)
  })
}
