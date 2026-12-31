import React from 'react'
import katex from 'katex'
import {
  SYMBOL_TABLE_PRESET_LABELS,
  SYMBOL_TABLE_PRESETS,
  type SymbolTableEntry,
  type SymbolTablePreset
} from '@shared/ui-engine/symbolCatalog'
import { InlineMathText, normalizeLatex } from './RichBlocks'
import { CircuitSymbolGlyph } from './symbols/circuitSymbols'

export interface SymbolTableProps {
  title?: string
  preset?: SymbolTablePreset
  columns?: number
  items?: SymbolTableEntry[]
}

export const SymbolTable: React.FC<SymbolTableProps> = ({
  title,
  preset,
  columns = 2,
  items
}) => {
  const entries = [
    ...(preset && SYMBOL_TABLE_PRESETS[preset] ? SYMBOL_TABLE_PRESETS[preset] : []),
    ...(items || [])
  ]
  const resolvedTitle = title || (preset ? SYMBOL_TABLE_PRESET_LABELS[preset] : '常用符号与图例')

  if (entries.length === 0) return null

  const gridClass =
    columns >= 3
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : columns === 1
        ? 'grid-cols-1'
        : 'grid-cols-1 md:grid-cols-2'

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
        <span className="text-[13px] font-semibold text-[var(--ink-primary)]">{resolvedTitle}</span>
        <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
          标准符号库
        </span>
      </div>
      <div className={`grid gap-2.5 p-3.5 ${gridClass}`}>
        {entries.map((entry, idx) => (
          <div
            key={`${entry.name}-${idx}`}
            className="flex items-center gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3 py-2"
          >
            <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1">
              {entry.symbolId ? (
                <CircuitSymbolGlyph kind={entry.symbolId} width={72} height={42} />
              ) : entry.latex ? (
                <span
                  className="overflow-hidden text-[13px] text-[var(--ink-primary)]"
                  dangerouslySetInnerHTML={{
                    __html: katex.renderToString(normalizeLatex(entry.latex), {
                      displayMode: false,
                      strict: false,
                      throwOnError: false
                    })
                  }}
                />
              ) : (
                <span className="text-center font-mono text-[12px] font-semibold text-[var(--ink-primary)]">
                  {entry.symbol || '—'}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13px] font-semibold text-[var(--ink-primary)]">{entry.name}</span>
                {entry.unit && (
                  <span className="rounded bg-[var(--bg-main)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-secondary)] border border-[var(--border-hairline)]">
                    <InlineMathText text={entry.unit} />
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[12px] leading-snug text-[var(--ink-secondary)]">
                <InlineMathText text={entry.meaning} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
