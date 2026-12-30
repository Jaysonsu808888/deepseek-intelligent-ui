import React, { useEffect, useState } from 'react'
import { sandboxClient } from '@renderer/engine/sandboxClient'

export const SliderControl: React.FC<{
  stateKey: string
  label: string
  min: number
  max: number
  step?: number
  unit?: string
  decimals?: number
  description?: string
  state: Record<string, unknown>
  onChange: (key: string, value: number) => void
}> = ({ stateKey, label, min, max, step, unit = '', decimals, description, state, onChange }) => {
  const rawVal = Number(state[stateKey])
  const value = Number.isFinite(rawVal) ? Math.max(min, Math.min(max, rawVal)) : min
  const effectiveStep = step ?? (max - min) / 100
  const display =
    decimals !== undefined
      ? value.toFixed(decimals)
      : Number.isInteger(effectiveStep)
        ? String(Math.round(value))
        : value.toFixed(2).replace(/\.?0+$/, '')

  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">{label}</span>
        <span className="text-[13px] font-semibold text-[var(--ink-primary)] tabular-nums">
          {display}
          {unit ? (
            <span className="ml-1 text-[11.5px] font-normal text-[var(--ink-secondary)]">{unit}</span>
          ) : null}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={effectiveStep}
        value={value}
        onChange={(e) => onChange(stateKey, Number(e.target.value))}
        className="ui-slider mt-2.5 w-full cursor-pointer"
        aria-label={label}
      />
      <div className="mt-1 flex justify-between text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
      {description && <p className="mt-1 text-[11.5px] text-[var(--ink-secondary)]">{description}</p>}
    </div>
  )
}

export const ToggleControl: React.FC<{
  stateKey: string
  label: string
  description?: string
  state: Record<string, unknown>
  onChange: (key: string, value: boolean) => void
}> = ({ stateKey, label, description, state, onChange }) => {
  const checked = Boolean(state[stateKey])
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-2.5">
      <div>
        <div className="text-[13px] font-medium text-[var(--ink-primary)]">{label}</div>
        {description && <div className="text-[11.5px] text-[var(--ink-secondary)]">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(stateKey, !checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-[var(--accent-bg)]' : 'bg-[var(--border-strong)]'
        }`}
      >
        <span
          className={`block h-4 w-4 rounded-full bg-[var(--bg-main)] shadow transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  )
}

export const SegmentedControlView: React.FC<{
  stateKey: string
  label: string
  options: Array<{ label: string; value: string | number }>
  state: Record<string, unknown>
  onChange: (key: string, value: string | number) => void
}> = ({ stateKey, label, options, state, onChange }) => {
  const current = state[stateKey]
  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-2.5">
      <div className="mb-2 text-[12.5px] font-medium text-[var(--ink-secondary)]">{label}</div>
      <div className="inline-flex flex-wrap gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
        {options.map((opt) => {
          const active = String(current) === String(opt.value)
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(stateKey, opt.value)}
              className={`rounded-md px-3 py-1 text-[12px] font-medium transition-colors ${
                active
                  ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export interface MetricItemDef {
  label: string
  value?: string | number
  expr?: string
  unit?: string
  decimals?: number
  note?: string
}

export const MetricGrid: React.FC<{
  title?: string
  columns?: number
  items: MetricItemDef[]
  state: Record<string, unknown>
  computed: Record<string, unknown>
}> = ({ title, columns = 3, items, state, computed }) => {
  const [evaluated, setEvaluated] = useState<unknown[]>([])

  const exprList = items.map((item) => item.expr || '')
  const depsKey = JSON.stringify({ state, computed, exprList })

  useEffect(() => {
    const activeExprs = exprList.filter(Boolean)
    if (activeExprs.length === 0) {
      setEvaluated([])
      return
    }
    let cancelled = false
    sandboxClient
      .evalExpressions(
        exprList.map((e) => e || 'null'),
        state,
        computed
      )
      .then((res) => {
        if (!cancelled) setEvaluated(res)
      })
      .catch(() => {
        // Leave last values visible on transient failure
      })
    return () => {
      cancelled = true
    }
  }, [depsKey])

  const gridClass =
    columns >= 4
      ? 'grid-cols-2 lg:grid-cols-4'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : columns === 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1'

  return (
    <div className="my-3">
      {title && <div className="mb-2 text-[12.5px] font-semibold text-[var(--ink-secondary)]">{title}</div>}
      <div className={`grid gap-2.5 ${gridClass}`}>
        {items.map((item, idx) => {
          const direct = item.expr ? evaluated[idx] : item.value
          let display = '—'
          if (typeof direct === 'number' && Number.isFinite(direct)) {
            display =
              item.decimals !== undefined
                ? direct.toFixed(item.decimals)
                : Number.isInteger(direct)
                  ? String(direct)
                  : direct.toFixed(2)
          } else if (direct !== null && direct !== undefined && direct !== '') {
            display = String(direct)
          }
          return (
            <div
              key={`${item.label}-${idx}`}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5"
            >
              <div className="text-[11.5px] text-[var(--ink-secondary)]">{item.label}</div>
              <div className="mt-1 flex items-baseline gap-1 text-[20px] font-semibold tracking-tight text-[var(--ink-primary)] tabular-nums">
                <span>{display}</span>
                {item.unit && (
                  <span className="text-[12px] font-normal text-[var(--ink-secondary)]">{item.unit}</span>
                )}
              </div>
              {item.note && <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">{item.note}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
