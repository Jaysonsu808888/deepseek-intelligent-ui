import React, { useEffect, useId, useMemo, useState } from 'react'
import { sandboxClient } from '@renderer/engine/sandboxClient'
import { InlineMathText } from './RichBlocks'

export interface WaveformSeriesDef {
  id?: string
  label: string
  expr: string
  color?: string
  dashed?: boolean
  strokeWidth?: number
}

export interface WaveformMarkerDef {
  label: string
  xExpr: string
  color?: string
}

export interface WaveformAnnotationDef {
  label: string
  xExpr: string
  yExpr?: string
  seriesIndex?: number
  color?: string
}

export interface WaveformChartProps {
  title?: string
  subtitle?: string
  xLabel: string
  yLabel: string
  xDomain: [number, number]
  yDomain?: [number, number]
  xScale?: 'linear' | 'log'
  samples?: number
  series: WaveformSeriesDef[]
  markers?: WaveformMarkerDef[]
  annotations?: WaveformAnnotationDef[]
  state: Record<string, unknown>
  computed: Record<string, unknown>
  isDark?: boolean
}

const LIGHT_PALETTE = ['#111827', '#2563EB', '#6B7280', '#059669']
const DARK_PALETTE = ['#ECECEC', '#60A5FA', '#9B9B9B', '#34D399']

function formatTick(v: number): string {
  const abs = Math.abs(v)
  if (abs === 0) return '0'
  if (abs >= 1e6) return `${(v / 1e6).toFixed(abs % 1e6 === 0 ? 0 : 1)}M`
  if (abs >= 1e3) return `${(v / 1e3).toFixed(abs % 1e3 === 0 ? 0 : 1)}k`
  if (abs >= 10) return v.toFixed(0)
  if (abs >= 1) return v.toFixed(1).replace(/\.0$/, '')
  return v.toFixed(2).replace(/\.?0+$/, '')
}

function buildTicks(domain: [number, number], scale: 'linear' | 'log'): number[] {
  const [min, max] = domain
  if (scale === 'log' && min > 0 && max > min) {
    const startPow = Math.ceil(Math.log10(min))
    const endPow = Math.floor(Math.log10(max))
    const ticks: number[] = []
    for (let p = startPow; p <= endPow; p++) {
      ticks.push(Math.pow(10, p))
    }
    if (ticks.length < 3) {
      return [min, Math.sqrt(min * max), max]
    }
    return ticks
  }
  const steps = 5
  const out: number[] = []
  for (let i = 0; i <= steps; i++) {
    out.push(min + ((max - min) * i) / steps)
  }
  return out
}

export const WaveformChart: React.FC<WaveformChartProps> = ({
  title,
  subtitle,
  xLabel,
  yLabel,
  xDomain,
  yDomain,
  xScale = 'linear',
  samples = 160,
  series,
  markers = [],
  annotations = [],
  state,
  computed,
  isDark = false
}) => {
  const reactId = useId()
  const clipId = `wf-clip-${reactId.replace(/[^A-Za-z0-9_-]/g, '')}`
  const [data, setData] = useState<{
    xs: number[]
    seriesYs: Array<Array<number | null>>
    markerXs: Array<number | null>
    annotationPoints?: Array<{ x: number; y: number } | null>
  }>({ xs: [], seriesYs: [], markerXs: [], annotationPoints: [] })
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const stateKey = JSON.stringify(state)
  const computedKey = JSON.stringify(computed)
  const seriesKey = JSON.stringify(series)
  const markersKey = JSON.stringify(markers)
  const annotationsKey = JSON.stringify(annotations)

  useEffect(() => {
    let cancelled = false
    sandboxClient
      .evalWaveform({
        series: series.map((s) => ({ expr: s.expr })),
        markers: markers.map((m) => ({ xExpr: m.xExpr })),
        annotations: annotations.map((a) => ({
          xExpr: a.xExpr,
          yExpr: a.yExpr,
          seriesIndex: a.seriesIndex
        })),
        state,
        computed,
        xDomain,
        xScale,
        samples
      })
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch(() => {
        // Keep previous curve intact on transient error
      })
    return () => {
      cancelled = true
    }
  }, [
    stateKey,
    computedKey,
    seriesKey,
    markersKey,
    annotationsKey,
    xDomain[0],
    xDomain[1],
    xScale,
    samples
  ])

  const W = 720
  const M = { left: 66, right: 26, top: 32, bottom: 48 }
  const innerW = W - M.left - M.right
  const plotH = 192

  const computedYDomain = useMemo<[number, number]>(() => {
    if (yDomain && yDomain[1] > yDomain[0]) return yDomain
    let minY = Infinity
    let maxY = -Infinity
    for (const ys of data.seriesYs) {
      for (const v of ys) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          minY = Math.min(minY, v)
          maxY = Math.max(maxY, v)
        }
      }
    }
    if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return [-1, 1]
    if (Math.abs(maxY - minY) < 1e-6) return [minY - 1, maxY + 1]
    const pad = (maxY - minY) * 0.12
    return [minY - pad, maxY + pad]
  }, [yDomain, data.seriesYs])

  const mapX = (x: number) => {
    const [x0, x1] = xDomain
    if (xScale === 'log' && x0 > 0 && x1 > x0 && x > 0) {
      return M.left + ((Math.log10(x) - Math.log10(x0)) / (Math.log10(x1) - Math.log10(x0))) * innerW
    }
    return M.left + ((x - x0) / (x1 - x0 || 1)) * innerW
  }

  // Greedy lane packing for marker pills so nearby markers NEVER overlap horizontally
  const placedMarkers = useMemo(() => {
    const items = markers
      .map((m, idx) => {
        const mxVal = data.markerXs[idx]
        if (typeof mxVal !== 'number' || !Number.isFinite(mxVal)) return null
        if (mxVal < xDomain[0] || mxVal > xDomain[1]) return null
        const mx = mapX(mxVal)
        const labelText = `${m.label} = ${formatTick(mxVal)}`
        const badgeW = Math.max(60, Math.ceil(labelText.length * 6.9 + 16))
        const badgeX = Math.max(M.left, Math.min(W - M.right - badgeW, mx - badgeW / 2))
        return {
          idx,
          mx,
          color: m.color || '#2563EB',
          labelText,
          badgeW,
          badgeX,
          lane: 0
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.badgeX - b.badgeX)

    const laneRightEdges: number[] = []
    for (const item of items) {
      let lane = 0
      while (lane < laneRightEdges.length && item.badgeX < laneRightEdges[lane] + 8) {
        lane++
      }
      item.lane = lane
      laneRightEdges[lane] = item.badgeX + item.badgeW
    }
    return {
      items,
      laneCount: laneRightEdges.length
    }
  }, [markers, data.markerXs, xDomain[0], xDomain[1], xScale])

  const topOffset = placedMarkers.laneCount > 0 ? 10 + placedMarkers.laneCount * 24 : 20
  const innerH = plotH
  const H = topOffset + innerH + M.bottom
  M.top = topOffset

  const mapY = (y: number) => {
    const [y0, y1] = computedYDomain
    const clamped = Math.max(y0 - (y1 - y0) * 0.2, Math.min(y1 + (y1 - y0) * 0.2, y))
    return M.top + innerH - ((clamped - y0) / (y1 - y0 || 1)) * innerH
  }

  const xTicks = useMemo(() => buildTicks(xDomain, xScale), [xDomain[0], xDomain[1], xScale])
  const yTicks = useMemo(() => buildTicks(computedYDomain, 'linear'), [computedYDomain[0], computedYDomain[1]])

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (data.xs.length === 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * W
    if (svgX < M.left || svgX > W - M.right) {
      setHoverIdx(null)
      return
    }
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < data.xs.length; i++) {
      const dist = Math.abs(mapX(data.xs[i]) - svgX)
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    }
    setHoverIdx(best)
  }

  const resolveSeriesColor = (s: WaveformSeriesDef, idx: number) => {
    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE
    if (!s.color) return palette[idx % palette.length]
    const lc = s.color.toLowerCase()
    if (isDark && (lc === '#111827' || lc === '#000' || lc === '#000000' || lc === 'black')) {
      return '#ECECEC'
    }
    return s.color
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      {/* Dedicated header + external legend above SVG so labels never occlude curves */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
        <div>
          {title && (
            <div className="text-[13px] font-semibold text-[var(--ink-primary)]">
              <InlineMathText text={title} />
            </div>
          )}
          {subtitle && (
            <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              <InlineMathText text={subtitle} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--ink-secondary)]">
          {series.map((s, idx) => {
            const color = resolveSeriesColor(s, idx)
            return (
              <span key={`${s.label}-${idx}`} className="inline-flex items-center gap-1.5">
                <svg width="18" height="6" aria-hidden="true">
                  <line
                    x1="0"
                    y1="3"
                    x2="18"
                    y2="3"
                    stroke={color}
                    strokeWidth="2"
                    strokeDasharray={s.dashed ? '4 3' : undefined}
                  />
                </svg>
                <span>{s.label}</span>
              </span>
            )
          })}
        </div>
      </div>

      <div className="px-2 py-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          role="img"
          aria-label={title || '曲线图'}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={M.left} y={M.top} width={innerW} height={innerH} />
            </clipPath>
          </defs>

          {/* Gridlines */}
          {yTicks.map((t, i) => {
            const y = mapY(t)
            return (
              <g key={`yg-${i}`}>
                <line x1={M.left} y1={y} x2={W - M.right} y2={y} stroke="var(--grid-line)" strokeWidth="1" />
                <text
                  x={M.left - 8}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="central"
                  fontSize="11"
                  fill="var(--ink-secondary)"
                  className="tabular-nums"
                >
                  {formatTick(t)}
                </text>
              </g>
            )
          })}

          {xTicks.map((t, i) => {
            const x = mapX(t)
            return (
              <g key={`xg-${i}`}>
                <line x1={x} y1={M.top} x2={x} y2={M.top + innerH} stroke="var(--grid-line)" strokeWidth="1" />
                <text
                  x={x}
                  y={M.top + innerH + 17}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--ink-secondary)"
                  className="tabular-nums"
                >
                  {formatTick(t)}
                </text>
              </g>
            )
          })}

          {/* Axes border */}
          <rect
            x={M.left}
            y={M.top}
            width={innerW}
            height={innerH}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="1"
          />

          {/* Vertical markers with collision-free stacked pill badges */}
          {placedMarkers.items.map((item) => {
            const pillY = 6 + (placedMarkers.laneCount - 1 - item.lane) * 24
            const mkColor = isDark && item.color.toLowerCase() === '#2563eb' ? '#60A5FA' : item.color
            return (
              <g key={`mk-${item.idx}`}>
                <line
                  x1={item.mx}
                  y1={pillY + 18}
                  x2={item.mx}
                  y2={M.top + innerH}
                  stroke={mkColor}
                  strokeWidth="1.3"
                  strokeDasharray="4 3"
                  opacity={0.85}
                />
                <rect
                  x={item.badgeX}
                  y={pillY}
                  width={item.badgeW}
                  height={18}
                  rx={9}
                  fill="var(--bg-main)"
                  stroke={mkColor}
                  strokeWidth="1"
                />
                <text
                  x={item.badgeX + item.badgeW / 2}
                  y={pillY + 9}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="10.5"
                  fontWeight="600"
                  fill={mkColor}
                >
                  {item.labelText}
                </text>
              </g>
            )
          })}

          {/* Curves */}
          <g clipPath={`url(#${clipId})`}>
            {series.map((s, si) => {
              const ys = data.seriesYs[si] || []
              const color = resolveSeriesColor(s, si)
              let d = ''
              let drawing = false
              for (let i = 0; i < data.xs.length; i++) {
                const yv = ys[i]
                if (typeof yv !== 'number' || !Number.isFinite(yv)) {
                  drawing = false
                  continue
                }
                const px = mapX(data.xs[i])
                const py = mapY(yv)
                d += drawing ? ` L ${px.toFixed(1)} ${py.toFixed(1)}` : `M ${px.toFixed(1)} ${py.toFixed(1)}`
                drawing = true
              }
              return (
                <path
                  key={`sr-${si}`}
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeWidth={s.strokeWidth ?? 2}
                  strokeDasharray={s.dashed ? '6 4' : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )
            })}
          </g>

          {/* Point Annotations (dot + leader + opaque pill badge -> zero occlusion) */}
          {annotations.map((ann, ai) => {
            const pt = data.annotationPoints?.[ai]
            if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null
            if (pt.x < xDomain[0] || pt.x > xDomain[1]) return null
            const px = mapX(pt.x)
            const py = mapY(pt.y)
            const color =
              ann.color ||
              (isDark ? '#FBBF24' : '#D97706')
            const pillW = Math.max(54, Math.ceil(ann.label.length * 7.4 + 18))
            const pillH = 20
            const placeBelow = py - 34 < M.top
            const pillY = placeBelow
              ? Math.min(M.top + innerH - pillH - 2, py + 14)
              : Math.max(M.top + 2, py - 14 - pillH)
            const pillX = Math.max(M.left + 2, Math.min(W - M.right - pillW - 2, px - pillW / 2))
            const leaderY2 = placeBelow ? pillY : pillY + pillH
            return (
              <g key={`ann-${ai}`}>
                <line
                  x1={px}
                  y1={py}
                  x2={px}
                  y2={leaderY2}
                  stroke={color}
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
                <circle cx={px} cy={py} r={4.2} fill={color} stroke="var(--bg-main)" strokeWidth="1.5" />
                <rect
                  x={pillX}
                  y={pillY}
                  width={pillW}
                  height={pillH}
                  rx={10}
                  fill="var(--bg-main)"
                  stroke={color}
                  strokeWidth="1"
                  opacity={0.96}
                />
                <text
                  x={pillX + pillW / 2}
                  y={pillY + pillH / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="10.5"
                  fontWeight="600"
                  fill={color}
                >
                  {ann.label}
                </text>
              </g>
            )
          })}

          {/* Hover Crosshair */}
          {hoverIdx !== null && data.xs[hoverIdx] !== undefined && (
            <g>
              <line
                x1={mapX(data.xs[hoverIdx])}
                y1={M.top}
                x2={mapX(data.xs[hoverIdx])}
                y2={M.top + innerH}
                stroke="var(--ink-secondary)"
                strokeWidth="1"
              />
              {series.map((s, si) => {
                const yv = data.seriesYs[si]?.[hoverIdx]
                if (typeof yv !== 'number' || !Number.isFinite(yv)) return null
                const color = resolveSeriesColor(s, si)
                return (
                  <circle
                    key={`hc-${si}`}
                    cx={mapX(data.xs[hoverIdx])}
                    cy={mapY(yv)}
                    r={4}
                    fill={color}
                    stroke="var(--bg-main)"
                    strokeWidth="1.5"
                  />
                )
              })}
            </g>
          )}

          {/* Axis Titles */}
          <text
            x={M.left + innerW / 2}
            y={H - 10}
            textAnchor="middle"
            fontSize="12"
            fontWeight="500"
            fill="var(--ink-secondary)"
          >
            {xLabel}
          </text>
          <text
            x={16}
            y={M.top + innerH / 2}
            textAnchor="middle"
            fontSize="12"
            fontWeight="500"
            fill="var(--ink-secondary)"
            transform={`rotate(-90 16 ${M.top + innerH / 2})`}
          >
            {yLabel}
          </text>
        </svg>

        {/* Live hover readout footer (external to SVG -> zero occlusion) */}
        {hoverIdx !== null && data.xs[hoverIdx] !== undefined && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border-hairline)] px-3 py-1.5 text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
            <span className="font-semibold text-[var(--ink-primary)]">x = {formatTick(data.xs[hoverIdx])}</span>
            {series.map((s, si) => {
              const yv = data.seriesYs[si]?.[hoverIdx]
              return (
                <span key={si}>
                  {s.label}:{' '}
                  <strong className="font-semibold text-[var(--ink-primary)]">
                    {typeof yv === 'number' && Number.isFinite(yv) ? yv.toFixed(2) : '—'}
                  </strong>
                </span>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
