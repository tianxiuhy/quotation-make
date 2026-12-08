/** 大模型客户端：OpenAI 兼容协议。 */
import OpenAI from 'openai'
import { config } from './config'
import { LLMServiceError } from './errors'

const SYSTEM_PROMPT = '你是一个精确的中文数据提取助手。只输出合法的 JSON，不要输出任何解释或 Markdown 代码块标记。'

let client: OpenAI | null | undefined

function getClient(): OpenAI | null {
  if (client !== undefined) return client
  if (!config.llm.apiKey) { client = null; return null }
  client = new OpenAI({
    apiKey: config.llm.apiKey,
    baseURL: config.llm.baseURL,
    timeout: config.llm.timeout * 1000,
    maxRetries: 2,
  })
  return client
}

function extractJson(text: string): unknown {
  let cleaned = text.trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(cleaned)
  } catch {
    const match = cleaned.match(/[\[{].*[\]}]/s)
    if (match) {
      try { return JSON.parse(match[0]) } catch { /* fallthrough */ }
    }
    throw new LLMServiceError('模型未返回合法 JSON')
  }
}

export async function chatJson<T = unknown>(
  prompt: string,
  system = SYSTEM_PROMPT,
  maxTokens = 4096,
): Promise<T> {
  const c = getClient()
  if (!c) throw new LLMServiceError('未配置大模型密钥，请在 .env.local 中设置 LLM_API_KEY')
  try {
    const response = await c.chat.completions.create({
      model: config.llm.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
      temperature: config.llm.temperature,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
    })
    return extractJson(response.choices[0]?.message?.content || '') as T
  } catch (err) {
    if (err instanceof LLMServiceError) throw err
    throw new LLMServiceError(`大模型调用失败: ${err instanceof Error ? err.message : String(err)}`)
  }
}
