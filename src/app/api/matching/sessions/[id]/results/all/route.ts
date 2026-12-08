import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { setAllResultsConfirmed } from '@/lib/services/matching-service'

type Params = { params: Promise<{ id: string }> }

/** 全选 / 全不选该会话的所有匹配项（rank=1）。 */
export async function PUT(req: NextRequest, { params }: Params) {
  return handle(async () => {
    const body = await req.json().catch(() => ({})) as { confirmed?: boolean }
    return setAllResultsConfirmed(Number((await params).id), body.confirmed !== false)
  })
}
