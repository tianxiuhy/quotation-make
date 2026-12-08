import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { activateTemplate, deleteTemplate } from '@/lib/services/template-config'
import { requireUser } from '@/lib/services/auth'

type Params = { params: Promise<{ id: string }> }

/** 设为当前使用的模板。 */
export async function PUT(_req: NextRequest, { params }: Params) {
  return handle(async () => {
    const user = await requireUser()
    await activateTemplate(Number((await params).id), user)
    return { ok: true }
  })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return handle(async () => {
    const user = await requireUser()
    await deleteTemplate(Number((await params).id), user)
    return { ok: true }
  })
}
