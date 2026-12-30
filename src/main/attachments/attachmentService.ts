import { BrowserWindow, dialog } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import * as mammoth from 'mammoth'
import { extractText, getDocumentProxy } from 'unpdf'
import type { ChatAttachment } from '@shared/types'

const MAX_IMAGE_BYTES = 15 * 1024 * 1024 // 15 MB
const MAX_DOC_BYTES = 25 * 1024 * 1024 // 25 MB
const MAX_EXTRACTED_CHARS = 30_000

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.py',
  '.c',
  '.h',
  '.cpp',
  '.hpp',
  '.cc',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.xml',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.cir',
  '.sp',
  '.v',
  '.sv',
  '.vhd',
  '.vhdl',
  '.sql',
  '.sh',
  '.ps1',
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

export async function parseFileBuffer(
  fileName: string,
  mimeType: string,
  buffer: Buffer
): Promise<ChatAttachment> {
  const ext = extname(fileName).toLowerCase()
  const detectedImageMime =
    IMAGE_EXT_TO_MIME[ext] ||
    (mimeType.startsWith('image/') &&
    ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mimeType)
      ? mimeType
      : '')

  if (detectedImageMime) {
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(`图片「${fileName}」超过 15 MB 限制`)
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
    `暂不支持解析「${fileName}」（支持 PNG/JPG/WebP/GIF 图片、PDF、DOCX 以及常见文本与代码文件）`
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

export async function pickAttachmentsDialog(
  win: BrowserWindow,
  mode: 'image' | 'document' | 'any'
): Promise<{ attachments: ChatAttachment[]; errors: string[] }> {
  const filters =
    mode === 'image'
      ? [{ name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
      : mode === 'document'
        ? [
            {
              name: '文档与代码',
              extensions: [
                'pdf',
                'docx',
                'txt',
                'md',
                'csv',
                'json',
                'py',
                'c',
                'h',
                'cpp',
                'ts',
                'tsx',
                'js',
                'jsx',
                'html',
                'css',
                'xml',
                'yaml',
                'yml',
                'cir',
                'v',
                'sv'
              ]
            }
          ]
        : [
            {
              name: '图片 / 文档 / 代码',
              extensions: [
                'png',
                'jpg',
                'jpeg',
                'webp',
                'gif',
                'pdf',
                'docx',
                'txt',
                'md',
                'csv',
                'json',
                'py',
                'c',
                'h',
                'cpp',
                'ts',
                'tsx',
                'js',
                'jsx',
                'html',
                'css',
                'cir',
                'v',
                'sv'
              ]
            }
          ]

  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: mode === 'image' ? '选择图片附件' : mode === 'document' ? '选择文档附件' : '添加附件',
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
