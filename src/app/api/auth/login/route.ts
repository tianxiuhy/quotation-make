import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/core/errors'
import { loginWithPhone, setSessionCookie } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { phone?: string; code?: string }
    const result = await loginWithPhone(body.phone, body.code)
    await setSessionCookie(result.token, result.expiresAt)
    return NextResponse.json({ user: result.user })
  } catch (err) {
    return errorResponse(err)
  }
}
