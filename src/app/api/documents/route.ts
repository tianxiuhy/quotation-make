import { NextRequest } from 'next/server'
import { handle } from '@/lib/core/errors'
import { listDocuments, uploadDocument } from '@/lib/services/documents'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  return handle(async () => listDocuments())
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) throw new Error('请选择文件')
    return uploadDocument(file.name, Buffer.from(await file.arrayBuffer()))
  })
}
