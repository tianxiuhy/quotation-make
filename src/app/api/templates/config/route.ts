import { NextRequest } from "next/server"
import { handle } from "@/lib/core/errors"
import { loadConfig, saveConfig, type TemplateConfig } from "@/lib/services/template-config"
import { requireUser } from "@/lib/services/auth"

export const dynamic = "force-dynamic"

/** 读取模板配置：?id= 指定模板，否则读当前激活模板。 */
export async function GET(req: NextRequest) {
  const idParam = req.nextUrl.searchParams.get('id')
  return handle(async () => loadConfig(idParam ? Number(idParam) : undefined))
}

/** 保存当前编辑的模板配置。 */
export async function PUT(req: NextRequest) {
  const body = await req.json() as TemplateConfig & { template_id?: number }
  return handle(async () => {
    const user = await requireUser()
    return saveConfig(body, body.template_id, user)
  })
}
