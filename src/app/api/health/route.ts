import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({ status: 'ok', app: '报价单生成系统 (Next.js)' })
}
