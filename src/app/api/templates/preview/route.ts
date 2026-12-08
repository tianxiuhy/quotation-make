import { NextRequest } from "next/server"
import { errorResponse } from "@/lib/core/errors"
import { buildPdfContext, listQuotes } from "@/lib/services/quotes"
import { renderPreviewHtml } from "@/lib/services/template"
import { requireUser } from "@/lib/services/auth"

export const dynamic = "force-dynamic"

/** 用最新报价单数据渲染模板，供编辑页预览。 */
export async function POST(req: NextRequest) {
  try {
    await requireUser()
    const body = await req.json().catch(() => ({})) as { html?: string; quote_id?: number; cfg?: Record<string, unknown> }
    const quotes = await listQuotes({ page: 1, pageSize: 100 })
    const target = body.quote_id ? quotes.items.find((q) => q.id === body.quote_id) : quotes.items[0]
    // 预览用示例数据，保证首次使用也能看到效果
    const ctx = target ? buildPdfContext(target) : {
      quote_no: "Q20261208-DEMO", title: "箱包产品报价单", customer_name: "示例客户",
      company: "鹏城信息", contact: "13800000000", created_date: "2026-12-08",
      valid_until: "2027-01-07", currency: "¥", subtotal: 280790, tax_rate: 0.13,
      tax_percent: 13, tax_amount: 36502.7, total: 317292.7, notes: "示例备注",
      items: [
        { name: "示例产品", sku: "DEMO-001", specification: "示例规格", model: "DEMO", unit: "台", quantity: 2, unit_price: 1000, subtotal: 2000, spec_display: "示例规格\n型号：DEMO" },
      ],
    }
    const html = await renderPreviewHtml(ctx, body.html, body.cfg)
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } })
  } catch (err) {
    return errorResponse(err)
  }
}
