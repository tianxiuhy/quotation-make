/** 智能匹配引擎：中文 bigram + 编辑距离召回 + 大模型语义精排。 */
import type { Product } from '../db/schema-mysql'
import { config, llmAvailable } from '../core/config'
import { chatJson } from '../core/llm'

export interface RequirementLike {
  name: string
  specification?: string
  category_hint?: string
  notes?: string
}

export interface Candidate {
  product: Product
  confidence: number
  reason: string
}

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\-_/\\（）()【】\[\]，,。.、:：]/g, '')
}

function bigrams(text: string): Set<string> {
  const grams = new Set<string>()
  const segments = text.match(/[\u4e00-\u9fa5]+/g) || []
  for (const seg of segments) {
    for (let i = 0; i < seg.length - 1; i++) grams.add(seg.slice(i, i + 2))
  }
  return grams
}

/** Levenshtein 相似度（0-1），纯 TS 实现。 */
function similarity(a: string, b: string): number {
  if (a === b) return 1
  if (!a.length || !b.length) return 0
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const curr = [i]
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev.splice(0, prev.length, ...curr)
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length)
}

function buildSearchText(p: Product): string {
  return [p.name, p.sku, p.category, p.brand, p.model, p.description, p.keywords,
    ...(safeParseArray(p.tags) as string[])].filter(Boolean).join(' ')
}

function safeParseArray(value: string): unknown[] {
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : [] } catch { return [] }
}

function keywordScore(req: RequirementLike, product: Product): number {
  const reqName = normalize(req.name || '')
  const reqText = normalize([req.name, req.specification, req.category_hint, req.notes].filter(Boolean).join(' '))
  const prodText = normalize(buildSearchText(product))
  if (!reqText) return 0
  const nameScore = similarity(reqName, normalize(product.name))
  const partial = prodText.includes(reqName) ? 1 : similarity(reqName, prodText.slice(0, Math.max(reqName.length * 2, 20)))
  const reqTokens = new Set(reqText.match(/[\u4e00-\u9fa5]{2,}|[a-z]{2,}|\d{2,}/g) || [])
  const prodTokens = new Set(prodText.match(/[\u4e00-\u9fa5]{2,}|[a-z]{2,}|\d{2,}/g) || [])
  let tokenOverlap = 0
  for (const t of reqTokens) if (prodTokens.has(t)) tokenOverlap++
  tokenOverlap = reqTokens.size ? tokenOverlap / reqTokens.size : 0
  const reqGrams = bigrams(reqName)
  const prodGrams = bigrams(prodText)
  let gramOverlap = 0
  for (const g of reqGrams) if (prodGrams.has(g)) gramOverlap++
  gramOverlap = reqGrams.size ? gramOverlap / reqGrams.size : 0
  return Math.min(1, Math.round((nameScore * 0.2 + partial * 0.15 + tokenOverlap * 0.25 + gramOverlap * 0.4) * 10000) / 10000)
}

const MATCH_SYSTEM = `你是采购匹配专家。给定一条采购需求和一个候选产品列表，判断哪些产品能满足该需求。
只输出 JSON：{"scores": [{"product_id": 整数, "score": 0-1的小数, "reason": "简短匹配理由"}]}
只返回 score >= 0.3 的产品，按 score 降序，最多 5 个。不要输出 Markdown。`

async function llmRerank(req: RequirementLike, candidates: Candidate[]): Promise<Candidate[] | null> {
  if (!llmAvailable() || !candidates.length) return null
  const productLines = candidates.map((c) =>
    `- id=${c.product.id} 名称=${c.product.name} 型号=${c.product.model} 分类=${c.product.category} 品牌=${c.product.brand} 描述=${(c.product.description || '').slice(0, 200)}`
  ).join('\n')
  const prompt = `采购需求：\n名称：${req.name}\n规格要求：${req.specification || ''}\n分类提示：${req.category_hint || ''}\n备注：${req.notes || ''}\n\n候选产品列表：\n${productLines}\n\n请评估每个候选产品满足该需求的程度。`
  try {
    const data = await chatJson<{ scores?: { product_id: number; score: number; reason: string }[] }>(prompt, MATCH_SYSTEM, 2048)
    const map = new Map<number, [number, string]>()
    for (const s of data.scores || []) map.set(Number(s.product_id), [Number(s.score), String(s.reason || '')])
    if (!map.size) return null
    const result = candidates
      .filter((c) => map.has(c.product.id))
      .map((c) => {
        const [score, reason] = map.get(c.product.id)!
        return { product: c.product, confidence: Math.round(score * 10000) / 10000, reason }
      })
      .sort((a, b) => b.confidence - a.confidence)
    return result.slice(0, config.matching.topK)
  } catch (err) {
    console.error('大模型精排失败，降级关键词:', err)
    return null
  }
}

export async function matchRequirement(
  req: RequirementLike,
  products: Product[],
  useLlm = true,
): Promise<{ candidates: Candidate[]; method: string }> {
  const recallK = Math.max(config.matching.topK * 3, 15)
  let recalled = products
    .map((p) => ({ product: p, confidence: keywordScore(req, p), reason: '' }))
    .filter((c) => c.confidence >= config.matching.minConfidence)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, recallK)
    .map((c) => ({ ...c, reason: `关键词相似度 ${Math.round(c.confidence * 100)}%` }))

  let method = 'keyword'
  if (useLlm && recalled.length) {
    const reranked = await llmRerank(req, recalled)
    if (reranked) { recalled = reranked; method = 'llm' }
  }
  return {
    candidates: recalled.filter((c) => c.confidence >= config.matching.minConfidence).slice(0, config.matching.topK),
    method,
  }
}
