import { NextResponse } from 'next/server'
import { errorResponse } from '@/lib/core/errors'
import { clearSessionCookie, currentToken, logoutToken } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    await logoutToken(await currentToken())
    await clearSessionCookie()
    return NextResponse.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
