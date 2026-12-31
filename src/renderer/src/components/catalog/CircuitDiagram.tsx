import React, { useMemo, useState } from 'react'
import {
  CIRCUIT_CELL_H,
  CIRCUIT_CELL_W,
  getElementZOrder,
  renderCircuitElement,
  type CircuitElementInput
} from './symbols/circuitSymbols'

export type { CircuitElementInput }

export interface CircuitDiagramProps {
  title?: string
  subtitle?: string
  cols?: number
  rows?: number
  symbolStyle?: 'iec' | 'ieee'
  elements: CircuitElementInput[]
}

export const CircuitDiagram: React.FC<CircuitDiagramProps> = ({
  title,
  subtitle,
  cols = 5,
  rows = 3,
  symbolStyle: initialStyle = 'iec',
  elements
}) => {
  const [symbolStyle, setSymbolStyle] = useState<'iec' | 'ieee'>(initialStyle)

  const layout = useMemo(() => {
    const padX = 56
    const padY = 54
    const pts: Array<[number, number]> = []

    for (const el of elements) {
      pts.push(el.from)
      if (el.to) pts.push(el.to)
      if (el.points) {
        for (const p of el.points) pts.push(p)
      }
      // Reserve pin footprints for active 3/multi-terminal & logic devices
      const isBjtMos =
        el.kind === 'npn' ||
        el.kind === 'pnp' ||
        el.kind === 'nmos' ||
        el.kind === 'pmos' ||
        el.kind === 'njfet' ||
        el.kind === 'pjfet'
      if (isBjtMos) {
        const s = el.flip ? -1 : 1
        pts.push([el.from[0] - s, el.from[1]])
        pts.push([el.from[0], el.from[1] - 1])
        pts.push([el.from[0], el.from[1] + 1])
      } else if (el.kind === 'opamp' || el.kind.startsWith('gate_')) {
        const s = el.flip ? -1 : 1
        pts.push([el.from[0] - s, el.from[1] - 0.5])
        pts.push([el.from[0] - s, el.from[1] + 0.5])
        pts.push([el.from[0] + s, el.from[1]])
      } else if (el.kind === 'transformer') {
        pts.push([el.from[0] - 1, el.from[1] - 0.5])
        pts.push([el.from[0] + 1, el.from[1] + 0.5])
      } else if (el.kind === 'vcc') {
        pts.push([el.from[0], el.from[1] - 0.6])
      } else if (el.kind === 'vee' || el.kind === 'ground') {
        pts.push([el.from[0], el.from[1] + 0.6])
      }
    }

    const minCol = Math.min(0, ...pts.map((p) => p[0]))
    const maxCol = Math.max(cols - 1, ...pts.map((p) => p[0]))
    const minRow = Math.min(0, ...pts.map((p) => p[1]))
    const maxRow = Math.max(rows - 1, ...pts.map((p) => p[1]))

    const toPx = (pt: [number, number]) => ({
      x: padX + (pt[0] - minCol) * CIRCUIT_CELL_W,
      y: padY + (pt[1] - minRow) * CIRCUIT_CELL_H
    })

    const width = Math.max(380, Math.ceil(padX * 2 + (maxCol - minCol) * CIRCUIT_CELL_W))
    const height = Math.max(210, Math.ceil(padY * 2 + (maxRow - minRow) * CIRCUIT_CELL_H + 14))

    const sorted = elements
      .map((el, origIdx) => ({ el, origIdx, z: getElementZOrder(el.kind) }))
      .sort((a, b) => a.z - b.z || a.origIdx - b.origIdx)

    return { toPx, width, height, sorted }
  }, [cols, rows, elements])

  const hasResistor = elements.some(
    (e) => e.kind === 'resistor' || e.kind === 'potentiometer' || e.kind === 'var_resistor'
  )

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      {(title || subtitle || hasResistor) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
          <div>
            {title && (
              <div className="text-[13px] font-semibold text-[var(--ink-primary)]">{title}</div>
            )}
            {subtitle && (
              <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">{subtitle}</div>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {hasResistor && (
              <button
                type="button"
                onClick={() => setSymbolStyle((s) => (s === 'iec' ? 'ieee' : 'iec'))}
                title="切换 IEC 矩形 / IEEE 锯齿电阻标准"
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                {symbolStyle === 'iec' ? 'IEC / 国标' : 'IEEE / 美标'}
              </button>
            )}
            <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
              标准电路库
            </span>
          </div>
        </div>
      )}
      <div className="overflow-x-auto px-3 py-3">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="mx-auto block h-auto w-full"
          style={{ maxWidth: `${Math.max(layout.width, 640)}px`, minWidth: '300px' }}
          role="img"
          aria-label={title || '标准电路原理图'}
        >
          {layout.sorted.map(({ el, origIdx }) =>
            renderCircuitElement(el, layout.toPx, symbolStyle, `el-${origIdx}`)
          )}
        </svg>
      </div>
    </div>
  )
}
