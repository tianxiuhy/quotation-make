import { NextRequest } from 'next/server'
import { handle, ValidationError } from '@/lib/core/errors'
import { generateFromSession } from '@/lib/services/quotes'

export async function POST(req: NextRequest) {
  return handle(async () => {
    const body = await req.json()
    if (!body.session_id) throw new ValidationError('缺少匹配会话 ID')
    return generateFromSession(body)
  })
}
