import { NextResponse } from 'next/server'
import { errorResponse } from '@/lib/core/errors'
import { currentUser } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return NextResponse.json({ user: await currentUser() })
  } catch (err) {
    return errorResponse(err)
  }
}
