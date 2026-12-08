import { NextResponse } from 'next/server'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '@/lib/core/config'
import { errorResponse } from '@/lib/core/errors'
import { requireUser } from '@/lib/services/auth'

export async function GET() {
  try {
    await requireUser()
    const dir = config.templateDir
    if (!fs.existsSync(dir)) return NextResponse.json([])
    return NextResponse.json(fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort())
  } catch (err) { return errorResponse(err) }
}
