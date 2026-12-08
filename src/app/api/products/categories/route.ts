import { handle } from '@/lib/core/errors'
import { listCategories } from '@/lib/services/products'

export async function GET() {
  return handle(async () => listCategories())
}
