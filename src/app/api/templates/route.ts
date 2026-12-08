import { NextResponse } from 'next/server'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '@/lib/core/config'

export async function GET() {
  const dir = config.templateDir
  if (!fs.existsSync(dir)) return NextResponse.json([])
  return NextResponse.json(fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort())
}
