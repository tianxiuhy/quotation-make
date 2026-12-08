import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { runMatchingAsync, getSessionWithResults } from '@/lib/services/matching-service'

export const runtime = 'nodejs'
export const maxDuration = 120

export async function POST(req: NextRequest) {
  return handle(async () => {
    const body = await req.json()
    const session = await runMatchingAsync(Number(body.document_id), body.use_llm !== false)
    return getSessionWithResults(session.id)
  })
}
