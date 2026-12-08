import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({ status: 'ok', app: '箱包批发制造报价系统 (Next.js)' })
}
