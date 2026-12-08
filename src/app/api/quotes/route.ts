import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { listQuotes, createQuote } from '@/lib/services/quotes'
import { requireUser } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return handle(async () => {
    const p = req.nextUrl.searchParams
    const user = await requireUser()
    return listQuotes({
      page: Number(p.get('page') || 1), pageSize: Number(p.get('page_size') || 20),
      keyword: p.get('keyword') || '', userId: user.id, isAdmin: user.role === 'admin',
    })
  })
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await requireUser()
    return createQuote({ ...(await req.json()), created_by: user.id })
  })
}
