import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { activateTemplate, deleteTemplate } from '@/lib/services/template-config'

type Params = { params: Promise<{ id: string }> }

/** 设为当前使用的模板。 */
export async function PUT(_req: NextRequest, { params }: Params) {
  return handle(async () => {
    await activateTemplate(Number((await params).id))
    return { ok: true }
  })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return handle(async () => {
    await deleteTemplate(Number((await params).id))
    return { ok: true }
  })
}
