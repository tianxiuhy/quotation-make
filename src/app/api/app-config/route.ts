import { NextResponse } from 'next/server'
import { llmAvailable } from '@/lib/core/config'
import fs from 'node:fs'
import path from 'node:path'

export async function GET() {
  const templateDir = path.join(process.cwd(), 'data', 'templates')
  const templates = fs.existsSync(templateDir)
    ? fs.readdirSync(templateDir).filter((f) => f.endsWith('.html'))
    : []
  return NextResponse.json({ llm_available: llmAvailable(), templates })
}
