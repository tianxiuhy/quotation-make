/** 需求提取：大模型结构化提取 + 正则降级（移植自 Python 版）。 */
import { chatJson } from '../core/llm'
import { llmAvailable } from '../core/config'

export interface RequirementDraft {
  name: string
  specification: string
  quantity: number
  unit: string
  category_hint: string
  notes: string
  raw_excerpt: string
}

const EXTRACTION_SYSTEM = `你是采购需求分析专家。从采购文件中提取所有需要报价的产品/服务/设备清单。
只输出 JSON 对象，格式为 {"items": [...]}，不要输出 Markdown 或其他文字。
每个 item 字段：name, specification, quantity(数字), unit, category_hint, notes, raw_excerpt。
务必提取完整，不要把章节标题当成产品。`

export async function extractRequirements(text: string): Promise<{ items: RequirementDraft[]; method: string }> {
  if (llmAvailable()) {
    try {
      const data = await chatJson<{ items?: RequirementDraft[] }>(
        `以下是采购需求的正文内容，请提取所有需要报价的产品/服务清单：\n\n${text.slice(0, 30000)}`,
        EXTRACTION_SYSTEM,
        8192,
      )
      const items = (data.items || [])
        .filter((i) => i && i.name)
        .map((i) => ({
          name: String(i.name || '').trim(),
          specification: String(i.specification || '').trim(),
          quantity: Number(i.quantity) || 1,
          unit: String(i.unit || '').trim(),
          category_hint: String(i.category_hint || '').trim(),
          notes: String(i.notes || '').trim(),
          raw_excerpt: String(i.raw_excerpt || '').trim(),
        }))
      if (items.length) return { items, method: 'llm' }
    } catch (err) {
      console.error('大模型提取失败，降级为正则:', err)
    }
  }
  return { items: regexExtract(text), method: 'regex' }
}

const UNIT_PATTERN = '个|台|套|项|件|年|批|米|张|支|箱|用户|用户/年|套/年|人月'
const NOISE = ['合同签订', '工作日', '完成交付', '报价要求', '分别报价', '项目概况', '采购文件', '投标文件', '采购公告', '项目名称', '年度信息化', '采购项目', '采购需求', '需求清单']

function regexExtract(text: string): RequirementDraft[] {
  const results: RequirementDraft[] = []
  const seen = new Set<string>()
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line || line.length > 300) continue
    const content = line.replace(/^\(?\d+[\.、)]\s*/, '')
    if (/^[一二三四五六七八九十]+[、.]/.test(content) || content.startsWith('第')) continue
    if (NOISE.some((kw) => content.includes(kw))) continue

    let quantity = 1
    let unit = ''
    let match = content.match(new RegExp(`(?:需要|共计|数量[:：]?|采购)\\s*(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})`))
    if (!match) match = content.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})`))
    if (match) {
      quantity = parseFloat(match[1])
      unit = match[2]
    }
    if (!unit) continue

    let name = content.split(/[,，、]/)[0].trim()
    name = name.replace(/(?:需要|共计|采购).*$/, '').trim()
    name = name.replace(new RegExp(`\\d+(?:\\.\\d+)?\\s*(${UNIT_PATTERN}).*$`), '').trim()
    if (name.length < 2) name = content.slice(0, 40)

    let spec = content.replace(new RegExp(`(?:需要|共计|采购)\\s*\\d+(?:\\.\\d+)?\\s*(${UNIT_PATTERN})?.*$`), '').trim()
    spec = spec.startsWith(name) ? spec.slice(name.length).replace(/^[\s,，、]+/, '') : spec

    if (name && !seen.has(name)) {
      seen.add(name)
      results.push({ name, specification: spec, quantity, unit, category_hint: '', notes: '正则降级提取，建议复核', raw_excerpt: line })
    }
  }
  return results
}
