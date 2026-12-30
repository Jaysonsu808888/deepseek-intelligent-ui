import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import katex from 'katex'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'

export function normalizeLatex(raw: string): string {
  let s = (raw || '').trim()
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

export function normalizeDisplayMath(markdown: string): string {
  const lines = markdown.split(/\r?\n/)
  let inFence = false
  return lines
    .map((line) => {
      const trimmed = line.trim()
      if (trimmed.startsWith('```')) {
        inFence = !inFence
        return line
      }
      if (inFence) return line
      if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
        const inner = trimmed.slice(2, -2).trim()
        return `\n$$\n${inner}\n$$\n`
      }
      if (trimmed.endsWith('$$') && trimmed.length > 2 && !trimmed.startsWith('$$')) {
        const pos = line.lastIndexOf('$$')
        return `${line.slice(0, pos).trimEnd()}\n$$\n`
      }
      if (trimmed.startsWith('$$') && trimmed.length > 2 && !trimmed.endsWith('$$')) {
        return `$$\n${trimmed.slice(2).trimStart()}`
      }
      // Protect inline backtick code spans while converting \[...\] and \(...\)
      const segments = line.split(/(`[^`]*`)/g)
      return segments
        .map((seg, idx) => {
          if (idx % 2 === 1) return seg
          const displayConverted = seg.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => {
            return `\n$$\n${inner.trim()}\n$$\n`
          })
          let normalizedSeg = displayConverted.replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => {
            return `$${inner.trim()}$`
          })
          // Prevent raw `|` inside inline math `$...$` from breaking GFM table columns
          if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
            normalizedSeg = normalizedSeg.replace(/\$([^$]+)\$/g, (_m, inner: string) => {
              return `$${inner.replace(/\|/g, '\\vert ')}$`
            })
          }
          return normalizedSeg
        })
        .join('')
    })
    .join('\n')
}

export const MarkdownBlock: React.FC<{ text: string }> = ({ text }) => (
  <div className="md-prose text-[14.5px] leading-[1.72] text-[var(--ink-primary)]">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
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
    throwOnError: false
  })
  return (
    <div className="my-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-[var(--ink-primary)]">
      {title && <div className="mb-1.5 text-[12px] font-medium text-[var(--ink-primary)]/85">{title}</div>}
      <div className="overflow-x-auto py-1 text-center" dangerouslySetInnerHTML={{ __html: html }} />
      {note && <div className="mt-1.5 text-[12px] text-[var(--ink-secondary)]">{note}</div>}
    </div>
  )
}

export const Callout: React.FC<{
  title?: string
  tone?: 'neutral' | 'info' | 'warn'
  body?: string
  children?: React.ReactNode
}> = ({ title, tone = 'neutral', body, children }) => {
  const toneClass =
    tone === 'warn'
      ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#78350F] dark:border-[#78350F] dark:bg-[#2C2314] dark:text-[#FCD34D]'
      : tone === 'info'
        ? 'border-[#DBEAFE] bg-[#F8FAFC] text-[#1E3A8A] dark:border-[#1E3A8A] dark:bg-[#1A2436] dark:text-[#93C5FD]'
        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
  const Icon = tone === 'warn' ? AlertTriangle : Info

  return (
    <div className={`my-3 rounded-xl border px-4 py-3 text-[13.5px] leading-relaxed ${toneClass}`}>
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 opacity-85" />
        <div className="min-w-0 flex-1">
          {title && <div className="mb-1 font-semibold">{title}</div>}
          {body && <div className="opacity-90">{body}</div>}
          {children}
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
      <div className="mt-1 text-[14px] font-semibold text-[var(--ink-primary)]">{question}</div>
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
              <span className="flex-1">{text}</span>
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
          {explanation ? ` ${explanation}` : ''}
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
