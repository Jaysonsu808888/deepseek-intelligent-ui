import React from 'react'
import katex from 'katex'
import { InlineMathText, normalizeLatex } from './RichBlocks'

export interface TruthTableProps {
  title?: string
  inputs: string[]
  outputs: string[]
  rows: Array<Array<string | number>>
  expression?: string
  note?: string
}

function renderCellBadge(raw: string | number): React.ReactNode {
  const s = String(raw).trim()
  if (s === '1' || s === 'H') {
    return (
      <span className="inline-flex h-5 min-w-[24px] items-center justify-center rounded bg-[var(--accent-bg)] px-1.5 font-mono text-[12px] font-semibold text-[var(--accent-fg)]">
        {s}
      </span>
    )
  }
  if (s === '0' || s === 'L') {
    return (
      <span className="inline-flex h-5 min-w-[24px] items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 font-mono text-[12px] text-[var(--ink-secondary)]">
        {s}
      </span>
    )
  }
  if (s === 'X' || s === 'Z' || s === '↑' || s === '↓') {
    return (
      <span className="inline-flex h-5 min-w-[24px] items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 font-mono text-[12px] font-medium text-[var(--ink-primary)]">
        {s}
      </span>
    )
  }
  return <InlineMathText text={s} />
}

export const TruthTable: React.FC<TruthTableProps> = ({
  title,
  inputs,
  outputs,
  rows,
  expression,
  note
}) => {
  const totalCols = inputs.length + outputs.length

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      {(title || expression) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
          <div className="text-[13px] font-semibold text-[var(--ink-primary)]">{title || '逻辑真值表'}</div>
          {expression && (
            <span
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-0.5 text-[12.5px] text-[var(--ink-primary)]"
              dangerouslySetInnerHTML={{
                __html: katex.renderToString(normalizeLatex(expression), {
                  displayMode: false,
                  strict: false,
                  throwOnError: false
                })
              }}
            />
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center text-[13px]">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
              {inputs.map((inp, idx) => (
                <th
                  key={`in-${idx}`}
                  className={`whitespace-nowrap px-4 py-2.5 font-semibold text-[var(--ink-primary)] ${
                    idx === inputs.length - 1 ? 'border-r-2 border-[var(--border-strong)]' : 'border-r border-[var(--border-hairline)]'
                  }`}
                >
                  <InlineMathText text={inp} />
                </th>
              ))}
              {outputs.map((out, idx) => (
                <th
                  key={`out-${idx}`}
                  className="whitespace-nowrap border-r border-[var(--border-hairline)] bg-[var(--bg-hover)]/45 px-4 py-2.5 font-semibold text-[var(--ink-primary)] last:border-r-0"
                >
                  <InlineMathText text={out} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={`r-${rIdx}`}
                className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-subtle)]/60"
              >
                {Array.from({ length: totalCols }, (_, cIdx) => {
                  const isLastInput = cIdx === inputs.length - 1
                  const isOutput = cIdx >= inputs.length
                  return (
                    <td
                      key={`c-${cIdx}`}
                      className={`px-4 py-2 ${
                        isLastInput
                          ? 'border-r-2 border-[var(--border-strong)]'
                          : cIdx < totalCols - 1
                            ? 'border-r border-[var(--border-hairline)]'
                            : ''
                      } ${isOutput ? 'bg-[var(--bg-subtle)]/40' : ''}`}
                    >
                      {row[cIdx] !== undefined ? renderCellBadge(row[cIdx]) : '—'}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && (
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-4 py-2 text-[12px] text-[var(--ink-secondary)]">
          <InlineMathText text={note} />
        </div>
      )}
    </div>
  )
}
