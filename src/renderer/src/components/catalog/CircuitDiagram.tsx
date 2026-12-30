import React from 'react'

export interface CircuitElementInput {
  kind:
    | 'resistor'
    | 'capacitor'
    | 'inductor'
    | 'opamp'
    | 'ground'
    | 'terminal'
    | 'node'
    | 'vsource'
    | 'isource'
    | 'wire'
  from: [number, number]
  to?: [number, number]
  label?: string
  value?: string
  labelPos?: 'top' | 'bottom' | 'left' | 'right'
  inverted?: boolean
}

export interface CircuitDiagramProps {
  title?: string
  subtitle?: string
  cols?: number
  rows?: number
  elements: CircuitElementInput[]
}

/**
 * Renders inline math-style subscripts inside SVG `<text>` WITHOUT resetting `x`,
 * eliminating DeepSeek's common `v`+`i` / `v`+`o` coordinate overlap bug.
 * Examples: "v_i" -> vᵢ, "R_f" -> R_f, "v_{out}" -> v_out
 */
function renderSubscriptText(text: string): React.ReactNode {
  const match = text.match(/^([A-Za-z]+)_(?:\{([^}]+)\}|([A-Za-z0-9]+))(.*)$/)
  if (!match) return text
  const [, base, bracedSub, plainSub, tail] = match
  const sub = bracedSub || plainSub
  return (
    <>
      <tspan fontStyle="italic">{base}</tspan>
      <tspan dy="3.5" fontSize="10.5">
        {sub}
      </tspan>
      {tail ? (
        <tspan dy="-3.5" fontSize="13">
          {tail}
        </tspan>
      ) : null}
    </>
  )
}

export const CircuitDiagram: React.FC<CircuitDiagramProps> = ({
  title,
  subtitle,
  cols = 5,
  rows = 3,
  elements
}) => {
  const cellW = 104
  const cellH = 88
  const padX = 56
  const padY = 48

  const toPx = (pt: [number, number]) => ({
    x: padX + pt[0] * cellW,
    y: padY + pt[1] * cellH
  })

  const maxCol = Math.max(
    cols - 1,
    ...elements.flatMap((el) => [el.from[0], el.to ? el.to[0] : el.from[0]])
  )
  const maxRow = Math.max(
    rows - 1,
    ...elements.flatMap((el) => [el.from[1], el.to ? el.to[1] : el.from[1]])
  )

  const W = Math.max(360, padX * 2 + maxCol * cellW)
  const H = Math.max(200, padY * 2 + maxRow * cellH + 18)

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      {(title || subtitle) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
          <div>
            {title && (
              <div className="text-[13px] font-semibold text-[var(--ink-primary)]">{title}</div>
            )}
            {subtitle && (
              <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">{subtitle}</div>
            )}
          </div>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            声明式电路图
          </span>
        </div>
      )}
      <div className="px-3 py-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block h-auto w-full"
          style={{ maxWidth: `${Math.max(W, 560)}px` }}
          role="img"
          aria-label={title || '电路原理图'}
        >
          {elements.map((el, idx) => {
            const p1 = toPx(el.from)
            const p2 = el.to ? toPx(el.to) : p1
            const mx = (p1.x + p2.x) / 2
            const my = (p1.y + p2.y) / 2
            const isVertical = Math.abs(p2.y - p1.y) > Math.abs(p2.x - p1.x)
            const labelText = el.label
              ? el.value && el.value.trim().toLowerCase() !== el.label.trim().toLowerCase()
                ? `${el.label} (${el.value})`
                : el.label
              : el.value || ''

            if (el.kind === 'wire') {
              return (
                <line
                  key={`el-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="var(--ink-primary)"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              )
            }

            if (el.kind === 'node') {
              return (
                <g key={`el-${idx}`}>
                  <circle cx={p1.x} cy={p1.y} r={3.8} fill="var(--ink-primary)" />
                  {labelText && (
                    <text
                      x={el.labelPos === 'left' ? p1.x - 10 : el.labelPos === 'right' ? p1.x + 10 : p1.x}
                      y={el.labelPos === 'bottom' ? p1.y + 18 : el.labelPos === 'left' || el.labelPos === 'right' ? p1.y + 4 : p1.y - 12}
                      textAnchor={el.labelPos === 'left' ? 'end' : el.labelPos === 'right' ? 'start' : 'middle'}
                      fontSize="12.5"
                      fill="var(--ink-primary)"
                    >
                      {renderSubscriptText(labelText)}
                    </text>
                  )}
                </g>
              )
            }

            if (el.kind === 'terminal') {
              const pos = el.labelPos || 'top'
              const lx = pos === 'left' ? p1.x - 12 : pos === 'right' ? p1.x + 12 : p1.x
              const ly = pos === 'bottom' ? p1.y + 22 : pos === 'left' || pos === 'right' ? p1.y + 4 : p1.y - 16
              const anchor = pos === 'left' ? 'end' : pos === 'right' ? 'start' : 'middle'
              return (
                <g key={`el-${idx}`}>
                  <circle
                    cx={p1.x}
                    cy={p1.y}
                    r={5}
                    fill="var(--bg-main)"
                    stroke="var(--ink-primary)"
                    strokeWidth={2}
                  />
                  {labelText && (
                    <text x={lx} y={ly} textAnchor={anchor} fontSize="14" fontWeight="500" fill="var(--ink-primary)">
                      {renderSubscriptText(labelText)}
                    </text>
                  )}
                </g>
              )
            }

            if (el.kind === 'ground') {
              return (
                <g key={`el-${idx}`} stroke="var(--ink-primary)" strokeWidth={1.8} strokeLinecap="round">
                  <line x1={p1.x} y1={p1.y} x2={p1.x} y2={p1.y + 10} />
                  <line x1={p1.x - 14} y1={p1.y + 10} x2={p1.x + 14} y2={p1.y + 10} />
                  <line x1={p1.x - 9} y1={p1.y + 16} x2={p1.x + 9} y2={p1.y + 16} />
                  <line x1={p1.x - 4} y1={p1.y + 22} x2={p1.x + 4} y2={p1.y + 22} />
                </g>
              )
            }

            if (el.kind === 'resistor') {
              const rw = 52
              const rh = 18
              return (
                <g key={`el-${idx}`}>
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--ink-primary)" strokeWidth={1.8} />
                  <rect
                    x={isVertical ? mx - rh / 2 : mx - rw / 2}
                    y={isVertical ? my - rw / 2 : my - rh / 2}
                    width={isVertical ? rh : rw}
                    height={isVertical ? rw : rh}
                    rx={2}
                    fill="var(--bg-main)"
                    stroke="var(--ink-primary)"
                    strokeWidth={1.8}
                  />
                  {labelText && (
                    <text
                      x={isVertical ? mx + 18 : mx}
                      y={isVertical ? my + 4 : my - 18}
                      textAnchor={isVertical ? 'start' : 'middle'}
                      fontSize="13.5"
                      fontWeight="500"
                      fill="var(--ink-primary)"
                    >
                      {renderSubscriptText(labelText)}
                    </text>
                  )}
                </g>
              )
            }

            if (el.kind === 'capacitor') {
              const gap = 8
              const plate = 28
              return (
                <g key={`el-${idx}`}>
                  {isVertical ? (
                    <>
                      <line x1={p1.x} y1={p1.y} x2={mx} y2={my - gap / 2} stroke="var(--ink-primary)" strokeWidth={1.8} />
                      <line x1={mx - plate / 2} y1={my - gap / 2} x2={mx + plate / 2} y2={my - gap / 2} stroke="var(--ink-primary)" strokeWidth={2.2} />
                      <line x1={mx - plate / 2} y1={my + gap / 2} x2={mx + plate / 2} y2={my + gap / 2} stroke="var(--ink-primary)" strokeWidth={2.2} />
                      <line x1={mx} y1={my + gap / 2} x2={p2.x} y2={p2.y} stroke="var(--ink-primary)" strokeWidth={1.8} />
                    </>
                  ) : (
                    <>
                      <line x1={p1.x} y1={p1.y} x2={mx - gap / 2} y2={my} stroke="var(--ink-primary)" strokeWidth={1.8} />
                      <line x1={mx - gap / 2} y1={my - plate / 2} x2={mx - gap / 2} y2={my + plate / 2} stroke="var(--ink-primary)" strokeWidth={2.2} />
                      <line x1={mx + gap / 2} y1={my - plate / 2} x2={mx + gap / 2} y2={my + plate / 2} stroke="var(--ink-primary)" strokeWidth={2.2} />
                      <line x1={mx + gap / 2} y1={my} x2={p2.x} y2={p2.y} stroke="var(--ink-primary)" strokeWidth={1.8} />
                    </>
                  )}
                  {labelText && (
                    <text
                      x={isVertical ? mx + 22 : mx}
                      y={isVertical ? my + 4 : my - 22}
                      textAnchor={isVertical ? 'start' : 'middle'}
                      fontSize="13.5"
                      fontWeight="500"
                      fill="var(--ink-primary)"
                    >
                      {renderSubscriptText(labelText)}
                    </text>
                  )}
                </g>
              )
            }

            if (el.kind === 'inductor') {
              const r = 7.5
              const coilLen = r * 8
              const d = isVertical
                ? `M ${p1.x} ${p1.y} L ${mx} ${my - coilLen / 2} ` +
                  Array.from({ length: 4 }, (_, i) => {
                    const y0 = my - coilLen / 2 + i * r * 2
                    return `A ${r} ${r} 0 0 1 ${mx} ${y0 + r * 2}`
                  }).join(' ') +
                  ` L ${p2.x} ${p2.y}`
                : `M ${p1.x} ${p1.y} L ${mx - coilLen / 2} ${my} ` +
                  Array.from({ length: 4 }, (_, i) => {
                    const x0 = mx - coilLen / 2 + i * r * 2
                    return `A ${r} ${r} 0 0 1 ${x0 + r * 2} ${my}`
                  }).join(' ') +
                  ` L ${p2.x} ${p2.y}`
              return (
                <g key={`el-${idx}`}>
                  <path d={d} fill="none" stroke="var(--ink-primary)" strokeWidth={1.8} />
                  {labelText && (
                    <text
                      x={isVertical ? mx + 16 : mx}
                      y={isVertical ? my + 4 : my - 16}
                      textAnchor={isVertical ? 'start' : 'middle'}
                      fontSize="13.5"
                      fontWeight="500"
                      fill="var(--ink-primary)"
                    >
                      {renderSubscriptText(labelText)}
                    </text>
                  )}
                </g>
              )
            }

            if (el.kind === 'vsource' || el.kind === 'isource') {
              return (
                <g key={`el-${idx}`}>
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--ink-primary)" strokeWidth={1.8} />
                  <circle cx={mx} cy={my} r={18} fill="var(--bg-main)" stroke="var(--ink-primary)" strokeWidth={1.8} />
                  {el.kind === 'vsource' ? (
                    <>
                      <text x={mx} y={my - 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink-primary)">+</text>
                      <text x={mx} y={my + 12} textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--ink-primary)">−</text>
                    </>
                  ) : (
                    <>
                      <line x1={mx} y1={my + 9} x2={mx} y2={my - 8} stroke="var(--ink-primary)" strokeWidth={1.8} />
                      <polygon points={`${mx},${my - 11} ${mx - 4},${my - 4} ${mx + 4},${my - 4}`} fill="var(--ink-primary)" />
                    </>
                  )}
                  {labelText && (
                    <text x={mx + 26} y={my + 4} textAnchor="start" fontSize="13" fontWeight="500" fill="var(--ink-primary)">
                      {renderSubscriptText(labelText)}
                    </text>
                  )}
                </g>
              )
            }

            if (el.kind === 'opamp') {
              const halfH = 34
              const w = 64
              return (
                <g key={`el-${idx}`}>
                  <polygon
                    points={`${p1.x - w / 2},${p1.y - halfH} ${p1.x - w / 2},${p1.y + halfH} ${p1.x + w / 2},${p1.y}`}
                    fill="var(--bg-main)"
                    stroke="var(--ink-primary)"
                    strokeWidth={2}
                  />
                  <text x={p1.x - w / 2 + 10} y={p1.y - 10} fontSize="14" fontWeight="600" fill="var(--ink-primary)">
                    {el.inverted ? '+' : '−'}
                  </text>
                  <text x={p1.x - w / 2 + 10} y={p1.y + 18} fontSize="14" fontWeight="600" fill="var(--ink-primary)">
                    {el.inverted ? '−' : '+'}
                  </text>
                  {labelText && (
                    <text x={p1.x} y={p1.y - halfH - 8} textAnchor="middle" fontSize="12.5" fontWeight="500" fill="var(--ink-primary)">
                      {renderSubscriptText(labelText)}
                    </text>
                  )}
                </g>
              )
            }

            return null
          })}
        </svg>
      </div>
    </div>
  )
}
