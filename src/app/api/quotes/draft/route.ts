import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { buildQuoteDraft } from '@/lib/services/quotes'
import { requireUser } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

/** 第三步行：根据已确认匹配结果生成未落库的报价单草稿，先让用户填写信息。 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await requireUser()
    return buildQuoteDraft({ ...(await req.json()), created_by: user.id })
  })
}
