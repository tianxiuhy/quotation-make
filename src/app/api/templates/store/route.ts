import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { listTemplates, createTemplate } from '@/lib/services/template-config'
import { requireUser } from '@/lib/services/auth'

export const dynamic = 'force-dynamic'

export async function GET() {
  return handle(async () => listTemplates())
}

/** 新建模板：body.copy_from 指定要复制的模板 id；不传则用干净的默认配置。标题重复时返回「报价单已存在，请重新命名」。 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const user = await requireUser()
    const body = await req.json() as { title?: string; copy_from?: number }
    return createTemplate(body.title || '', body.copy_from, user)
  })
}
