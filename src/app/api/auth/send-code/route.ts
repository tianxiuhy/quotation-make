import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/core/errors'
import { sendCode } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { phone?: string }
    return NextResponse.json(await sendCode(body.phone))
  } catch (err) {
    return errorResponse(err)
  }
}
