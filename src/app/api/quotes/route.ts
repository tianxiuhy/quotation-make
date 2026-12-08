import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { listQuotes, createQuote } from '@/lib/services/quotes'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return handle(async () => {
    const p = req.nextUrl.searchParams
    return listQuotes({
      page: Number(p.get('page') || 1), pageSize: Number(p.get('page_size') || 20),
      keyword: p.get('keyword') || '',
    })
  })
}

export async function POST(req: NextRequest) {
  return handle(async () => createQuote(await req.json()))
}
