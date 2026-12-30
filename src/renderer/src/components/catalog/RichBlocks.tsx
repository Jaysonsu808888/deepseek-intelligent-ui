import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import katex from 'katex'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'

/**
 * Expands standalone single-line `$$...$$` paragraphs into multi-line display math blocks
 * so remark-math v6 reliably renders centered block equations with card styling.
 */
function normalizeDisplayMath(markdown: string): string {
  const lines = markdown.split(/\r?\n/)
  let inFence = false
  return lines
    .map((line) => {
      const trimmed = line.trim()
      if (trimmed.startsWith('```')) {
        inFence = !inFence
        return line
      }
      if (!inFence && trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
        const inner = trimmed.slice(2, -2).trim()
        return `\n$$\n${inner}\n$$\n`
      }
      return line
    })
    .join('\n')
}

export const MarkdownBlock: React.FC<{ text: string }> = ({ text }) => (
  <div className="md-prose text-[14.5px] leading-[1.72] text-[#111827]">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={{
        table: ({ children }) => (
          <div className="my-3 overflow-x-auto rounded-xl border border-[#E5E7EB]">
            <table className="w-full border-collapse text-left text-[13px]">{children}</table>
          </div>
        ),
        thead: ({ children }) => (
          <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB]">{children}</thead>
        ),
        th: ({ children }) => (
          <th className="whitespace-nowrap px-3.5 py-2 font-semibold text-[#111827]">{children}</th>
        ),
        td: ({ children }) => (
          <td className="border-t border-[#F3F4F6] px-3.5 py-2 text-[#374151]">{children}</td>
        ),
        pre: ({ children }) => (
          <pre className="my-3 overflow-x-auto rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-[12.5px] leading-relaxed text-[#111827]">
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
            <code className="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[12.5px] text-[#111827]">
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
  const html = katex.renderToString(latex, {
    displayMode: true,
    throwOnError: false
  })
  return (
    <div className="my-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3">
      {title && <div className="mb-1.5 text-[12px] font-medium text-[#6B7280]">{title}</div>}
      <div className="overflow-x-auto py-1 text-center" dangerouslySetInnerHTML={{ __html: html }} />
      {note && <div className="mt-1.5 text-[12px] text-[#6B7280]">{note}</div>}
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
      ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#78350F]'
      : tone === 'info'
        ? 'border-[#DBEAFE] bg-[#F8FAFC] text-[#1E3A8A]'
        : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#111827]'
  const Icon = tone === 'warn' ? AlertTriangle : Info

  return (
    <div className={`my-3 rounded-xl border px-4 py-3 text-[13.5px] leading-relaxed ${toneClass}`}>
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 opacity-80" />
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
    <div className="my-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
      <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6B7280]">随堂自测</div>
      <div className="mt-1 text-[14px] font-semibold text-[#111827]">{question}</div>
      <div className="mt-3 space-y-2">
        {options.map((opt, idx) => {
          const text = typeof opt === 'string' ? opt : opt.text
          const picked = selected === idx
          let style = 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#111827]'
          if (selected !== null) {
            if (idx === answerIndex) style = 'border-[#111827] bg-[#F3F4F6] text-[#111827] font-medium'
            else if (picked) style = 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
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
              {selected !== null && idx === answerIndex && <CheckCircle2 className="h-4 w-4 text-[#111827]" />}
              {picked && idx !== answerIndex && <XCircle className="h-4 w-4 text-[#DC2626]" />}
            </button>
          )
        })}
      </div>
      {selected !== null && (
        <div className="mt-3 rounded-lg bg-[#F9FAFB] px-3 py-2 text-[12.5px] leading-relaxed text-[#374151]">
          <strong className="text-[#111827]">{isCorrect ? '回答正确。' : `正确答案是 ${String.fromCharCode(65 + answerIndex)}。`}</strong>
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
    <div className="my-3 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
      <div className="flex flex-wrap gap-1 border-b border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2">
        {tabs.map((tab, idx) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setActive(idx)}
            className={`rounded-lg px-3 py-1 text-[12.5px] font-medium transition-colors ${
              active === idx
                ? 'bg-[#111827] text-white'
                : 'text-[#4B5563] hover:bg-[#ECECEC] hover:text-[#111827]'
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
