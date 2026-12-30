import React from 'react'
import katex from 'katex'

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
    <div className="my-3 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
      {title && (
        <div className="border-b border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2.5 text-[13px] font-semibold text-[#111827]">
          {title}
        </div>
      )}
      <div className={`grid grid-cols-1 gap-3 p-3.5 ${gridCols}`}>
        {columns.map((col, idx) => (
          <div
            key={`${col.title}-${idx}`}
            className="flex flex-col rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-[14px] font-semibold leading-snug text-[#111827]">{col.title}</h4>
              {col.badge && (
                <span className="shrink-0 rounded-full border border-[#E5E7EB] bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#374151]">
                  {col.badge}
                </span>
              )}
            </div>
            {col.summary && (
              <p className="mt-2 text-[13px] leading-relaxed text-[#4B5563]">{col.summary}</p>
            )}
            {col.formula && (
              <div
                className="my-2 overflow-x-auto rounded-md bg-[#F9FAFB] px-3 py-2 text-center text-[13px]"
                dangerouslySetInnerHTML={{
                  __html: katex.renderToString(col.formula, {
                    throwOnError: false,
                    displayMode: false
                  })
                }}
              />
            )}
            {col.points && col.points.length > 0 && (
              <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-[#1F2937]">
                {col.points.map((pt, pIdx) => (
                  <li key={pIdx} className="flex items-start gap-2">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#111827]" />
                    <span>{pt}</span>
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
  <div className="my-3 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
    {title && (
      <div className="border-b border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2.5 text-[13px] font-semibold text-[#111827]">
        {title}
      </div>
    )}
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
            {columns.map((col, idx) => (
              <th key={idx} className="whitespace-nowrap px-4 py-2.5 font-semibold text-[#111827]">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              className="border-b border-[#F3F4F6] last:border-b-0 hover:bg-[#FAFAFA]"
            >
              {columns.map((_col, cIdx) => (
                <td
                  key={cIdx}
                  className={`px-4 py-2.5 leading-relaxed ${cIdx === 0 ? 'font-medium text-[#111827]' : 'text-[#374151]'}`}
                >
                  {row[cIdx] !== undefined ? String(row[cIdx]) : '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)
