import React from 'react'
import katex from 'katex'
import { InlineMathText, normalizeLatex } from './RichBlocks'

export interface CompareColumn {
  title: string
  badge?: string
  summary?: string
  points?: string[]
  formula?: string
}

export const ComparePanel: React.FC<{
  title?: string
  columns: CompareColumn[]
}> = ({ title, columns }) => {
  const gridCols =
    columns.length >= 4
      ? 'md:grid-cols-2 lg:grid-cols-4'
      : columns.length === 3
        ? 'md:grid-cols-3'
        : 'md:grid-cols-2'

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      {title && (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[13px] font-semibold text-[var(--ink-primary)]">
          {title}
        </div>
      )}
      <div className={`grid grid-cols-1 gap-3 p-3.5 ${gridCols}`}>
        {columns.map((col, idx) => (
          <div
            key={`${col.title}-${idx}`}
            className="flex flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-[14px] font-semibold leading-snug text-[var(--ink-primary)]">{col.title}</h4>
              {col.badge && (
                <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                  {col.badge}
                </span>
              )}
            </div>
            {col.summary && (
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-primary)]/85">
                <InlineMathText text={col.summary} />
              </p>
            )}
            {col.formula && (
              <div
                className="my-2 overflow-x-auto rounded-md bg-[var(--bg-subtle)] px-3 py-2 text-center text-[13px] text-[var(--ink-primary)]"
                dangerouslySetInnerHTML={{
                  __html: katex.renderToString(normalizeLatex(col.formula), {
                    strict: false,
                    throwOnError: false,
                    displayMode: false
                  })
                }}
              />
            )}
            {col.points && col.points.length > 0 && (
              <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-[var(--ink-primary)]">
                {col.points.map((pt, pIdx) => (
                  <li key={pIdx} className="flex items-start gap-2">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ink-primary)]" />
                    <span>
                      <InlineMathText text={pt} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export const DataTable: React.FC<{
  title?: string
  columns: string[]
  rows: Array<Array<string | number>>
}> = ({ title, columns, rows }) => (
  <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
    {title && (
      <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[13px] font-semibold text-[var(--ink-primary)]">
        {title}
      </div>
    )}
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
            {columns.map((col, idx) => (
              <th key={idx} className="whitespace-nowrap px-4 py-2.5 font-semibold text-[var(--ink-primary)]">
                <InlineMathText text={col} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-subtle)]"
            >
              {columns.map((_col, cIdx) => (
                <td
                  key={cIdx}
                  className={`px-4 py-2.5 leading-relaxed ${
                    cIdx === 0 ? 'font-medium text-[var(--ink-primary)]' : 'text-[var(--ink-primary)]/90'
                  }`}
                >
                  {row[cIdx] !== undefined ? <InlineMathText text={String(row[cIdx])} /> : '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)
