import React, { useState } from 'react'
import { X } from 'lucide-react'
import katex from 'katex'
import {
  BLOCK_NODE_META,
  CIRCUIT_CATEGORY_LABELS,
  CIRCUIT_SYMBOL_META,
  SYMBOL_TABLE_PRESET_LABELS,
  SYMBOL_TABLE_PRESETS,
  type CircuitSymbolCategory,
  type SymbolTablePreset
} from '@shared/ui-engine/symbolCatalog'
import { CircuitSymbolGlyph } from '../catalog/symbols/circuitSymbols'
import { BlockNodeGlyph } from '../catalog/BlockDiagram'
import { InlineMathText, normalizeLatex } from '../catalog/RichBlocks'

interface SymbolLibraryModalProps {
  open: boolean
  onClose: () => void
}

type LibTab = 'circuit' | 'block' | 'symbols'

export const SymbolLibraryModal: React.FC<SymbolLibraryModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<LibTab>('circuit')
  const [circuitCat, setCircuitCat] = useState<'all' | CircuitSymbolCategory>('all')
  const [symbolStyle, setSymbolStyle] = useState<'iec' | 'ieee'>('iec')
  const [preset, setPreset] = useState<SymbolTablePreset>('circuit')

  if (!open) return null

  const filteredCircuits =
    circuitCat === 'all'
      ? CIRCUIT_SYMBOL_META
      : CIRCUIT_SYMBOL_META.filter((m) => m.category === circuitCat)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold">内置标准图元与符号库</h2>
            <p className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
              DeepSeek 绘图时可直接调用以下 44 类标准电路元件、12 类系统框图原语及常用符号预设
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            aria-label="关闭图元库"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Top Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-2.5">
          <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-0.5 text-[12px]">
            {(
              [
                ['circuit', `电路元件库 (${CIRCUIT_SYMBOL_META.length})`],
                ['block', `系统框图原语 (${BLOCK_NODE_META.length})`],
                ['symbols', `符号速查预设 (${Object.keys(SYMBOL_TABLE_PRESETS).length})`]
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                  tab === id
                    ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'circuit' && (
            <button
              type="button"
              onClick={() => setSymbolStyle((s) => (s === 'iec' ? 'ieee' : 'iec'))}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              电阻样式：{symbolStyle === 'iec' ? 'IEC / 国标矩形' : 'IEEE / 美标锯齿'}
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'circuit' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCircuitCat('all')}
                  className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    circuitCat === 'all'
                      ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  全部
                </button>
                {(Object.keys(CIRCUIT_CATEGORY_LABELS) as CircuitSymbolCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCircuitCat(cat)}
                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                      circuitCat === cat
                        ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {CIRCUIT_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {filteredCircuits.map((item) => (
                  <div
                    key={item.kind}
                    className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-2.5"
                  >
                    <div className="flex h-[68px] items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
                      <CircuitSymbolGlyph kind={item.kind} width={88} height={58} symbolStyle={symbolStyle} />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">{item.label}</span>
                      <code className="rounded bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                        {item.kind}
                      </code>
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">{item.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'block' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {BLOCK_NODE_META.map((item) => (
                <div
                  key={item.kind}
                  className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-3"
                >
                  <div className="flex h-[64px] items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
                    <BlockNodeGlyph kind={item.kind} width={96} height={52} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">{item.label}</span>
                    <code className="rounded bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                      {item.kind}
                    </code>
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">{item.desc}</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'symbols' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(SYMBOL_TABLE_PRESET_LABELS) as SymbolTablePreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreset(key)}
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                      preset === key
                        ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {SYMBOL_TABLE_PRESET_LABELS[key]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SYMBOL_TABLE_PRESETS[preset].map((entry, idx) => (
                  <div
                    key={`${entry.name}-${idx}`}
                    className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3 py-2"
                  >
                    <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
                      {entry.symbolId ? (
                        <CircuitSymbolGlyph kind={entry.symbolId} width={72} height={44} />
                      ) : entry.latex ? (
                        <span
                          className="text-[13px] text-[var(--ink-primary)]"
                          dangerouslySetInnerHTML={{
                            __html: katex.renderToString(normalizeLatex(entry.latex), {
                              displayMode: false,
                              strict: false,
                              throwOnError: false
                            })
                          }}
                        />
                      ) : (
                        <span className="font-mono text-[11.5px] font-semibold text-[var(--ink-primary)]">
                          {entry.symbol}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-[var(--ink-primary)]">{entry.name}</span>
                        {entry.unit && (
                          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                            <InlineMathText text={entry.unit} />
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
                        <InlineMathText text={entry.meaning} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
