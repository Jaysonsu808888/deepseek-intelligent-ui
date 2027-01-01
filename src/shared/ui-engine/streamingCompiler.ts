import type { ValidationDiagnostic } from '@shared/types'
import {
  COMPONENT_SCHEMAS,
  CONTAINER_COMPONENTS,
  ESCAPE_HATCH_COMPONENTS,
  FORBIDDEN_DECLARATIVE_PROPS,
  isKnownComponent,
  type ComponentName
} from './schema'
import { checkCompiledSemantics } from './evaluator'

const SKELETON_STREAMING_COMPONENTS = new Set<string>([
  'Flowchart',
  'CircuitDiagram',
  'BlockDiagram',
  'WaveformChart',
  'DataTable',
  'ComparePanel',
  'SymbolTable',
  'TruthTable',
  'Quiz',
  'Timeline',
  'MetricGrid'
])

export type AstNode =
  | { kind: 'markdown'; text: string }
  | { kind: 'streaming-skeleton'; name: ComponentName }
  | {
      kind: 'component'
      name: Exclude<ComponentName, 'HtmlView' | 'SvgView'>
      props: Record<string, unknown>
      children?: AstNode[]
      autoClosed?: boolean
    }
  | {
      kind: 'html-sandbox'
      title?: string
      height: number
      code: string
      autoClosed?: boolean
    }
  | {
      kind: 'svg-sandbox'
      title?: string
      height: number
      viewBox?: string
      code: string
      autoClosed?: boolean
    }

export interface CompiledDocument {
  nodes: AstNode[]
  initialState: Record<string, unknown>
  computedCode: string
  diagnostics: ValidationDiagnostic[]
  hasBlockingErrors: boolean
  fallbackMarkdown: string
  usedComponents: string[]
  isStreaming: boolean
}

export interface CompileOptions {
  isStreaming?: boolean
}

/**
 * Unwraps outer ```ui / ```mdx / ```dil fences if the model wrapped its entire answer.
 */
function unwrapOuterFence(raw: string): string {
  const trimmed = raw.trim()
  const match = trimmed.match(/^```(?:mdx|dil|ui|jsx)?\s*\n([\s\S]*?)```$/i)
  if (match && !match[1].includes('```')) {
    return match[1]
  }
  return raw
}

/**
 * Safely parses a JS object/array/primitive literal WITHOUT eval or Function().
 * Supports standard JSON, single-quoted strings, unquoted keys, trailing commas, and booleans/null/numbers.
 */
export function parseSafeLiteral(input: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const s = input.trim()
  if (!s) return { ok: false, error: 'Empty literal' }

  // Fast path: strict JSON (skip when backslashes appear so LaTeX escapes like \frac, \beta,
  // \text, \neq, \right are not turned into control characters by JSON.parse)
  if (!s.includes('\\')) {
    try {
      return { ok: true, value: JSON.parse(s) }
    } catch {
      // Fall through to recursive-descent JS-literal parser
    }
  }

  let i = 0
  const len = s.length

  const skipWsAndComments = () => {
    while (i < len) {
      const ch = s[i]
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
        i++
      } else if (ch === '/' && s[i + 1] === '/') {
        i += 2
        while (i < len && s[i] !== '\n') i++
      } else if (ch === '/' && s[i + 1] === '*') {
        i += 2
        while (i < len && !(s[i] === '*' && s[i + 1] === '/')) i++
        i += 2
      } else {
        break
      }
    }
  }

  const parseString = (quote: string): string => {
    i++ // skip opening quote
    let out = ''
    while (i < len) {
      const ch = s[i++]
      if (ch === '\\') {
        if (i >= len) throw new Error('Unterminated escape')
        const esc = s[i++]
        switch (esc) {
          case 'n':
            out += i < len && /[A-Za-z]/.test(s[i]) ? '\\n' : '\n'
            break
          case 'r':
            out += i < len && /[A-Za-z]/.test(s[i]) ? '\\r' : '\r'
            break
          case 't':
            out += i < len && /[A-Za-z]/.test(s[i]) ? '\\t' : '\t'
            break
          case 'b':
            out += i < len && /[A-Za-z]/.test(s[i]) ? '\\b' : '\b'
            break
          case 'f':
            out += i < len && /[A-Za-z]/.test(s[i]) ? '\\f' : '\f'
            break
          case '\\': out += '\\'; break
          case '"': out += '"'; break
          case "'": out += "'"; break
          case '`': out += '`'; break
          case 'u': {
            const hex = s.slice(i, i + 4)
            if (/^[0-9a-fA-F]{4}$/.test(hex)) {
              out += String.fromCharCode(parseInt(hex, 16))
              i += 4
            } else {
              out += '\\u'
            }
            break
          }
          default: out += `\\${esc}`
        }
      } else if (ch === quote) {
        return out
      } else {
        out += ch
      }
    }
    throw new Error('Unterminated string')
  }

  const parseIdentifier = (): string => {
    const start = i
    while (i < len && /[A-Za-z0-9_$]/.test(s[i])) i++
    return s.slice(start, i)
  }

  const parseNumber = (): number => {
    const start = i
    if (s[i] === '-') i++
    while (i < len && /[0-9]/.test(s[i])) i++
    if (s[i] === '.') {
      i++
      while (i < len && /[0-9]/.test(s[i])) i++
    }
    if (s[i] === 'e' || s[i] === 'E') {
      i++
      if (s[i] === '+' || s[i] === '-') i++
      while (i < len && /[0-9]/.test(s[i])) i++
    }
    const rawNum = s.slice(start, i)
    const num = Number(rawNum)
    if (!Number.isFinite(num)) throw new Error(`Invalid number: ${rawNum}`)
    return num
  }

  const parseValue = (): unknown => {
    skipWsAndComments()
    if (i >= len) throw new Error('Unexpected end of input')
    const ch = s[i]

    if (ch === '"' || ch === "'" || ch === '`') {
      return parseString(ch)
    }
    if (ch === '[') {
      i++
      const arr: unknown[] = []
      skipWsAndComments()
      if (s[i] === ']') {
        i++
        return arr
      }
      while (i < len) {
        arr.push(parseValue())
        skipWsAndComments()
        if (s[i] === ',') {
          i++
          skipWsAndComments()
          if (s[i] === ']') {
            i++
            return arr
          }
        } else if (s[i] === ']') {
          i++
          return arr
        } else {
          throw new Error(`Expected ',' or ']' at pos ${i}`)
        }
      }
      throw new Error('Unterminated array')
    }
    if (ch === '{') {
      i++
      const obj: Record<string, unknown> = {}
      skipWsAndComments()
      if (s[i] === '}') {
        i++
        return obj
      }
      while (i < len) {
        skipWsAndComments()
        let key: string
        if (s[i] === '"' || s[i] === "'") {
          key = parseString(s[i])
        } else {
          key = parseIdentifier()
        }
        if (!key) throw new Error(`Expected object key at pos ${i}`)
        skipWsAndComments()
        if (s[i] !== ':') throw new Error(`Expected ':' after key '${key}'`)
        i++
        obj[key] = parseValue()
        skipWsAndComments()
        if (s[i] === ',') {
          i++
          skipWsAndComments()
          if (s[i] === '}') {
            i++
            return obj
          }
        } else if (s[i] === '}') {
          i++
          return obj
        } else {
          throw new Error(`Expected ',' or '}' at pos ${i}`)
        }
      }
      throw new Error('Unterminated object')
    }
    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      return parseNumber()
    }
    const ident = parseIdentifier()
    if (ident === 'true') return true
    if (ident === 'false') return false
    if (ident === 'null') return null
    if (ident === 'undefined') return undefined
    throw new Error(`Unexpected token '${ident || s[i]}' at pos ${i}`)
  }

  try {
    const val = parseValue()
    skipWsAndComments()
    if (i !== len) {
      return { ok: false, error: `Trailing characters at pos ${i}` }
    }
    return { ok: true, value: val }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Parse error' }
  }
}

/**
 * Extracts `{@state ...}` and `{@computed ...}` directive blocks cleanly.
 * Supports balanced braces so JS code inside `{@computed ...}` works reliably.
 */
function extractDirectiveBlocks(
  source: string,
  diagnostics: ValidationDiagnostic[]
): {
  cleaned: string
  initialState: Record<string, unknown>
  computedCode: string
} {
  const initialState: Record<string, unknown> = {}
  const computedChunks: string[] = []
  let out = ''
  let i = 0
  const len = source.length

  const parseStateBody = (body: string) => {
    const trimmed = body.trim()
    if (!trimmed) return

    // Try JSON / object literal first
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const parsed = parseSafeLiteral(trimmed)
      if (parsed.ok && parsed.value && typeof parsed.value === 'object' && !Array.isArray(parsed.value)) {
        Object.assign(initialState, parsed.value as Record<string, unknown>)
        return
      }
    }

    // Parse line-oriented assignments:
    //   R = 1000
    //   const [f, setF] = useState(1000)
    //   mode: "voltage"
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim().replace(/[,;]+$/, '')
      if (!line || line.startsWith('//')) continue

      const hookMatch = line.match(
        /^(?:const|let|var)\s*\[\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:,\s*[A-Za-z_][A-Za-z0-9_]*)?\s*\]\s*=\s*(?:DIL\.)?useState\s*\((.+)\)$/
      )
      if (hookMatch) {
        const parsed = parseSafeLiteral(hookMatch[2])
        if (parsed.ok) {
          initialState[hookMatch[1]] = parsed.value
          continue
        }
      }

      const assignMatch = line.match(/^(?:(?:const|let|var)\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*[:=]\s*(.+)$/)
      if (assignMatch) {
        const parsed = parseSafeLiteral(assignMatch[2])
        if (parsed.ok) {
          initialState[assignMatch[1]] = parsed.value
        } else {
          diagnostics.push({
            code: 'PARSE_ERROR',
            severity: 'warning',
            message: `状态字段 "${assignMatch[1]}" 初始值无法解析：${parsed.error}`
          })
        }
      }
    }
  }

  while (i < len) {
    // Skip fenced code blocks so `{@state ...}` shown as code isn't executed
    if (source.startsWith('```', i) && (i === 0 || source[i - 1] === '\n')) {
      const closeIdx = source.indexOf('\n```', i + 3)
      if (closeIdx === -1) {
        out += source.slice(i)
        break
      }
      const lineEnd = source.indexOf('\n', closeIdx + 4)
      const endPos = lineEnd === -1 ? len : lineEnd + 1
      out += source.slice(i, endPos)
      i = endPos
      continue
    }

    if (source.startsWith('{@state', i) || source.startsWith('{@computed', i)) {
      const isState = source.startsWith('{@state', i)
      const keywordEnd = i + (isState ? '{@state'.length : '{@computed'.length)
      const nextCh = source[keywordEnd]
      if (nextCh === ' ' || nextCh === '\n' || nextCh === '\r' || nextCh === '\t' || nextCh === '}') {
        // Scan balanced braces ignoring strings & comments
        let depth = 1
        let j = keywordEnd
        while (j < len && depth > 0) {
          const ch = source[j]
          if (ch === '"' || ch === "'" || ch === '`') {
            const q = ch
            j++
            while (j < len) {
              if (source[j] === '\\') {
                j += 2
              } else if (source[j] === q) {
                j++
                break
              } else {
                j++
              }
            }
            continue
          }
          if (ch === '/' && source[j + 1] === '/') {
            j += 2
            while (j < len && source[j] !== '\n') j++
            continue
          }
          if (ch === '/' && source[j + 1] === '*') {
            j += 2
            while (j < len && !(source[j] === '*' && source[j + 1] === '/')) j++
            j += 2
            continue
          }
          if (ch === '{') depth++
          else if (ch === '}') depth--
          j++
        }

        if (depth === 0) {
          const body = source.slice(keywordEnd, j - 1)
          if (isState) {
            parseStateBody(body)
          } else {
            const trimmed = body.trim()
            if (trimmed) computedChunks.push(trimmed)
          }
          i = j
          continue
        }
        // Unclosed directive block while streaming — drop tail cleanly
        diagnostics.push({
          code: 'AUTO_CLOSED_TAG',
          severity: 'info',
          message: `检测到未闭合的 ${isState ? '{@state}' : '{@computed}'} 块，已等待流式补全`
        })
        break
      }
    }

    out += source[i++]
  }

  return {
    cleaned: out,
    initialState,
    computedCode: computedChunks.join('\n')
  }
}

/**
 * Finds the end index of a JSX opening tag `<Name ...>` respecting strings and `{...}` braces.
 * Returns { endIndex, selfClosing, attrText } or null if unclosed.
 */
function scanOpeningTag(
  source: string,
  startIdx: number
): { endIndex: number; selfClosing: boolean; attrText: string } | null {
  let i = startIdx
  const len = source.length
  let braceDepth = 0

  while (i < len) {
    const ch = source[i]
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch
      i++
      while (i < len) {
        if (source[i] === '\\') i += 2
        else if (source[i] === q) {
          i++
          break
        } else i++
      }
      continue
    }
    if (ch === '{') {
      braceDepth++
      i++
      continue
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth--
      i++
      continue
    }
    if (braceDepth === 0) {
      if (ch === '/' && source[i + 1] === '>') {
        return {
          endIndex: i + 2,
          selfClosing: true,
          attrText: source.slice(startIdx, i)
        }
      }
      if (ch === '>') {
        return {
          endIndex: i + 1,
          selfClosing: false,
          attrText: source.slice(startIdx, i)
        }
      }
    }
    i++
  }

  return null
}

/**
 * Parses JSX attributes string into a plain props object.
 */
function parseJsxAttributes(
  attrText: string,
  componentName: string,
  diagnostics: ValidationDiagnostic[]
): Record<string, unknown> {
  const props: Record<string, unknown> = {}
  let i = 0
  const len = attrText.length

  const skipWs = () => {
    while (i < len && /\s/.test(attrText[i])) i++
  }

  while (i < len) {
    skipWs()
    if (i >= len) break
    const nameStart = i
    while (i < len && /[A-Za-z0-9_-]/.test(attrText[i])) i++
    const propName = attrText.slice(nameStart, i)
    if (!propName) {
      i++
      continue
    }
    skipWs()
    if (attrText[i] !== '=') {
      props[propName] = true
      continue
    }
    i++ // skip '='
    skipWs()
    const ch = attrText[i]
    if (ch === '"' || ch === "'") {
      const q = ch
      const isLatexProp = propName === 'latex' || propName === 'formula'
      i++
      let val = ''
      while (i < len) {
        if (attrText[i] === '\\' && i + 1 < len) {
          const esc = attrText[i + 1]
          if (esc === q) {
            val += q
          } else if (esc === '\\') {
            if (isLatexProp) {
              const next2 = attrText[i + 2]
              val += next2 && /[A-Za-z]/.test(next2) ? '\\' : '\\\\'
            } else {
              val += '\\'
            }
          } else if (!isLatexProp && esc === 'n' && !(i + 2 < len && /[A-Za-z]/.test(attrText[i + 2]))) {
            val += '\n'
          } else if (!isLatexProp && esc === 't' && !(i + 2 < len && /[A-Za-z]/.test(attrText[i + 2]))) {
            val += '\t'
          } else {
            val += `\\${esc}`
          }
          i += 2
        } else if (attrText[i] === q) {
          i++
          break
        } else {
          val += attrText[i++]
        }
      }
      props[propName] = val
    } else if (ch === '{') {
      let depth = 1
      const exprStart = i + 1
      i++
      while (i < len && depth > 0) {
        const c = attrText[i]
        if (c === '"' || c === "'" || c === '`') {
          const q = c
          i++
          while (i < len) {
            if (attrText[i] === '\\') i += 2
            else if (attrText[i] === q) {
              i++
              break
            } else i++
          }
          continue
        }
        if (c === '{') depth++
        else if (c === '}') depth--
        i++
      }
      const rawExpr = attrText.slice(exprStart, i - 1).trim()
      const parsed = parseSafeLiteral(rawExpr)
      if (parsed.ok) {
        props[propName] = parsed.value
      } else {
        diagnostics.push({
          code: 'INVALID_PROP',
          severity: 'warning',
          component: componentName,
          prop: propName,
          message: `属性 ${componentName}.${propName} 表达式无法解析（${parsed.error}）`
        })
      }
    } else {
      // Bare token fallback
      const valStart = i
      while (i < len && !/\s/.test(attrText[i])) i++
      const bare = attrText.slice(valStart, i)
      const parsed = parseSafeLiteral(bare)
      props[propName] = parsed.ok ? parsed.value : bare
    }
  }

  return props
}

function stripForbiddenProps(
  componentName: string,
  props: Record<string, unknown>,
  diagnostics: ValidationDiagnostic[]
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(props)) {
    if (!ESCAPE_HATCH_COMPONENTS.has(componentName) && FORBIDDEN_DECLARATIVE_PROPS.has(k)) {
      diagnostics.push({
        code: 'STRIPPED_FORBIDDEN_PROP',
        severity: 'warning',
        component: componentName,
        prop: k,
        message: `已剔除声明式组件 <${componentName}> 上的禁止排版/坐标属性 "${k}"`
      })
      continue
    }
    cleaned[k] = v
  }
  return cleaned
}

function isEscapeHatchTruncated(
  code: string,
  autoClosed: boolean
): boolean {
  if (autoClosed) return true
  const trimmed = code.trim()
  if (/<svg\b/i.test(trimmed) && !/<\/svg>/i.test(trimmed)) return true
  if (/<[A-Za-z][^>]*$/.test(trimmed)) return true
  return false
}

function buildFallbackMarkdown(nodes: AstNode[], rawFallback: string): string {
  const mdParts: string[] = []
  const walk = (list: AstNode[]) => {
    for (const node of list) {
      if (node.kind === 'markdown' && node.text.trim()) {
        mdParts.push(node.text.trim())
      } else if (node.kind === 'component') {
        const title = typeof node.props.title === 'string' ? node.props.title : ''
        if (title) mdParts.push(`### ${title}`)
        if (node.name === 'DataTable' && Array.isArray(node.props.columns) && Array.isArray(node.props.rows)) {
          const cols = node.props.columns as string[]
          const rows = node.props.rows as Array<Array<string | number>>
          mdParts.push(`| ${cols.join(' | ')} |`)
          mdParts.push(`| ${cols.map(() => '---').join(' | ')} |`)
          for (const r of rows) {
            mdParts.push(`| ${r.join(' | ')} |`)
          }
        } else if (node.name === 'FormulaBlock' && typeof node.props.latex === 'string') {
          mdParts.push(`$$\n${node.props.latex}\n$$`)
        } else if (node.children) {
          walk(node.children)
        }
      }
    }
  }
  walk(nodes)
  if (mdParts.length > 0) return mdParts.join('\n\n')
  return rawFallback.replace(/\{@(?:state|computed)[\s\S]*?\}/g, '').trim()
}

export function compileMdxDil(rawSource: string, options: CompileOptions = {}): CompiledDocument {
  const isStreaming = Boolean(options.isStreaming)
  const diagnostics: ValidationDiagnostic[] = []
  const usedComponents = new Set<string>()
  let hasBlockingErrors = false

  const unwrapped = unwrapOuterFence(rawSource || '')
  const { cleaned, initialState, computedCode } = extractDirectiveBlocks(unwrapped, diagnostics)

  const parseSegment = (segment: string): AstNode[] => {
    const result: AstNode[] = []
    let mdBuffer = ''
    let i = 0
    const len = segment.length

    const flushMd = () => {
      if (mdBuffer.trim().length > 0) {
        result.push({ kind: 'markdown', text: mdBuffer })
      }
      mdBuffer = ''
    }

    while (i < len) {
      // Preserve fenced markdown code blocks untouched
      if (segment.startsWith('```', i) && (i === 0 || segment[i - 1] === '\n')) {
        const closeIdx = segment.indexOf('\n```', i + 3)
        if (closeIdx === -1) {
          mdBuffer += segment.slice(i)
          break
        }
        const lineEnd = segment.indexOf('\n', closeIdx + 4)
        const endPos = lineEnd === -1 ? len : lineEnd + 1
        mdBuffer += segment.slice(i, endPos)
        i = endPos
        continue
      }

      // Check for PascalCase JSX tag: `<ComponentName ...>`
      if (segment[i] === '<' && i + 1 < len && /[A-Z]/.test(segment[i + 1])) {
        let nameEnd = i + 1
        while (nameEnd < len && /[A-Za-z0-9_]/.test(segment[nameEnd])) nameEnd++
        const tagName = segment.slice(i + 1, nameEnd)
        const afterName = segment[nameEnd]
        const validBoundary =
          afterName === undefined ||
          afterName === ' ' ||
          afterName === '\n' ||
          afterName === '\r' ||
          afterName === '\t' ||
          afterName === '/' ||
          afterName === '>'

        if (validBoundary && isKnownComponent(tagName)) {
          const openTag = scanOpeningTag(segment, nameEnd)
          if (!openTag) {
            // Incomplete tag at streaming tail — hold back quietly while streaming
            if (isStreaming) {
              if (SKELETON_STREAMING_COMPONENTS.has(tagName)) {
                flushMd()
                result.push({ kind: 'streaming-skeleton', name: tagName })
              }
              diagnostics.push({
                code: 'AUTO_CLOSED_TAG',
                severity: 'info',
                component: tagName,
                message: `流式输出中，暂存未闭合标签 <${tagName}>`
              })
              break
            } else {
              hasBlockingErrors = true
              diagnostics.push({
                code: 'PARSE_ERROR',
                severity: 'error',
                component: tagName,
                message: `组件标签 <${tagName}> 未正常闭合`
              })
              mdBuffer += segment.slice(i)
              break
            }
          }

          flushMd()
          const rawProps = parseJsxAttributes(openTag.attrText, tagName, diagnostics)
          const cleanProps = stripForbiddenProps(tagName, rawProps, diagnostics)

          let innerBody = ''
          let autoClosed = false
          let nextIndex = openTag.endIndex

          if (!openTag.selfClosing) {
            const closeMarker = `</${tagName}>`
            const closeIdx = segment.indexOf(closeMarker, openTag.endIndex)
            if (closeIdx === -1) {
              innerBody = segment.slice(openTag.endIndex)
              nextIndex = len
              autoClosed = true
              diagnostics.push({
                code: 'AUTO_CLOSED_TAG',
                severity: isStreaming ? 'info' : 'warning',
                component: tagName,
                message: isStreaming
                  ? `流式自动闭合 <${tagName}>`
                  : `组件 <${tagName}> 缺少结束标签 ${closeMarker}，已自动闭合`
              })
              if (!isStreaming && !ESCAPE_HATCH_COMPONENTS.has(tagName) && !CONTAINER_COMPONENTS.has(tagName)) {
                // Minor warning only
              }
            } else {
              innerBody = segment.slice(openTag.endIndex, closeIdx)
              nextIndex = closeIdx + closeMarker.length
            }
          }

          // Strip accidental ```html / ```svg fences inside escape-hatch body
          const stripInnerCodeFence = (body: string) => {
            const t = body.trim()
            const m = t.match(/^```(?:html|svg|xml)?\s*\n([\s\S]*?)```$/i)
            return m ? m[1].trim() : t
          }

          if (tagName === 'HtmlView') {
            const parsed = COMPONENT_SCHEMAS.HtmlView.safeParse(cleanProps)
            const htmlCode =
              (parsed.success && parsed.data.html ? parsed.data.html : '') ||
              stripInnerCodeFence(innerBody)
            if (!htmlCode.trim() && !isStreaming) {
              hasBlockingErrors = true
              diagnostics.push({
                code: 'INVALID_PROP',
                severity: 'error',
                component: 'HtmlView',
                message: '<HtmlView> 缺少 HTML 内容'
              })
            } else {
              if (!isStreaming && isEscapeHatchTruncated(htmlCode, autoClosed)) {
                hasBlockingErrors = true
                diagnostics.push({
                  code: 'PARSE_ERROR',
                  severity: 'error',
                  component: 'HtmlView',
                  message: '<HtmlView> 内嵌 HTML/SVG 未完整闭合（疑似被截断），触发自动修复'
                })
              }
              usedComponents.add('HtmlView')
              result.push({
                kind: 'html-sandbox',
                title: parsed.success ? parsed.data.title : undefined,
                height: parsed.success ? parsed.data.height : 300,
                code: htmlCode,
                autoClosed
              })
            }
            i = nextIndex
            continue
          }

          if (tagName === 'SvgView') {
            const parsed = COMPONENT_SCHEMAS.SvgView.safeParse(cleanProps)
            const svgCode =
              (parsed.success && parsed.data.svg ? parsed.data.svg : '') ||
              stripInnerCodeFence(innerBody)
            if (!svgCode.trim() && !isStreaming) {
              hasBlockingErrors = true
              diagnostics.push({
                code: 'INVALID_PROP',
                severity: 'error',
                component: 'SvgView',
                message: '<SvgView> 缺少 SVG 内容'
              })
            } else {
              if (!isStreaming && isEscapeHatchTruncated(svgCode, autoClosed)) {
                hasBlockingErrors = true
                diagnostics.push({
                  code: 'PARSE_ERROR',
                  severity: 'error',
                  component: 'SvgView',
                  message: '<SvgView> 内嵌 SVG 未完整闭合（疑似被截断），触发自动修复'
                })
              }
              usedComponents.add('SvgView')
              result.push({
                kind: 'svg-sandbox',
                title: parsed.success ? parsed.data.title : undefined,
                height: parsed.success ? parsed.data.height : 280,
                viewBox: parsed.success ? parsed.data.viewBox : undefined,
                code: svgCode,
                autoClosed
              })
            }
            i = nextIndex
            continue
          }

          // Native declarative component validation
          const schema = COMPONENT_SCHEMAS[tagName]
          const validated = schema.safeParse(cleanProps)
          if (!validated.success) {
            if (isStreaming) {
              diagnostics.push({
                code: 'INVALID_PROP',
                severity: 'info',
                component: tagName,
                message: `流式接收 <${tagName}> 属性中...`
              })
            } else {
              hasBlockingErrors = true
              for (const issue of validated.error.issues) {
                diagnostics.push({
                  code: 'INVALID_PROP',
                  severity: 'error',
                  component: tagName,
                  prop: issue.path.join('.'),
                  message: `<${tagName}> 属性校验失败（${issue.path.join('.') || 'props'}）：${issue.message}`
                })
              }
            }
          } else {
            usedComponents.add(tagName)
            const children =
              CONTAINER_COMPONENTS.has(tagName) && innerBody.trim()
                ? parseSegment(innerBody)
                : undefined
            result.push({
              kind: 'component',
              name: tagName,
              props: validated.data as Record<string, unknown>,
              children,
              autoClosed
            })
          }

          i = nextIndex
          continue
        }

        // Unknown PascalCase component tag — emit warning & skip safely so prose stays clean
        if (validBoundary && tagName.length >= 2 && !isKnownComponent(tagName)) {
          const maybeOpen = scanOpeningTag(segment, nameEnd)
          if (maybeOpen && (tagName.endsWith('Chart') || tagName.endsWith('Panel') || tagName.endsWith('Card') || tagName.endsWith('Box') || tagName.endsWith('Slider') || tagName.endsWith('Diagram'))) {
            diagnostics.push({
              code: 'UNKNOWN_COMPONENT',
              severity: 'warning',
              component: tagName,
              message: `发现未注册组件 <${tagName}>，已忽略`
            })
            if (!isStreaming) hasBlockingErrors = true
            if (maybeOpen.selfClosing) {
              i = maybeOpen.endIndex
              continue
            } else {
              const closeMarker = `</${tagName}>`
              const closeIdx = segment.indexOf(closeMarker, maybeOpen.endIndex)
              i = closeIdx !== -1 ? closeIdx + closeMarker.length : maybeOpen.endIndex
              continue
            }
          }
        }
      }

      mdBuffer += segment[i++]
    }

    flushMd()
    return result
  }

  const nodes = parseSegment(cleaned)
  if (!isStreaming) {
    const semanticDiags = checkCompiledSemantics({
      nodes,
      initialState,
      computedCode,
      isStreaming
    })
    for (const d of semanticDiags) {
      diagnostics.push(d)
      if (d.severity === 'error') {
        hasBlockingErrors = true
      }
    }
  }
  const fallbackMarkdown = buildFallbackMarkdown(nodes, rawSource)

  return {
    nodes,
    initialState,
    computedCode,
    diagnostics,
    hasBlockingErrors,
    fallbackMarkdown,
    usedComponents: Array.from(usedComponents),
    isStreaming
  }
}
