import { NextRequest, NextResponse } from 'next/server'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '@/lib/core/config'
import { ValidationError, NotFoundError, errorResponse } from '@/lib/core/errors'
import { requireAdmin, requireUser } from '@/lib/services/auth'

type Params = { params: Promise<{ name: string }> }

function safePath(name: string): string {
  const normalized = name.endsWith('.html') ? name : `${name}.html`
  if (normalized.includes('/') || normalized.includes('\\') || normalized.includes('..')) {
    throw new ValidationError('无效的模板名称')
  }
  const filePath = path.join(config.templateDir, normalized)
  if (!fs.existsSync(filePath)) throw new NotFoundError(`模板 ${normalized} 不存在`)
  return filePath
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireUser()
    const filePath = safePath((await params).name)
    return NextResponse.json({ name: path.basename(filePath), content: fs.readFileSync(filePath, 'utf-8') })
  } catch (err) { return errorResponse(err) }
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    await requireAdmin()
    const filePath = safePath((await params).name)
    const body = await req.json()
    if (!body.content?.trim()) throw new ValidationError('模板内容不能为空')
    fs.writeFileSync(filePath, body.content, 'utf-8')
    return NextResponse.json({ name: path.basename(filePath), content: body.content })
  } catch (err) { return errorResponse(err) }
}
