/** 集中配置：全部来自环境变量，启动时校验。 */
import path from 'node:path'
import fs from 'node:fs'

const root = process.cwd()

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && value !== undefined ? parsed : fallback
}

export const config = {
  appName: process.env.APP_NAME || '箱包批发制造报价系统',
  env: process.env.APP_ENV || 'development',
  uploadDir: process.env.UPLOAD_DIR || path.join(root, 'data', 'uploads'),
  exportDir: process.env.EXPORT_DIR || path.join(root, 'data', 'exports'),
  templateDir: process.env.TEMPLATE_DIR || path.join(root, 'data', 'templates'),
  maxUploadMB: num(process.env.MAX_UPLOAD_MB, 50),
  llm: {
    apiKey: process.env.LLM_API_KEY || '',
    baseURL: process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1',
    model: process.env.LLM_MODEL || 'deepseek-chat',
    temperature: num(process.env.LLM_TEMPERATURE, 0.1),
    timeout: num(process.env.LLM_TIMEOUT_SECONDS, 120),
  },
  matching: {
    topK: num(process.env.MATCH_TOP_K, 5),
    minConfidence: num(process.env.MATCH_MIN_CONFIDENCE, 0.35),
  },
}

export function llmAvailable(): boolean {
  return Boolean(config.llm.apiKey)
}

export function ensureDirs() {
  for (const dir of [config.uploadDir, config.exportDir, config.templateDir]) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

ensureDirs()
