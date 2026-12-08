/** 文档解析：PDF / Word / Excel / 文本 → 纯文本。 */
import path from 'node:path'
import fs from 'node:fs/promises'
import pdfParse from 'pdf-parse'
import mammoth from 'mammoth'
import * as XLSX from 'xlsx'
import { FileTypeError, ParseError } from '../core/errors'

const SUPPORTED = new Set(['.pdf', '.docx', '.xlsx', '.xls', '.txt', '.md', '.csv'])

/** NFKC 规范化：处理 PDF 常见的 CJK 兼容字符。 */
function normalize(text: string): string {
  return text.normalize('NFKC')
}

export async function parseFile(filePath: string): Promise<string> {
  const ext = path.extname(filePath).toLowerCase()
  if (!SUPPORTED.has(ext)) {
    throw new FileTypeError(`不支持的文件类型 ${ext}，支持: ${[...SUPPORTED].join(', ')}`)
  }
  try {
    let text: string
    if (ext === '.pdf') {
      const buffer = await fs.readFile(filePath)
      const parsed = await pdfParse(buffer)
      text = parsed.text
      if (!text.trim()) throw new ParseError('PDF 中未提取到文本（可能是扫描件，需先 OCR）')
    } else if (ext === '.docx') {
      const buffer = await fs.readFile(filePath)
      const result = await mammoth.extractRawText({ buffer })
      text = result.value
      if (!text.trim()) throw new ParseError('Word 文档中未提取到文本')
    } else if (ext === '.xlsx' || ext === '.xls') {
      const workbook = XLSX.readFile(filePath)
      const chunks: string[] = []
      for (const name of workbook.SheetNames) {
        chunks.push(`[工作表: ${name}]`)
        const rows = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets[name], { header: 1, defval: '' })
        for (const row of rows) {
          const cells = row.map((c) => String(c ?? '').trim())
          if (cells.some(Boolean)) chunks.push(cells.join(' | '))
        }
      }
      text = chunks.join('\n')
    } else {
      text = await fs.readFile(filePath, 'utf-8')
    }
    return normalize(text)
  } catch (err) {
    if (err instanceof ParseError || err instanceof FileTypeError) throw err
    throw new ParseError(`解析文件失败: ${err instanceof Error ? err.message : String(err)}`)
  }
}
