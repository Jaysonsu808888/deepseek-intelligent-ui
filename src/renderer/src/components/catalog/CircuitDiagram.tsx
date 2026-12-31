import React, { useEffect, useMemo, useState } from 'react'
import { Maximize2, X } from 'lucide-react'
import {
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
  mergeGrounds?: boolean
  elements: CircuitElementInput[]
}

export interface CircuitLayoutResult {
  elements: CircuitElementInput[]
  toPx: (pt: [number, number]) => { x: number; y: number }
  width: number
  height: number
  sorted: Array<{ el: CircuitElementInput; origIdx: number; z: number }>
  mergedGroundCount: number
}

const THREE_TERM_BJT_MOS = new Set([
  'npn',
  'pnp',
  'nmos',
  'pmos',
  'njfet',
  'pjfet'
])

/**
 * Pure helper: merges multiple scattered `ground` symbols on the same reference row into
 * a continuous horizontal common ground bus wire + T-junction `node` dots + 1 centered `ground`.
 * - Preserves galvanic isolation across `transformer` columns.
 * - Never shorts across a non-wire/non-node horizontal component on the same row.
 * - Never merges distinctly named grounds (e.g. `AGND` vs `DGND`).
 */
export function normalizeCircuitGroundBus(
  elements: CircuitElementInput[],
  mergeGrounds = true
): { elements: CircuitElementInput[]; mergedGroundCount: number } {
  if (!mergeGrounds) {
    return { elements, mergedGroundCount: 0 }
  }

  const groundIndices = new Set<number>()
  const groups = new Map<
    string,
    Array<{ idx: number; x: number; y: number; label: string }>
  >()

  elements.forEach((el, idx) => {
    if (el.kind !== 'ground') return
    const y = Math.round(el.from[1] * 2) / 2
    const rawLabel = (el.label || el.value || '').trim()
    const key = `${y}::${rawLabel.toUpperCase()}`
    const list = groups.get(key) ?? []
    list.push({ idx, x: el.from[0], y, label: rawLabel })
    groups.set(key, list)
  })

  const transformersX = elements
    .filter((e) => e.kind === 'transformer')
    .map((e) => e.from[0])

  const existingNodes = new Set(
    elements
      .filter((e) => e.kind === 'node')
      .map((e) => `${Math.round(e.from[0] * 100)}:${Math.round(e.from[1] * 100)}`)
  )

  const additions: CircuitElementInput[] = []
  let mergedGroundCount = 0

  for (const members of groups.values()) {
    if (members.length < 2) continue
    const sorted = [...members].sort((a, b) => a.x - b.x)
    const rowY = sorted[0].y

    // Split into clusters separated by transformers or horizontal components on the same row
    const clusters: Array<typeof sorted> = [[sorted[0]]]
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]
      const curr = sorted[i]
      const blockedByTransformer = transformersX.some((tx) => tx > prev.x && tx < curr.x)
      const blockedByHorizComp = elements.some((el) => {
        if (
          el.kind === 'wire' ||
          el.kind === 'node' ||
          el.kind === 'ground' ||
          el.kind === 'box' ||
          el.kind === 'label' ||
          el.kind === 'terminal' ||
          !el.to
        ) {
          return false
        }
        const y1 = Math.round(el.from[1] * 2) / 2
        const y2 = Math.round(el.to[1] * 2) / 2
        if (Math.abs(y1 - rowY) > 0.05 || Math.abs(y2 - rowY) > 0.05) return false
        const ex1 = Math.min(el.from[0], el.to[0])
        const ex2 = Math.max(el.from[0], el.to[0])
        return ex2 > prev.x && ex1 < curr.x
      })

      if (blockedByTransformer || blockedByHorizComp) {
        clusters.push([curr])
      } else {
        clusters[clusters.length - 1].push(curr)
      }
    }

    for (const cluster of clusters) {
      if (cluster.length < 2) continue
      const xMin = cluster[0].x
      const xMax = cluster[cluster.length - 1].x
      const midX = (xMin + xMax) / 2

      // Prefer attaching the single ground symbol directly beneath an existing branch near center
      let best = cluster[0]
      for (const m of cluster) {
        if (Math.abs(m.x - midX) < Math.abs(best.x - midX)) best = m
      }
      const groundX = Math.abs(best.x - midX) <= 0.55 ? best.x : midX

      for (const m of cluster) {
        groundIndices.add(m.idx)
      }
      mergedGroundCount += cluster.length - 1

      additions.push({
        kind: 'wire',
        from: [xMin, rowY],
        to: [xMax, rowY]
      })

      // Add solid T-junction dots along internal branches and centered ground tap
      const dotXs = new Set<number>()
      for (const m of cluster) {
        if (m.x > xMin + 0.01 && m.x < xMax - 0.01) dotXs.add(m.x)
      }
      if (groundX > xMin + 0.01 && groundX < xMax - 0.01) dotXs.add(groundX)

      for (const dx of dotXs) {
        const nk = `${Math.round(dx * 100)}:${Math.round(rowY * 100)}`
        if (!existingNodes.has(nk)) {
          existingNodes.add(nk)
          additions.push({ kind: 'node', from: [dx, rowY] })
        }
      }

      additions.push({
        kind: 'ground',
        from: [groundX, rowY],
        ...(cluster[0].label ? { label: cluster[0].label } : {})
      })
    }
  }

  if (mergedGroundCount === 0) {
    return { elements, mergedGroundCount: 0 }
  }

  const kept = elements.filter((_el, idx) => !groundIndices.has(idx))
  return {
    elements: [...kept, ...additions],
    mergedGroundCount
  }
}

function mapPiecewise(val: number, breaks: number[], coords: number[]): number {
  if (breaks.length === 0) return 0
  if (breaks.length === 1) return coords[0]
  if (val <= breaks[0]) return coords[0] + (val - breaks[0]) * 78
  for (let i = 0; i < breaks.length - 1; i++) {
    const a = breaks[i]
    const b = breaks[i + 1]
    if (val <= b) {
      const t = b === a ? 0 : (val - a) / (b - a)
      return coords[i] + t * (coords[i + 1] - coords[i])
    }
  }
  const last = breaks.length - 1
  return coords[last] + (val - breaks[last]) * 78
}

/**
 * Pure adaptive layout engine:
 * 1. Normalizes common ground buses.
 * 2. Shrink-wraps bounding box to actual used coordinates (ignoring inflated `cols`/`rows`).
 * 3. Compresses empty multi-column gaps between amplifier stages so circuits & labels read big & crisp.
 */
export function computeCircuitLayout(
  rawElements: CircuitElementInput[],
  mergeGrounds = true
): CircuitLayoutResult {
  const { elements, mergedGroundCount } = normalizeCircuitGroundBus(rawElements, mergeGrounds)

  const xSet = new Set<number>()
  const ySet = new Set<number>()
  const pushPt = (x: number, y: number) => {
    xSet.add(Number(x.toFixed(4)))
    ySet.add(Number(y.toFixed(4)))
  }

  for (const el of elements) {
    pushPt(el.from[0], el.from[1])
    if (el.to) pushPt(el.to[0], el.to[1])
    if (el.points) {
      for (const p of el.points) pushPt(p[0], p[1])
    }
    if (THREE_TERM_BJT_MOS.has(el.kind)) {
      const s = el.flip ? -1 : 1
      pushPt(el.from[0] - s, el.from[1])
      pushPt(el.from[0], el.from[1] - 1)
      pushPt(el.from[0], el.from[1] + 1)
    } else if (el.kind === 'opamp' || el.kind.startsWith('gate_')) {
      const s = el.flip ? -1 : 1
      pushPt(el.from[0] - s, el.from[1] - 0.5)
      pushPt(el.from[0] - s, el.from[1] + 0.5)
      pushPt(el.from[0] + s, el.from[1])
    } else if (el.kind === 'transformer') {
      pushPt(el.from[0] - 1, el.from[1] - 0.5)
      pushPt(el.from[0] + 1, el.from[1] + 0.5)
    }
  }

  const xBreaks = Array.from(xSet).sort((a, b) => a - b)
  const yBreaks = Array.from(ySet).sort((a, b) => a - b)

  if (xBreaks.length === 0) xBreaks.push(0)
  if (yBreaks.length === 0) yBreaks.push(0)

  const padLeft = 48
  const padRight = 72
  const padTop = 44
  const padBottom = 48

  // Check if any element extends top/bottom (vcc / vee / ground)
  const hasVcc = elements.some((e) => e.kind === 'vcc')
  const hasGroundOrVee = elements.some((e) => e.kind === 'ground' || e.kind === 'vee')
  const hasOpamp = elements.some((e) => e.kind === 'opamp')
  const topMargin = padTop + (hasVcc ? 20 : 0) + (hasOpamp ? 16 : 0)
  const bottomMargin = padBottom + (hasGroundOrVee ? 12 : 0)

  const groundRows = new Set(
    elements.filter((e) => e.kind === 'ground').map((e) => Math.round(e.from[1] * 2) / 2)
  )

  const estimateRightLabelOverhang = (colX: number): number => {
    let maxRight = 0
    for (const el of elements) {
      if (!el.to || Math.abs(el.from[0] - el.to[0]) > 0.05 || Math.abs(el.from[0] - colX) > 0.05) continue
      const isWide =
        el.kind === 'vcvs' ||
        el.kind === 'vccs' ||
        el.kind === 'ccvs' ||
        el.kind === 'cccs'
      const isRound =
        el.kind === 'vsource' ||
        el.kind === 'vsource_ac' ||
        el.kind === 'isource' ||
        el.kind === 'meter'
      const bodyHalf = isWide ? 28 : isRound ? 24 : 12
      const rawText = (el.label || el.value || '').replace(/\\[A-Za-z]+/g, 'α').replace(/[_^{}]/g, '')
      const txtPx = rawText && el.labelPos !== 'left' && el.labelPos !== 'top' && el.labelPos !== 'bottom'
        ? rawText.length * 8.6 + 10
        : 0
      maxRight = Math.max(maxRight, bodyHalf + txtPx)
    }
    return maxRight
  }

  const estimateLeftBodyExtent = (colX: number): number => {
    let maxLeft = 0
    for (const el of elements) {
      if (!el.to || Math.abs(el.from[0] - el.to[0]) > 0.05 || Math.abs(el.from[0] - colX) > 0.05) continue
      const isWide =
        el.kind === 'vcvs' ||
        el.kind === 'vccs' ||
        el.kind === 'ccvs' ||
        el.kind === 'cccs'
      const isRound =
        el.kind === 'vsource' ||
        el.kind === 'vsource_ac' ||
        el.kind === 'isource' ||
        el.kind === 'meter'
      const bodyHalf = isWide ? 26 : isRound ? 22 : 12
      const txtPx =
        el.labelPos === 'left'
          ? ((el.label || el.value || '').replace(/[_^{}]/g, '').length * 8.6 + 10)
          : 0
      maxLeft = Math.max(maxLeft, bodyHalf + txtPx)
    }
    return maxLeft
  }

  const xCoords: number[] = [padLeft]
  for (let i = 0; i < xBreaks.length - 1; i++) {
    const a = xBreaks[i]
    const b = xBreaks[i + 1]
    const span = b - a
    let hasCompSpan = false
    let hasWireSpan = false
    let hasActiveSpan = false

    for (const el of elements) {
      if (THREE_TERM_BJT_MOS.has(el.kind)) {
        const s = el.flip ? -1 : 1
        const lx = Math.min(el.from[0], el.from[0] - s)
        const rx = Math.max(el.from[0], el.from[0] - s)
        if (lx <= a + 0.001 && rx >= b - 0.001) hasActiveSpan = true
        continue
      }
      if (el.kind === 'opamp' || el.kind === 'transformer' || el.kind.startsWith('gate_')) {
        if (el.from[0] - 1 <= a + 0.001 && el.from[0] + 1 >= b - 0.001) hasActiveSpan = true
        continue
      }
      if (el.kind === 'wire') {
        const pts = el.points && el.points.length >= 2 ? el.points : el.to ? [el.from, el.to] : []
        for (let k = 0; k < pts.length - 1; k++) {
          const y1 = Math.round(pts[k][1] * 2) / 2
          const y2 = Math.round(pts[k + 1][1] * 2) / 2
          // Do not let a bottom common ground bus prevent dead stage-gap compression
          if (y1 === y2 && groundRows.has(y1)) continue
          const x1 = Math.min(pts[k][0], pts[k + 1][0])
          const x2 = Math.max(pts[k][0], pts[k + 1][0])
          if (x2 > a + 0.001 && x1 < b - 0.001) hasWireSpan = true
        }
        continue
      }
      if (el.kind === 'box' || el.kind === 'ground' || el.kind === 'node' || el.kind === 'terminal' || el.kind === 'label' || !el.to) {
        continue
      }
      const x1 = Math.min(el.from[0], el.to[0])
      const x2 = Math.max(el.from[0], el.to[0])
      if (x2 - x1 >= 0.25 && x1 <= a + 0.001 && x2 >= b - 0.001) {
        hasCompSpan = true
      }
    }

    let stepPx: number
    if (hasActiveSpan) {
      stepPx = Math.max(span * 92, 54)
    } else if (hasCompSpan) {
      stepPx = Math.min(Math.max(span * 92, 92), 132)
    } else if (hasWireSpan) {
      stepPx = span <= 1 ? 76 : Math.min(span * 74, 112)
    } else {
      // Compress dead multi-column gaps between separate branches/stages cleanly
      stepPx = Math.min(Math.max(span * 68, 66), 86)
    }
    const rightOverhang = estimateRightLabelOverhang(a)
    const leftExtent = estimateLeftBodyExtent(b)
    if (rightOverhang > 0 && leftExtent > 0) {
      stepPx = Math.max(stepPx, Math.min(148, Math.ceil(rightOverhang + leftExtent + 22)))
    }
    xCoords.push(xCoords[xCoords.length - 1] + stepPx)
  }

  const yCoords: number[] = [topMargin]
  for (let i = 0; i < yBreaks.length - 1; i++) {
    const a = yBreaks[i]
    const b = yBreaks[i + 1]
    const span = b - a
    let hasVertCompSpan = false
    let hasActiveSpan = false
    let hasWireSpan = false

    for (const el of elements) {
      if (THREE_TERM_BJT_MOS.has(el.kind)) {
        if (el.from[1] - 1 <= a + 0.001 && el.from[1] + 1 >= b - 0.001) hasActiveSpan = true
        continue
      }
      if (el.kind === 'opamp' || el.kind === 'transformer' || el.kind.startsWith('gate_')) {
        if (el.from[1] - 0.5 <= a + 0.001 && el.from[1] + 0.5 >= b - 0.001) hasActiveSpan = true
        continue
      }
      if (el.kind === 'wire') {
        const pts = el.points && el.points.length >= 2 ? el.points : el.to ? [el.from, el.to] : []
        for (let k = 0; k < pts.length - 1; k++) {
          const y1 = Math.min(pts[k][1], pts[k + 1][1])
          const y2 = Math.max(pts[k][1], pts[k + 1][1])
          if (y2 > a + 0.001 && y1 < b - 0.001) hasWireSpan = true
        }
        continue
      }
      if (el.kind === 'box' || el.kind === 'ground' || el.kind === 'node' || el.kind === 'terminal' || el.kind === 'label' || !el.to) {
        continue
      }
      const y1 = Math.min(el.from[1], el.to[1])
      const y2 = Math.max(el.from[1], el.to[1])
      if (y2 - y1 >= 0.25 && y1 <= a + 0.001 && y2 >= b - 0.001) {
        hasVertCompSpan = true
      }
    }

    let stepPx: number
    if (hasActiveSpan) {
      stepPx = Math.max(span * 82, 46)
    } else if (hasVertCompSpan) {
      stepPx = Math.min(Math.max(span * 58, 86), 116)
    } else if (hasWireSpan) {
      stepPx = Math.min(Math.max(span * 50, 44), 60)
    } else {
      stepPx = Math.min(Math.max(span * 48, 44), 56)
    }
    yCoords.push(yCoords[yCoords.length - 1] + stepPx)
  }

  const toPx = (pt: [number, number]) => ({
    x: mapPiecewise(pt[0], xBreaks, xCoords),
    y: mapPiecewise(pt[1], yBreaks, yCoords)
  })

  const width = Math.max(380, Math.ceil(xCoords[xCoords.length - 1] + padRight))
  const height = Math.max(200, Math.ceil(yCoords[yCoords.length - 1] + bottomMargin))

  const sorted = elements
    .map((el, origIdx) => ({ el, origIdx, z: getElementZOrder(el.kind) }))
    .sort((a, b) => a.z - b.z || a.origIdx - b.origIdx)

  return { elements, toPx, width, height, sorted, mergedGroundCount }
}

const ZOOM_PRESETS: Array<{ label: string; value: 'fit' | number }> = [
  { label: '适应', value: 'fit' },
  { label: '100%', value: 1 },
  { label: '125%', value: 1.25 },
  { label: '150%', value: 1.5 }
]

export const CircuitDiagram: React.FC<CircuitDiagramProps> = ({
  title,
  subtitle,
  symbolStyle: initialStyle = 'iec',
  mergeGrounds = true,
  elements
}) => {
  const [symbolStyle, setSymbolStyle] = useState<'iec' | 'ieee'>(initialStyle)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [zoom, setZoom] = useState<'fit' | number>('fit')

  const layout = useMemo(
    () => computeCircuitLayout(elements, mergeGrounds),
    [elements, mergeGrounds]
  )

  useEffect(() => {
    if (!lightboxOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxOpen])

  const hasResistor = elements.some(
    (e) => e.kind === 'resistor' || e.kind === 'potentiometer' || e.kind === 'var_resistor'
  )

  const renderSvg = (inLightbox: boolean) => {
    const style: React.CSSProperties = inLightbox
      ? zoom === 'fit'
        ? { width: '100%', height: 'auto', maxHeight: '78vh' }
        : { width: `${Math.round(layout.width * zoom)}px`, height: 'auto', maxWidth: 'none' }
      : {
          maxWidth: `${Math.max(layout.width, 620)}px`,
          minWidth: layout.width > 820 ? `${Math.round(layout.width * 0.82)}px` : '300px'
        }
    return (
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="mx-auto block h-auto w-full"
        style={style}
        role="img"
        aria-label={title || '标准电路原理图'}
      >
        {layout.sorted.map(({ el, origIdx }) =>
          renderCircuitElement(el, layout.toPx, symbolStyle, `el-${origIdx}`)
        )}
      </svg>
    )
  }

  return (
    <>
      <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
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
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                {symbolStyle === 'iec' ? 'IEC / 国标' : 'IEEE / 美标'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setZoom('fit')
                setLightboxOpen(true)
              }}
              title="放大查看清晰矢量大图"
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            >
              <Maximize2 className="h-3 w-3" />
              放大
            </button>
            <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)]">
              标准电路库
            </span>
          </div>
        </div>
        <div className="overflow-x-auto px-3 py-3">{renderSvg(false)}</div>
      </div>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
              <div className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                {title || '标准电路原理图'}
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                  {ZOOM_PRESETS.map((preset) => {
                    const active = zoom === preset.value
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setZoom(preset.value)}
                        className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                          active
                            ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                  aria-label="关闭放大视图"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-[var(--bg-main)] p-5">{renderSvg(true)}</div>
          </div>
        </div>
      )}
    </>
  )
}
