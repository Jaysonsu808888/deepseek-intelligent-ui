import { BrowserWindow, dialog, nativeImage } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { basename, dirname, extname, posix } from 'node:path'
import JSZip from 'jszip'
import * as mammoth from 'mammoth'
import { extractText, getDocumentProxy } from 'unpdf'
import WordExtractor from 'word-extractor'
import * as XLSX from 'xlsx'
import type { ChatAttachment } from '@shared/types'

const MAX_IMAGE_BYTES = 15 * 1024 * 1024 // 15 MB
const MAX_DOC_BYTES = 25 * 1024 * 1024 // 25 MB
const MAX_EXTRACTED_CHARS = 30_000
const MAX_SHEETS = 12

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp'
}

export const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.jsonl',
  '.tex',
  '.bib',
  '.org',
  '.rst',
  '.adoc',
  '.py',
  '.c',
  '.h',
  '.cpp',
  '.hpp',
  '.cc',
  '.cs',
  '.java',
  '.kt',
  '.go',
  '.rs',
  '.rb',
  '.php',
  '.r',
  '.m',
  '.lua',
  '.ino',
  '.asm',
  '.s',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.vue',
  '.svelte',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.less',
  '.svg',
  '.xml',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.cfg',
  '.conf',
  '.cir',
  '.sp',
  '.net',
  '.v',
  '.sv',
  '.vhd',
  '.vhdl',
  '.ucf',
  '.xdc',
  '.qsf',
  '.cmake',
  '.sql',
  '.sh',
  '.ps1',
  '.bat',
  '.cmd',
  '.diff',
  '.patch',
  '.srt',
  '.vtt',
  '.log'
])

function makeId(): string {
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function truncateText(raw: string): { text: string; truncated: boolean } {
  const cleaned = raw.replace(/\r\n/g, '\n').trim()
  if (cleaned.length <= MAX_EXTRACTED_CHARS) {
    return { text: cleaned, truncated: false }
  }
  return {
    text: cleaned.slice(0, MAX_EXTRACTED_CHARS),
    truncated: true
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function extractXmlTextByTag(xml: string, paragraphTagRe: RegExp, textRunRe: RegExp): string {
  const paras: string[] = []
  let pMatch: RegExpExecArray | null
  paragraphTagRe.lastIndex = 0
  while ((pMatch = paragraphTagRe.exec(xml)) !== null) {
    const pBody = pMatch[1]
    const runs: string[] = []
    let tMatch: RegExpExecArray | null
    textRunRe.lastIndex = 0
    while ((tMatch = textRunRe.exec(pBody)) !== null) {
      runs.push(decodeXmlEntities(tMatch[1]))
    }
    const line = runs.join('').trim()
    if (line) paras.push(line)
  }
  return paras.join('\n')
}

function stripHtmlToText(html: string): string {
  return decodeXmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<(?:br|hr)\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|h[1-6]|tr|section|article|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

export function extractRtfText(rtf: string): string {
  const SKIP_GROUPS = new Set([
    'fonttbl',
    'colortbl',
    'stylesheet',
    'info',
    'pict',
    'header',
    'footer',
    'headerl',
    'headerr',
    'footerl',
    'footerr',
    'listtable',
    'listoverridetable',
    'latentstyles',
    'datastore',
    'themedata',
    'colorschememapping',
    'xmlnstbl',
    'pgdsctbl',
    'rsidtbl',
    'mmathPr',
    'generator'
  ])

  const len = rtf.length
  let i = 0
  let depth = 0
  let skipDepth = -1
  let ucSkip = 1
  const ucStack: number[] = []
  let out = ''

  while (i < len) {
    const ch = rtf[i]
    if (ch === '{') {
      depth++
      ucStack.push(ucSkip)
      if (skipDepth === -1) {
        const peek = rtf.slice(i + 1, i + 28)
        if (peek.startsWith('\\*')) {
          skipDepth = depth
        } else {
          const gm = peek.match(/^\\([a-zA-Z]+)/)
          if (gm && SKIP_GROUPS.has(gm[1])) {
            skipDepth = depth
          }
        }
      }
      i++
      continue
    }
    if (ch === '}') {
      if (depth === skipDepth) skipDepth = -1
      depth = Math.max(0, depth - 1)
      ucSkip = ucStack.pop() ?? 1
      i++
      continue
    }
    if (ch === '\\') {
      i++
      if (i >= len) break
      const next = rtf[i]
      if (next === '\\' || next === '{' || next === '}') {
        if (skipDepth === -1) out += next
        i++
        continue
      }
      if (next === '~') {
        if (skipDepth === -1) out += ' '
        i++
        continue
      }
      if (next === '\n' || next === '\r') {
        if (skipDepth === -1) out += '\n'
        i++
        continue
      }
      if (next === "'") {
        const hex = rtf.slice(i + 1, i + 3)
        if (/^[0-9a-fA-F]{2}$/.test(hex) && skipDepth === -1) {
          out += Buffer.from([parseInt(hex, 16)]).toString('latin1')
        }
        i += 3
        continue
      }
      const ctrlMatch = rtf.slice(i).match(/^([a-zA-Z]+)(-?\d+)? ?/)
      if (ctrlMatch) {
        const word = ctrlMatch[1]
        const param = ctrlMatch[2]
        i += ctrlMatch[0].length
        if (word === 'uc' && param !== undefined) {
          ucSkip = Math.max(0, parseInt(param, 10))
        } else if (skipDepth === -1) {
          if (word === 'par' || word === 'line' || word === 'sect' || word === 'row') {
            out += '\n'
          } else if (word === 'tab' || word === 'cell') {
            out += '\t'
          } else if (word === 'u' && param !== undefined) {
            let code = parseInt(param, 10)
            if (code < 0) code += 65536
            out += String.fromCharCode(code)
            // Skip fallback ANSI characters
            for (let s = 0; s < ucSkip && i < len; s++) {
              if (rtf[i] === '\\' && rtf[i + 1] === "'") i += 4
              else if (rtf[i] === '{' || rtf[i] === '}') break
              else i++
            }
          }
        }
        continue
      }
      i++
      continue
    }
    if (skipDepth === -1 && ch !== '\r' && ch !== '\n') {
      out += ch
    }
    i++
  }

  return out.replace(/\n{3,}/g, '\n\n').trim()
}

function parseSpreadsheetBuffer(buffer: Buffer): { text: string; sheetCount: number } {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const sheetNames = wb.SheetNames || []
  const sections: string[] = []

  for (const name of sheetNames.slice(0, MAX_SHEETS)) {
    const sheet = wb.Sheets[name]
    if (!sheet) continue
    const rows = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(sheet, {
      header: 1,
      blankrows: false
    })
    if (rows.length === 0) continue

    const colCount = Math.min(20, Math.max(...rows.map((r) => r.length), 0))
    if (colCount === 0) continue
    const normRows = rows.slice(0, 300).map((r) =>
      Array.from({ length: colCount }, (_v, idx) =>
        String(r[idx] ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim()
      )
    )
    const header = normRows[0]
    const mdLines = [
      `## 工作表：${name}`,
      `| ${header.join(' | ')} |`,
      `| ${header.map(() => '---').join(' | ')} |`,
      ...normRows.slice(1).map((r) => `| ${r.join(' | ')} |`)
    ]
    if (rows.length > 300) {
      mdLines.push(`>（该工作表共 ${rows.length} 行，仅提取前 300 行）`)
    }
    sections.push(mdLines.join('\n'))
  }

  if (sheetNames.length > MAX_SHEETS) {
    sections.push(`>（共 ${sheetNames.length} 个工作表，仅提取前 ${MAX_SHEETS} 个）`)
  }

  return {
    text: sections.join('\n\n') || '（电子表格内容为空）',
    sheetCount: sheetNames.length
  }
}

async function parsePptxBuffer(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  const zip = await JSZip.loadAsync(buffer)
  const slideEntries = Object.keys(zip.files)
    .map((p) => {
      const m = p.match(/^ppt\/slides\/slide(\d+)\.xml$/i)
      return m ? { path: p, num: parseInt(m[1], 10) } : null
    })
    .filter((x): x is { path: string; num: number } => Boolean(x))
    .sort((a, b) => a.num - b.num)

  const sections: string[] = []
  for (const slide of slideEntries) {
    const xml = await zip.files[slide.path].async('string')
    const body = extractXmlTextByTag(xml, /<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g, /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)
    const notesPath = `ppt/notesSlides/notesSlide${slide.num}.xml`
    let notes = ''
    if (zip.files[notesPath]) {
      const nXml = await zip.files[notesPath].async('string')
      notes = extractXmlTextByTag(nXml, /<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g, /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)
    }
    if (body || notes) {
      sections.push(
        [`## 第 ${slide.num} 页`, body, notes ? `> 演讲者备注：${notes.replace(/\n/g, ' ')}` : '']
          .filter(Boolean)
          .join('\n')
      )
    }
  }
  return {
    text: sections.join('\n\n') || '（PPTX 未提取到文字内容，可能以图片为主）',
    pageCount: slideEntries.length
  }
}

async function parseOpenDocumentBuffer(buffer: Buffer): Promise<{ text: string }> {
  const zip = await JSZip.loadAsync(buffer)
  const entry = zip.files['content.xml']
  if (!entry) {
    throw new Error('OpenDocument 文件缺少 content.xml')
  }
  const xml = await entry.async('string')
  const paras: string[] = []
  const re = /<text:(?:p|h)(?:\s[^>]*)?>([\s\S]*?)<\/text:(?:p|h)>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml)) !== null) {
    const line = decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')).trim()
    if (line) paras.push(line)
  }
  return { text: paras.join('\n') || '（文档内容为空）' }
}

async function parseEpubBuffer(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  const zip = await JSZip.loadAsync(buffer)
  const containerFile = zip.files['META-INF/container.xml']
  if (!containerFile) {
    throw new Error('EPUB 文件缺少 META-INF/container.xml')
  }
  const containerXml = await containerFile.async('string')
  const opfMatch = containerXml.match(/full-path="([^"]+\.opf)"/i)
  if (!opfMatch) {
    throw new Error('EPUB 文件无法定位 OPF 清单')
  }
  const opfPath = opfMatch[1]
  const opfFile = zip.files[opfPath]
  if (!opfFile) {
    throw new Error('EPUB OPF 文件缺失')
  }
  const opfXml = await opfFile.async('string')
  const opfDir = dirname(opfPath) === '.' ? '' : dirname(opfPath)

  const manifest = new Map<string, string>()
  const itemRe = /<item\b([^>]+?)\/?>/gi
  let im: RegExpExecArray | null
  while ((im = itemRe.exec(opfXml)) !== null) {
    const attrs = im[1]
    const id = attrs.match(/\bid="([^"]+)"/i)?.[1]
    const href = attrs.match(/\bhref="([^"]+)"/i)?.[1]
    if (id && href) manifest.set(id, href)
  }

  const spineIds: string[] = []
  const refRe = /<itemref\b[^>]*\bidref="([^"]+)"/gi
  let rm: RegExpExecArray | null
  while ((rm = refRe.exec(opfXml)) !== null) {
    spineIds.push(rm[1])
  }

  const chapters: string[] = []
  for (const id of spineIds) {
    const href = manifest.get(id)
    if (!href) continue
    const cleanHref = decodeURIComponent(href.split('#')[0])
    const resolved = opfDir ? posix.normalize(posix.join(opfDir, cleanHref)) : posix.normalize(cleanHref)
    const entry = zip.files[resolved] || zip.files[cleanHref]
    if (!entry) continue
    const xhtml = await entry.async('string')
    const txt = stripHtmlToText(xhtml)
    if (txt) chapters.push(txt)
  }

  return {
    text: chapters.join('\n\n') || '（EPUB 未提取到可读章节文本）',
    pageCount: spineIds.length || chapters.length
  }
}

function parseIpynbText(raw: string): string {
  const nb = JSON.parse(raw) as {
    cells?: Array<{
      cell_type?: string
      source?: string | string[]
      outputs?: Array<{ text?: string | string[]; data?: Record<string, string | string[]> }>
    }>
  }
  const cells = nb.cells || []
  const sections: string[] = []
  let codeIdx = 0
  for (const cell of cells) {
    const src = Array.isArray(cell.source) ? cell.source.join('') : String(cell.source || '')
    if (!src.trim()) continue
    if (cell.cell_type === 'markdown') {
      sections.push(src.trim())
    } else if (cell.cell_type === 'code') {
      codeIdx++
      const parts = [`### [Code #${codeIdx}]\n\`\`\`python\n${src.trim()}\n\`\`\``]
      const outTexts: string[] = []
      for (const out of cell.outputs || []) {
        const t = out.text ?? out.data?.['text/plain']
        if (t) {
          outTexts.push(Array.isArray(t) ? t.join('') : String(t))
        }
      }
      if (outTexts.length > 0) {
        parts.push(`输出：\n\`\`\`\n${outTexts.join('').trim().slice(0, 1500)}\n\`\`\``)
      }
      sections.push(parts.join('\n'))
    }
  }
  return sections.join('\n\n') || '（Notebook 内容为空）'
}

export async function parseFileBuffer(
  fileName: string,
  mimeType: string,
  buffer: Buffer
): Promise<ChatAttachment> {
  const ext = extname(fileName).toLowerCase()
  const detectedImageMime =
    IMAGE_EXT_TO_MIME[ext] ||
    (mimeType.startsWith('image/') &&
    ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp'].includes(mimeType)
      ? mimeType
      : '')

  if (detectedImageMime) {
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(`图片「${fileName}」超过 15 MB 限制`)
    }
    if (detectedImageMime === 'image/bmp' || ext === '.bmp') {
      // Transcode BMP to PNG via Electron nativeImage so DeepSeek vision accepts it cleanly
      const converter =
        nativeImage && typeof nativeImage.createFromBuffer === 'function'
          ? nativeImage.createFromBuffer(buffer)
          : null
      if (converter && !converter.isEmpty()) {
        const pngBuf = converter.toPNG()
        return {
          id: makeId(),
          kind: 'image',
          name: fileName,
          mimeType: 'image/png',
          sizeBytes: buffer.byteLength,
          dataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`
        }
      }
    }
    return {
      id: makeId(),
      kind: 'image',
      name: fileName,
      mimeType: detectedImageMime,
      sizeBytes: buffer.byteLength,
      dataUrl: `data:${detectedImageMime};base64,${buffer.toString('base64')}`
    }
  }

  if (buffer.byteLength > MAX_DOC_BYTES) {
    throw new Error(`文档「${fileName}」超过 25 MB 限制`)
  }

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    const uint8 = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    const pdf = await getDocumentProxy(uint8)
    try {
      const { text, totalPages } = await extractText(pdf, { mergePages: true })
      const joined = Array.isArray(text) ? text.join('\n\n') : String(text ?? '')
      const { text: finalText, truncated } = truncateText(joined)
      return {
        id: makeId(),
        kind: 'document',
        name: fileName,
        mimeType: 'application/pdf',
        sizeBytes: buffer.byteLength,
        extractedText: finalText || '（未从 PDF 中提取到可选中文本，可能是扫描件图片，建议截图上传）',
        truncated,
        pageCount: totalPages
      }
    } finally {
      await pdf.loadingTask.destroy()
    }
  }

  if (
    ext === '.docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer })
    const { text: finalText, truncated } = truncateText(result.value || '')
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: buffer.byteLength,
      extractedText: finalText || '（DOCX 文档内容为空）',
      truncated
    }
  }

  if (ext === '.doc' || mimeType === 'application/msword') {
    try {
      const extractor = new WordExtractor()
      const doc = await extractor.extract(buffer)
      const { text: finalText, truncated } = truncateText(doc.getBody() || '')
      return {
        id: makeId(),
        kind: 'document',
        name: fileName,
        mimeType: 'application/msword',
        sizeBytes: buffer.byteLength,
        extractedText: finalText || '（DOC 文档内容为空）',
        truncated
      }
    } catch {
      throw new Error(`无法解析旧版 Word「${fileName}」（可能已加密或文件损坏，建议另存为 .docx 后重试）`)
    }
  }

  if (ext === '.xlsx' || ext === '.xls' || ext === '.xlsm' || ext === '.ods') {
    const { text, sheetCount } = parseSpreadsheetBuffer(buffer)
    const { text: finalText, truncated } = truncateText(text)
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sizeBytes: buffer.byteLength,
      extractedText: finalText,
      truncated,
      pageCount: sheetCount
    }
  }

  if (
    ext === '.pptx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    const { text, pageCount } = await parsePptxBuffer(buffer)
    const { text: finalText, truncated } = truncateText(text)
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      sizeBytes: buffer.byteLength,
      extractedText: finalText,
      truncated,
      pageCount
    }
  }

  if (ext === '.odp' || ext === '.odt') {
    const { text } = await parseOpenDocumentBuffer(buffer)
    const { text: finalText, truncated } = truncateText(text)
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: mimeType || 'application/vnd.oasis.opendocument.text',
      sizeBytes: buffer.byteLength,
      extractedText: finalText,
      truncated
    }
  }

  if (ext === '.epub' || mimeType === 'application/epub+zip') {
    const { text, pageCount } = await parseEpubBuffer(buffer)
    const { text: finalText, truncated } = truncateText(text)
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: 'application/epub+zip',
      sizeBytes: buffer.byteLength,
      extractedText: finalText,
      truncated,
      pageCount
    }
  }

  if (ext === '.rtf' || mimeType === 'application/rtf' || mimeType === 'text/rtf') {
    const extracted = extractRtfText(buffer.toString('latin1'))
    const { text: finalText, truncated } = truncateText(extracted)
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: 'application/rtf',
      sizeBytes: buffer.byteLength,
      extractedText: finalText || '（RTF 文档内容为空）',
      truncated
    }
  }

  if (ext === '.ipynb') {
    const extracted = parseIpynbText(buffer.toString('utf-8'))
    const { text: finalText, truncated } = truncateText(extracted)
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: 'application/x-ipynb+json',
      sizeBytes: buffer.byteLength,
      extractedText: finalText,
      truncated
    }
  }

  if (TEXT_EXTENSIONS.has(ext) || mimeType.startsWith('text/') || mimeType === 'application/json') {
    const raw = buffer.toString('utf-8')
    const { text: finalText, truncated } = truncateText(raw)
    return {
      id: makeId(),
      kind: 'document',
      name: fileName,
      mimeType: mimeType || 'text/plain',
      sizeBytes: buffer.byteLength,
      extractedText: finalText,
      truncated
    }
  }

  throw new Error(
    `暂不支持解析「${fileName}」（支持 PNG/JPG/WebP/GIF/BMP 图片，PDF/Word/PPT/Excel/EPUB/RTF/ODT/ODP 文档，以及 Markdown/TeX/Notebook/代码/电路网表文件）`
  )
}

export async function parseFileFromPath(filePath: string): Promise<ChatAttachment> {
  const info = await stat(filePath)
  if (!info.isFile()) {
    throw new Error(`路径不是普通文件：${filePath}`)
  }
  const buffer = await readFile(filePath)
  return parseFileBuffer(basename(filePath), '', buffer)
}

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']
const OFFICE_EXTS = ['docx', 'doc', 'pptx', 'xlsx', 'xls', 'xlsm', 'odt', 'odp', 'ods']
const DOC_EXTS = ['pdf', 'epub', 'rtf', ...OFFICE_EXTS]
const TEXT_DATA_EXTS = ['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'tex', 'bib', 'org', 'rst', 'adoc', 'ipynb', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'log', 'srt', 'vtt']
const CODE_EDA_EXTS = ['py', 'c', 'h', 'cpp', 'hpp', 'cc', 'cs', 'java', 'kt', 'go', 'rs', 'rb', 'php', 'r', 'm', 'lua', 'ino', 'asm', 's', 'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'vue', 'svelte', 'html', 'htm', 'css', 'scss', 'less', 'svg', 'sql', 'sh', 'ps1', 'bat', 'cmd', 'cir', 'sp', 'net', 'v', 'sv', 'vhd', 'vhdl', 'ucf', 'xdc', 'qsf', 'cmake', 'diff', 'patch']

export async function pickAttachmentsDialog(
  win: BrowserWindow,
  mode: 'image' | 'document' | 'code' | 'any'
): Promise<{ attachments: ChatAttachment[]; errors: string[] }> {
  const filters =
    mode === 'image'
      ? [{ name: '图片文件 (PNG/JPG/WebP/GIF/BMP)', extensions: IMAGE_EXTS }]
      : mode === 'document'
        ? [
            { name: '全部支持文档', extensions: [...DOC_EXTS, ...TEXT_DATA_EXTS, ...CODE_EDA_EXTS] },
            { name: 'Office 文档 (Word/PPT/Excel)', extensions: OFFICE_EXTS },
            { name: 'PDF / 电子书 / 富文本', extensions: ['pdf', 'epub', 'rtf'] },
            { name: '文本 / Markdown / LaTeX / Notebook', extensions: TEXT_DATA_EXTS },
            { name: '代码与电路网表', extensions: CODE_EDA_EXTS }
          ]
        : mode === 'code'
          ? [
              { name: '代码 / 数据 / 文本 / 网表', extensions: [...TEXT_DATA_EXTS, ...CODE_EDA_EXTS] },
              { name: '文本与数据', extensions: TEXT_DATA_EXTS },
              { name: '源码与 HDL/SPICE 网表', extensions: CODE_EDA_EXTS }
            ]
          : [
              {
                name: '所有支持的文件',
                extensions: [...IMAGE_EXTS, ...DOC_EXTS, ...TEXT_DATA_EXTS, ...CODE_EDA_EXTS]
              },
              { name: '图片文件', extensions: IMAGE_EXTS },
              { name: 'Office 与 PDF 文档', extensions: DOC_EXTS },
              { name: '文本与代码', extensions: [...TEXT_DATA_EXTS, ...CODE_EDA_EXTS] }
            ]

  const titleMap = {
    image: '选择图片附件',
    document: '选择文档附件（PDF / Office / EPUB / RTF / 文本）',
    code: '选择代码、数据或电路网表',
    any: '添加附件'
  }

  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: titleMap[mode],
    properties: ['openFile', 'multiSelections'],
    filters
  })

  if (canceled || filePaths.length === 0) {
    return { attachments: [], errors: [] }
  }

  const attachments: ChatAttachment[] = []
  const errors: string[] = []
  for (const fp of filePaths) {
    try {
      attachments.push(await parseFileFromPath(fp))
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `读取失败：${basename(fp)}`)
    }
  }
  return { attachments, errors }
}
