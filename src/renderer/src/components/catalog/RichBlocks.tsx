import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import katex from 'katex'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'

export function normalizeLatex(raw: string): string {
  // Recover historical control chars BEFORE trim() because trim() strips \x0c (\f), \x09 (\t), \x0d (\r)
  let s = (raw || '')
    .replace(/\x08([A-Za-z]+)/g, '\\b$1')
    .replace(/\x0c([A-Za-z]+)/g, '\\f$1')
    .replace(/\x09([A-Za-z]+)/g, '\\t$1')
    .replace(/\x0d([A-Za-z]+)/g, '\\r$1')
    .trim()
  if (s.startsWith('$$') && s.endsWith('$$') && s.length > 4) {
    s = s.slice(2, -2).trim()
  } else if (s.startsWith('\\[') && s.endsWith('\\]') && s.length > 4) {
    s = s.slice(2, -2).trim()
  } else if (s.startsWith('\\(') && s.endsWith('\\)') && s.length > 4) {
    s = s.slice(2, -2).trim()
  } else if (s.startsWith('$') && s.endsWith('$') && s.length > 2 && !s.slice(1, -1).includes('$')) {
    s = s.slice(1, -1).trim()
  }
  // Collapse accidental double-escaped LaTeX command prefixes (e.g. \\frac -> \frac)
  // while leaving row breaks like `\\ ` or `\\\n` intact.
  s = s.replace(/\\\\([A-Za-z]+)/g, '\\$1')
  return s
}

const BARE_BRACKET_LATEX_CMD_RE =
  /\\(?:frac|boxed|parallel|approx|cdot|times|sqrt|sum|int|left|right|beta|alpha|gamma|omega|pi|Delta|Sigma|text|dot|hat|bar|vec|quad|le|ge|neq|pm|mp|infty|partial|nabla|mathrm|mathbf)\b/

const BARE_LATEX_ENV_RE =
  /^\\begin\{(equation\*?|align\*?|gather\*?|multline\*?|cases)\}/

function countPrecedingBackslashes(s: string, pos: number): number {
  let count = 0
  let p = pos - 1
  while (p >= 0 && s[p] === '\\') {
    count++
    p--
  }
  return count
}

function isLineTableRow(src: string, pos: number): boolean {
  const lineStart = src.lastIndexOf('\n', pos - 1) + 1
  const nextNl = src.indexOf('\n', pos)
  const lineEnd = nextNl === -1 ? src.length : nextNl
  const trimmed = src.slice(lineStart, lineEnd).trim()
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length >= 2
}

function appendDisplayBlock(out: string, inner: string): string {
  const clean = inner.trim()
  if (!clean) return out
  let prefix = ''
  if (out.length > 0 && !out.endsWith('\n\n')) {
    prefix = out.endsWith('\n') ? '\n' : '\n\n'
  }
  return `${out}${prefix}$$\n${clean}\n$$\n\n`
}

function escapeTablePipe(inner: string): string {
  return inner.replace(/\|/g, '\\vert ')
}

const CODE_SUBSCRIPT_BLOCKLIST = new Set([
  'id',
  'pos',
  'key',
  'url',
  'uri',
  'dir',
  'map',
  'set',
  'len',
  'num',
  'str',
  'obj',
  'arr',
  'val',
  'idx',
  'cnt',
  'tmp',
  'err',
  'msg',
  'res',
  'req',
  'src',
  'dst',
  'ctx',
  'cfg',
  'env',
  'log',
  'opt',
  'arg',
  'fmt',
  'buf',
  'ptr',
  'col',
  'row',
  'top',
  'end',
  'raw',
  'old',
  'new',
  'box',
  'tag',
  'btn',
  'img',
  'svg',
  'dom',
  'css',
  'nav',
  'bar',
  'tab',
  'app',
  'win',
  'pid',
  'uid',
  'gid',
  'ext',
  'ver',
  'bak',
  'api',
  'doc',
  'pdf',
  'zip',
  'var',
  'bg',
  'fg',
  'px',
  'em',
  'ok',
  'fn',
  'cb'
])

function formatBareSubscript(base: string, sub: string, prime: string): string {
  const formattedSub = sub.length >= 2 ? `{${sub}}` : sub
  return `${base}_${formattedSub}${prime}`
}

function formatBareChainToLatex(chain: string): string {
  return chain
    .replace(/\s*(?:\/\/|\|\|)\s*/g, ' \\parallel ')
    .replace(/([A-Za-z])_([A-Za-z0-9]{1,3})('?)/g, (_m, b: string, sub: string, p: string) =>
      formatBareSubscript(b, sub, p)
    )
    .replace(/\s*≈\s*/g, ' \\approx ')
    .replace(/\s*=\s*/g, ' = ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Promotes bare engineering subscripts (e.g. `r_ce`, `R_L'`, `V_CC`, `g_m`),
 * parallel resistance equations (e.g. `R_o = R_8 // r_ce`, `R_8 || R_L`),
 * and bare superscripts / scientific notation (`10^4`, `10^{-3}`, `10^-6`, `s^2`)
 * in plain-text segments to inline `$...$` KaTeX math.
 *
 * Strictly protects URLs, markdown link targets, inline code spans, and
 * snake_case programming identifiers (like `view_state`, `api_key`, `a_id`, `x_pos`).
 */
export function promoteBareMathScripts(plainText: string): string {
  if (!plainText || (!plainText.includes('_') && !plainText.includes('^'))) {
    return plainText
  }

  const stash: string[] = []
  const save = (value: string): string => {
    const idx = stash.push(value) - 1
    return `\uE000${idx}\uE001`
  }

  // 1. Protect inline code spans, markdown link/image targets, and bare URLs
  let s = plainText
    .replace(/`[^`\n]+`/g, (m) => save(m))
    .replace(/\]\([^)\n]+\)/g, (m) => save(m))
    .replace(/\b(?:https?|ftp):\/\/[^\s)>"'，。；！？、]+/gi, (m) => save(m))
    .replace(/\bwww\.[^\s)>"'，。；！？、]+/gi, (m) => save(m))

  // 2. Promote bare engineering equations / parallel chains containing at least one subscript token
  //    e.g. `R_o = R_8 // r_ce`, `R_8 || R_L`, `R_o = R_8`, `R_L' = R_4 // R_6`
  const subTokSrc = "[A-Za-z]_[A-Za-z0-9]{1,3}'?"
  const termTokSrc = "(?:[A-Za-z]_[A-Za-z0-9]{1,3}'?|[A-Za-z]'?|\\d+(?:\\.\\d+)?)"
  const chainRe = new RegExp(
    `(?<![A-Za-z0-9_\\\\$\\uE000])(${termTokSrc}(?:\\s*(?:=|≈|\\/\\/|\\|\\|)\\s*${termTokSrc})+)(?![A-Za-z0-9_\\\\$\\uE001])`,
    'g'
  )
  const hasSubTokRe = new RegExp(subTokSrc)
  const invalidCodeSubInChainRe = /(?<![A-Za-z0-9_])[A-Za-z]_([A-Za-z0-9]{2,3})(?![A-Za-z0-9_])/g

  s = s.replace(chainRe, (full) => {
    if (!hasSubTokRe.test(full)) return full
    // Ensure it is not a snake_case variable assignment like `a_id = 1`
    invalidCodeSubInChainRe.lastIndex = 0
    let subMatch: RegExpExecArray | null
    while ((subMatch = invalidCodeSubInChainRe.exec(full)) !== null) {
      if (CODE_SUBSCRIPT_BLOCKLIST.has(subMatch[1].toLowerCase())) {
        return full
      }
    }
    return save(`$${formatBareChainToLatex(full)}$`)
  })

  // 3. Promote standalone bare engineering subscripts like `r_ce`, `R_L'`, `V_CC`, `g_m`
  const standaloneSubRe = /(?<![A-Za-z0-9_\\$\uE000])([A-Za-z])_([A-Za-z0-9]{1,3})('?)(?![A-Za-z0-9_\\$\uE001])/g
  s = s.replace(standaloneSubRe, (full, base: string, sub: string, prime: string) => {
    if (sub.length >= 2 && CODE_SUBSCRIPT_BLOCKLIST.has(sub.toLowerCase())) {
      return full
    }
    // Avoid promoting lowercase `a_ref` / `x_min` while allowing `V_ref`, `R_in`, `Z_out`, `V_min`, `I_max`
    if (
      base === base.toLowerCase() &&
      /^(?:min|max|avg|sum|ref|in|out)$/i.test(sub) &&
      !/^[virczft]$/.test(base)
    ) {
      return full
    }
    return save(`$${formatBareSubscript(base, sub, prime)}$`)
  })

  // 4. Promote bare superscripts / scientific notation: `10^4`, `10^{-3}`, `10^-6`, `s^2`
  const supRe = /(?<![A-Za-z0-9_\\$\uE000])(\d+|[A-Za-z])\^(\{[^}\s]+\}|-?\d+|[A-Za-z])(?![A-Za-z0-9_\\$\uE001])/g
  s = s.replace(supRe, (_full, base: string, exp: string) => {
    const cleanExp = exp.startsWith('{') && exp.endsWith('}')
      ? exp
      : exp.length > 1
        ? `{${exp}}`
        : exp
    return save(`$${base}^${cleanExp}$`)
  })

  // Restore stashed segments (expand nested placeholders if any)
  for (let pass = 0; pass < 2 && s.includes('\uE000'); pass++) {
    s = s.replace(/\uE000(\d+)\uE001/g, (_m, idxStr: string) => stash[Number(idxStr)] ?? '')
  }

  return s
}

/**
 * Whole-document math normalizer:
 * - Preserves fenced code blocks (``` / ~~~) and inline backtick code spans untouched.
 * - Converts single-line AND multi-line \[...\] and \(...\) into remark-math delimiters.
 * - Normalizes inline/un-newlined $$...$$ blocks and bare top-level LaTeX environments.
 * - Safely rescues bare `[ \boxed{...} ]` / `[ R_{i2}=...\parallel... ]` equations while
 *   never touching Markdown links `[text](url)`, citations `[1]`, or checkboxes.
 * - Escapes raw `|` inside inline math on GFM table rows so table columns stay intact.
 * - Promotes bare engineering subscripts, parallel chains, and superscripts in plain text.
 */
export function normalizeDisplayMath(markdown: string): string {
  if (!markdown) return ''
  const src = markdown.replace(/\r\n/g, '\n')
  const len = src.length
  let out = ''
  let plainBuf = ''
  let i = 0

  const flushPlain = () => {
    if (!plainBuf) return
    out += promoteBareMathScripts(plainBuf)
    plainBuf = ''
  }

  while (i < len) {
    // 1. Fenced code blocks at start of line (``` or ~~~)
    if (i === 0 || src[i - 1] === '\n') {
      const fenceStart = src.slice(i).match(/^( {0,3})(`{3,}|~{3,})/)
      if (fenceStart) {
        flushPlain()
        const fenceChar = fenceStart[2][0]
        const fenceLen = fenceStart[2].length
        const lineEnd = src.indexOf('\n', i)
        if (lineEnd === -1) {
          out += src.slice(i)
          break
        }
        let cursor = lineEnd + 1
        let closedEnd = len
        const closeRe = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*(?:\\n|$)`)
        while (cursor < len) {
          const nextNl = src.indexOf('\n', cursor)
          const rowEnd = nextNl === -1 ? len : nextNl + 1
          if (closeRe.test(src.slice(cursor, rowEnd))) {
            closedEnd = rowEnd
            break
          }
          cursor = rowEnd
        }
        out += src.slice(i, closedEnd)
        i = closedEnd
        continue
      }
    }

    // 2. Inline code spans (supports arbitrary backtick run length)
    if (src[i] === '`' && countPrecedingBackslashes(src, i) % 2 === 0) {
      flushPlain()
      let ticks = 1
      while (i + ticks < len && src[i + ticks] === '`') ticks++
      const marker = '`'.repeat(ticks)
      let search = i + ticks
      let closeIdx = -1
      while (search < len) {
        const idx = src.indexOf(marker, search)
        if (idx === -1) break
        const beforeOk = idx === 0 || src[idx - 1] !== '`'
        const afterOk = idx + ticks >= len || src[idx + ticks] !== '`'
        if (beforeOk && afterOk) {
          closeIdx = idx
          break
        }
        search = idx + 1
      }
      if (closeIdx !== -1) {
        out += src.slice(i, closeIdx + ticks)
        i = closeIdx + ticks
      } else {
        out += marker
        i += ticks
      }
      continue
    }

    // 3. Single-line and multi-line \[ ... \]
    if (src[i] === '\\' && src[i + 1] === '[' && countPrecedingBackslashes(src, i) % 2 === 0) {
      let closeIdx = -1
      let p = i + 2
      while (p < len - 1) {
        if (src[p] === '\\' && src[p + 1] === ']' && countPrecedingBackslashes(src, p) % 2 === 0) {
          closeIdx = p
          break
        }
        p++
      }
      if (closeIdx !== -1) {
        flushPlain()
        const inner = src.slice(i + 2, closeIdx)
        if (isLineTableRow(src, i)) {
          out += `$${escapeTablePipe(inner.replace(/\n/g, ' ').trim())}$`
        } else {
          out = appendDisplayBlock(out, inner)
        }
        i = closeIdx + 2
        // Trim extra leading spaces immediately following a promoted display block
        if (!isLineTableRow(src, Math.max(0, closeIdx))) {
          while (i < len && (src[i] === ' ' || src[i] === '\t')) i++
        }
        continue
      }
    }

    // 4. Single-line and multi-line \( ... \)
    if (src[i] === '\\' && src[i + 1] === '(' && countPrecedingBackslashes(src, i) % 2 === 0) {
      let closeIdx = -1
      let p = i + 2
      while (p < len - 1) {
        if (src[p] === '\\' && src[p + 1] === ')' && countPrecedingBackslashes(src, p) % 2 === 0) {
          closeIdx = p
          break
        }
        p++
      }
      if (closeIdx !== -1) {
        flushPlain()
        const inner = src.slice(i + 2, closeIdx).replace(/\n/g, ' ').trim()
        out += `$${isLineTableRow(src, i) ? escapeTablePipe(inner) : inner}$`
        i = closeIdx + 2
        continue
      }
    }

    // 5. $$ ... $$ display math blocks (including inline/un-newlined forms)
    if (src[i] === '$' && src[i + 1] === '$' && countPrecedingBackslashes(src, i) % 2 === 0) {
      let closeIdx = -1
      let p = i + 2
      while (p < len - 1) {
        if (src[p] === '$' && src[p + 1] === '$' && countPrecedingBackslashes(src, p) % 2 === 0) {
          closeIdx = p
          break
        }
        p++
      }
      if (closeIdx !== -1) {
        flushPlain()
        const inner = src.slice(i + 2, closeIdx)
        if (isLineTableRow(src, i)) {
          out += `$${escapeTablePipe(inner.replace(/\n/g, ' ').trim())}$`
        } else {
          out = appendDisplayBlock(out, inner)
        }
        i = closeIdx + 2
        while (i < len && (src[i] === ' ' || src[i] === '\t')) i++
        continue
      }
    }

    // 6. Inline $ ... $ (preserve untouched, only escape raw `|` on GFM table rows)
    if (src[i] === '$' && src[i + 1] !== '$' && countPrecedingBackslashes(src, i) % 2 === 0) {
      let closeIdx = -1
      let p = i + 1
      while (p < len && src[p] !== '\n') {
        if (src[p] === '$' && countPrecedingBackslashes(src, p) % 2 === 0) {
          closeIdx = p
          break
        }
        p++
      }
      if (closeIdx !== -1 && closeIdx > i + 1) {
        flushPlain()
        const inner = src.slice(i + 1, closeIdx)
        out += `$${isLineTableRow(src, i) ? escapeTablePipe(inner) : inner}$`
        i = closeIdx + 1
        continue
      }
    }

    // 7. Bare top-level LaTeX environments (\begin{equation|align|gather|multline|cases}...\end{...})
    if (src[i] === '\\' && src.startsWith('\\begin{', i) && countPrecedingBackslashes(src, i) % 2 === 0) {
      const envMatch = src.slice(i).match(BARE_LATEX_ENV_RE)
      if (envMatch) {
        const envName = envMatch[1]
        const endToken = `\\end{${envName}}`
        const endIdx = src.indexOf(endToken, i + envMatch[0].length)
        if (endIdx !== -1) {
          flushPlain()
          const fullEnv = src.slice(i, endIdx + endToken.length)
          out = appendDisplayBlock(out, fullEnv)
          i = endIdx + endToken.length
          while (i < len && (src[i] === ' ' || src[i] === '\t')) i++
          continue
        }
      }
    }

    // 8. Rescue bare `[ \boxed{...} ]` / `[ R_{i2}=...\parallel... ]` equations
    if (
      src[i] === '[' &&
      i + 1 < len &&
      /[ \t\n]/.test(src[i + 1]) &&
      countPrecedingBackslashes(src, i) % 2 === 0 &&
      (i === 0 || src[i - 1] !== '!')
    ) {
      let depth = 1
      let p = i + 1
      let matched = -1
      while (p < len) {
        // Stop before crossing a blank line to avoid runaway matching
        if (src[p] === '\n' && src[p + 1] === '\n') break
        if (src[p] === '\\' && p + 1 < len) {
          p += 2
          continue
        }
        if (src[p] === '[') {
          depth++
        } else if (src[p] === ']') {
          depth--
          if (depth === 0) {
            matched = p
            break
          }
        }
        p++
      }
      if (matched !== -1) {
        const nextCh = src[matched + 1]
        const inner = src.slice(i + 1, matched)
        const isNotLinkOrRef = nextCh !== '(' && nextCh !== '['
        if (isNotLinkOrRef && BARE_BRACKET_LATEX_CMD_RE.test(inner)) {
          flushPlain()
          if (isLineTableRow(src, i)) {
            out += `$${escapeTablePipe(inner.replace(/\n/g, ' ').trim())}$`
          } else {
            out = appendDisplayBlock(out, inner)
          }
          i = matched + 1
          if (!isLineTableRow(src, Math.max(0, matched))) {
            while (i < len && (src[i] === ' ' || src[i] === '\t')) i++
          }
          continue
        }
      }
    }

    plainBuf += src[i++]
  }

  flushPlain()
  return out
}

const INLINE_MATH_TOKEN_RE =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\$)([^\n$]+?)(?<!\\)\$(?!\$))/g

/**
 * Renders plain text mixed with inline or block LaTeX delimiters (and bare
 * engineering subscripts / parallel operators / superscripts) via KaTeX.
 * Safe for table cells, callouts, quiz options, timeline entries, and formula notes.
 */
export const InlineMathText: React.FC<{ text: string; className?: string }> = ({
  text,
  className
}) => {
  if (!text) return null
  if (
    !text.includes('$') &&
    !text.includes('\\(') &&
    !text.includes('\\[') &&
    !text.includes('_') &&
    !text.includes('^')
  ) {
    return className ? <span className={className}>{text}</span> : <>{text}</>
  }

  const parts: React.ReactNode[] = []
  let lastIndex = 0
  INLINE_MATH_TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  const pushPlain = (segment: string) => {
    if (!segment) return
    const promoted = promoteBareMathScripts(segment)
    if (promoted === segment) {
      parts.push(<React.Fragment key={`t-${keyIdx++}`}>{segment}</React.Fragment>)
      return
    }
    const subRe = /(?<!\\)\$(?!\$)([^\n$]+?)(?<!\\)\$(?!\$)/g
    let subLast = 0
    let subMatch: RegExpExecArray | null
    while ((subMatch = subRe.exec(promoted)) !== null) {
      if (subMatch.index > subLast) {
        parts.push(
          <React.Fragment key={`t-${keyIdx++}`}>{promoted.slice(subLast, subMatch.index)}</React.Fragment>
        )
      }
      const html = katex.renderToString(normalizeLatex(subMatch[1]), {
        displayMode: false,
        strict: false,
        throwOnError: false
      })
      parts.push(<span key={`m-${keyIdx++}`} dangerouslySetInnerHTML={{ __html: html }} />)
      subLast = subMatch.index + subMatch[0].length
    }
    if (subLast < promoted.length) {
      parts.push(<React.Fragment key={`t-${keyIdx++}`}>{promoted.slice(subLast)}</React.Fragment>)
    }
  }

  while ((match = INLINE_MATH_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushPlain(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    const isDisplay = token.startsWith('$$') || token.startsWith('\\[')
    const rawInner = isDisplay || token.startsWith('\\(') ? token.slice(2, -2) : token.slice(1, -1)
    if (!rawInner.trim()) {
      parts.push(<React.Fragment key={`r-${keyIdx++}`}>{token}</React.Fragment>)
    } else {
      const html = katex.renderToString(normalizeLatex(rawInner), {
        displayMode: isDisplay,
        strict: false,
        throwOnError: false
      })
      parts.push(
        <span
          key={`m-${keyIdx++}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )
    }
    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    pushPlain(text.slice(lastIndex))
  }

  return className ? <span className={className}>{parts}</span> : <>{parts}</>
}

export const MarkdownBlock: React.FC<{ text: string }> = ({ text }) => (
  <div className="md-prose text-[14.5px] leading-[1.72] text-[var(--ink-primary)]">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
      components={{
        table: ({ children }) => (
          <div className="my-3 overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
            <table className="w-full border-collapse text-left text-[13px]">{children}</table>
          </div>
        ),
        thead: ({ children }) => (
          <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">{children}</thead>
        ),
        th: ({ children }) => (
          <th className="whitespace-nowrap px-3.5 py-2 font-semibold text-[var(--ink-primary)]">{children}</th>
        ),
        td: ({ children }) => (
          <td className="border-t border-[var(--border-hairline)] px-3.5 py-2 text-[var(--ink-primary)]/90">{children}</td>
        ),
        pre: ({ children }) => (
          <pre className="my-3 overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 text-[12.5px] leading-relaxed text-[var(--ink-primary)]">
            {children}
          </pre>
        ),
        code: ({ className, children, ...props }) => {
          const isBlock = Boolean(className)
          if (isBlock) {
            return (
              <code className={className} {...props}>
                {children}
              </code>
            )
          }
          return (
            <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[12.5px] text-[var(--ink-primary)] border border-[var(--border-hairline)]">
              {children}
            </code>
          )
        }
      }}
    >
      {normalizeDisplayMath(text)}
    </ReactMarkdown>
  </div>
)

export const FormulaBlock: React.FC<{
  title?: string
  latex: string
  note?: string
}> = ({ title, latex, note }) => {
  const html = katex.renderToString(normalizeLatex(latex), {
    displayMode: true,
    strict: false,
    throwOnError: false
  })
  return (
    <div className="my-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-[var(--ink-primary)]">
      {title && <div className="mb-1.5 text-[12px] font-medium text-[var(--ink-primary)]/85">{title}</div>}
      <div className="overflow-x-auto py-1 text-center" dangerouslySetInnerHTML={{ __html: html }} />
      {note && (
        <div className="mt-1.5 text-[12px] text-[var(--ink-secondary)]">
          <InlineMathText text={note} />
        </div>
      )}
    </div>
  )
}

export const Callout: React.FC<{
  title?: string
  tone?: 'neutral' | 'info' | 'warn'
  body?: string
  children?: React.ReactNode
}> = ({ title, tone = 'neutral', body, children }) => {
  const surfaceClass =
    tone === 'warn'
      ? 'border-[#F59E0B]/25 bg-[#FFFBEB]/85 text-[var(--ink-primary)] dark:border-[#FBBF24]/20 dark:bg-[#2C2416]/85'
      : tone === 'info'
        ? 'border-black/[0.08] bg-[#F7F8FA] text-[var(--ink-primary)] dark:border-white/[0.09] dark:bg-[#28292D]'
        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
  const iconPillClass =
    tone === 'warn'
      ? 'bg-[#F59E0B]/15 text-[#B45309] dark:bg-[#FBBF24]/15 dark:text-[#FCD34D]'
      : tone === 'info'
        ? 'bg-black/[0.05] text-[#2563EB] dark:bg-white/[0.08] dark:text-[#7DD3FC]'
        : 'bg-black/[0.05] text-[var(--ink-secondary)] dark:bg-white/[0.08] dark:text-[var(--ink-secondary)]'
  const Icon = tone === 'warn' ? AlertTriangle : Info

  return (
    <div
      className={`my-3.5 rounded-2xl border px-4 py-3.5 text-[13.5px] leading-[1.68] shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] ${surfaceClass}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${iconPillClass}`}
          aria-hidden="true"
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          {title && (
            <div className="mb-1 text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              {title}
            </div>
          )}
          {body && (
            <div className="text-[var(--ink-primary)]/90">
              <InlineMathText text={body} />
            </div>
          )}
          {children && <div className="text-[var(--ink-primary)]/90">{children}</div>}
        </div>
      </div>
    </div>
  )
}

export const QuizCard: React.FC<{
  question: string
  options: Array<string | { id?: string; text: string }>
  answerIndex: number
  explanation?: string
}> = ({ question, options, answerIndex, explanation }) => {
  const [selected, setSelected] = useState<number | null>(null)
  const isCorrect = selected !== null && selected === answerIndex

  return (
    <div className="my-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-4">
      <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">随堂自测</div>
      <div className="mt-1 text-[14px] font-semibold text-[var(--ink-primary)]">
        <InlineMathText text={question} />
      </div>
      <div className="mt-3 space-y-2">
        {options.map((opt, idx) => {
          const text = typeof opt === 'string' ? opt : opt.text
          const picked = selected === idx
          let style =
            'border-[var(--border-hairline)] bg-[var(--bg-main)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
          if (selected !== null) {
            if (idx === answerIndex)
              style = 'border-[var(--ink-primary)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium'
            else if (picked)
              style =
                'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2F1A1A] dark:text-[#FCA5A5]'
          }
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSelected(idx)}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors ${style}`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px]">
                {String.fromCharCode(65 + idx)}
              </span>
              <span className="flex-1">
                <InlineMathText text={text} />
              </span>
              {selected !== null && idx === answerIndex && (
                <CheckCircle2 className="h-4 w-4 text-[var(--ink-primary)]" />
              )}
              {picked && idx !== answerIndex && <XCircle className="h-4 w-4 text-[#DC2626]" />}
            </button>
          )
        })}
      </div>
      {selected !== null && (
        <div className="mt-3 rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
          <strong className="text-[var(--ink-primary)]">
            {isCorrect ? '回答正确。' : `正确答案是 ${String.fromCharCode(65 + answerIndex)}。`}
          </strong>
          {explanation ? (
            <>
              {' '}
              <InlineMathText text={explanation} />
            </>
          ) : (
            ''
          )}
        </div>
      )}
    </div>
  )
}

export const TabsCard: React.FC<{
  tabs: Array<{ label: string; content: string }>
}> = ({ tabs }) => {
  const [active, setActive] = useState(0)
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      <div className="flex flex-wrap gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2">
        {tabs.map((tab, idx) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setActive(idx)}
            className={`rounded-lg px-3 py-1 text-[12.5px] font-medium transition-colors ${
              active === idx
                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="px-4 py-3">
        <MarkdownBlock text={tabs[active]?.content || ''} />
      </div>
    </div>
  )
}
