import { readFileSync, existsSync } from 'node:fs'
import { handle, NotFoundError } from '@/lib/core/errors'
import { generatePdf, getQuote, assertQuoteAccess } from '@/lib/services/quotes'
import { requireUser } from '@/lib/services/auth'

export const runtime = 'nodejs'

/** 浏览器内预览：返回内联 PDF。 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const id = Number((await params).id)
    let quote = await assertQuoteAccess(id, user)
    if (!quote.pdfPath || !existsSync(quote.pdfPath)) {
      await generatePdf(id)
      quote = await assertQuoteAccess(id, user)
    }
    const bytes = readFileSync(quote.pdfPath)
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${quote.quoteNo}.pdf"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    if (err instanceof NotFoundError) {
      return Response.json({ error: { code: 'NOT_FOUND', message: err.message } }, { status: 404 })
    }
    return Response.json({ error: { code: 'ERROR', message: String(err) } }, { status: 500 })
  }
}
