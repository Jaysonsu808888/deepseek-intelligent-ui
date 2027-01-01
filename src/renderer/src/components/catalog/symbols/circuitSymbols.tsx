import React from 'react'
import type { CircuitSymbolKind } from '@shared/ui-engine/symbolCatalog'

export const CIRCUIT_CELL_W = 96
export const CIRCUIT_CELL_H = 80

export interface CircuitElementInput {
  kind: CircuitSymbolKind
  from: [number, number]
  to?: [number, number]
  points?: Array<[number, number]>
  label?: string
  value?: string
  labelPos?: 'top' | 'bottom' | 'left' | 'right'
  inverted?: boolean
  flip?: boolean
  closed?: boolean
  dashed?: boolean
  core?: boolean
  orientation?: 'h' | 'v'
}

export interface CircuitBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

const GREEK_MAP: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  omega: 'ω',
  Omega: 'Ω',
  parallel: '∥',
  approx: '≈',
  times: '×',
  cdot: '·',
  pm: '±',
  le: '≤',
  ge: '≥',
  neq: '≠'
}

function replaceGreekTokens(s: string): string {
  return s
    .replace(/\\([A-Za-z]+)/g, (full, cmd: string) => GREEK_MAP[cmd] ?? full)
    .replace(/\s*\|\|\s*/g, ' ∥ ')
}

/**
 * Renders inline math-style subscripts, superscripts, and Greek symbols inside SVG `<text>`
 * WITHOUT resetting `x` on `<tspan>` — preventing DeepSeek's character overlap bug.
 */
export function renderCircuitLabel(text: string): React.ReactNode {
  const normalized = replaceGreekTokens(text)
  const tokenRe =
    /([α-ωΑ-Ω]+)?([A-Za-zα-ωΑ-Ω]+)(?:_\{([^}]+)\}|_([A-Za-z0-9]+))?(?:\^\{([^}]+)\}|\^([A-Za-z0-9+\-]+))?(['′]?)/g
  const hasScript = /[_^]/.test(normalized)
  if (!hasScript) return normalized

  const parts: React.ReactNode[] = []
  let last = 0
  let match: RegExpExecArray | null
  let k = 0

  while ((match = tokenRe.exec(normalized)) !== null) {
    const [full, greekPrefix, base, subBraced, subPlain, supBraced, supPlain, prime] = match
    const sub = subBraced ?? subPlain
    const sup = supBraced ?? supPlain
    if (!sub && !sup) continue
    if (match.index > last) {
      parts.push(<React.Fragment key={`t-${k++}`}>{normalized.slice(last, match.index)}</React.Fragment>)
    }
    if (greekPrefix) {
      parts.push(
        <tspan key={`gp-${k++}`} fontStyle="normal">
          {greekPrefix}
        </tspan>
      )
    }
    parts.push(
      <tspan key={`b-${k++}`} fontStyle={base.length <= 2 ? 'italic' : 'normal'}>
        {base}
      </tspan>
    )
    if (sub) {
      parts.push(
        <tspan key={`sub-${k++}`} dy="3.4" fontSize="0.76em" fontStyle="normal">
          {sub}
        </tspan>
      )
      parts.push(
        <tspan key={`rst-${k++}`} dy="-3.4" fontSize="0.01em">
          {'\u200B'}
        </tspan>
      )
    }
    if (sup) {
      parts.push(
        <tspan key={`sup-${k++}`} dy="-4.4" fontSize="0.74em" fontStyle="normal">
          {sup}
        </tspan>
      )
      parts.push(
        <tspan key={`srst-${k++}`} dy="4.4" fontSize="0.01em">
          {'\u200B'}
        </tspan>
      )
    }
    if (prime) {
      parts.push(
        <tspan key={`pr-${k++}`} fontStyle="normal">
          {prime}
        </tspan>
      )
    }
    last = match.index + full.length
  }

  if (last === 0) return normalized
  if (last < normalized.length) {
    parts.push(<React.Fragment key={`end-${k++}`}>{normalized.slice(last)}</React.Fragment>)
  }
  return parts
}

export function formatElementLabel(el: Pick<CircuitElementInput, 'label' | 'value'>): string {
  if (el.label) {
    if (el.value && el.value.trim().toLowerCase() !== el.label.trim().toLowerCase()) {
      return `${el.label} (${el.value})`
    }
    return el.label
  }
  return el.value || ''
}

const STROKE_MAIN = 'var(--ink-primary)'
const STROKE_MUTED = 'var(--ink-secondary)'
const FILL_BG = 'var(--bg-main)'
const FILL_SUBTLE = 'var(--bg-subtle)'
const SW_WIRE = 2
const SW_BODY = 2.15
const SW_PLATE = 2.4

function renderTwoTerminalLabel(
  labelText: string,
  mx: number,
  my: number,
  dx: number,
  dy: number,
  bodyOffset: number,
  labelPos?: 'top' | 'bottom' | 'left' | 'right'
): React.ReactNode {
  if (!labelText) return null
  const isVertical = Math.abs(dy) > Math.abs(dx) * 1.1
  let lx = mx
  let ly = my
  let anchor: 'start' | 'middle' | 'end' = 'middle'

  if (labelPos === 'left') {
    lx = mx - bodyOffset - 10
    ly = my + 5
    anchor = 'end'
  } else if (labelPos === 'right') {
    lx = mx + bodyOffset + 10
    ly = my + 5
    anchor = 'start'
  } else if (labelPos === 'bottom') {
    lx = mx
    ly = my + bodyOffset + 18
    anchor = 'middle'
  } else if (labelPos === 'top') {
    lx = mx
    ly = my - bodyOffset - 11
    anchor = 'middle'
  } else if (isVertical) {
    lx = mx + bodyOffset + 10
    ly = my + 5
    anchor = 'start'
  } else {
    lx = mx
    ly = my - bodyOffset - 11
    anchor = 'middle'
  }

  return (
    <text
      x={lx}
      y={ly}
      textAnchor={anchor}
      fontSize="15"
      fontWeight="600"
      fill={STROKE_MAIN}
      style={{ fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif' }}
    >
      {renderCircuitLabel(labelText)}
    </text>
  )
}

export function getElementZOrder(kind: CircuitSymbolKind): number {
  if (kind === 'box') return 0
  if (kind === 'wire') return 1
  if (
    kind === 'npn' ||
    kind === 'pnp' ||
    kind === 'nmos' ||
    kind === 'pmos' ||
    kind === 'njfet' ||
    kind === 'pjfet' ||
    kind === 'opamp' ||
    kind === 'transformer' ||
    kind.startsWith('gate_')
  ) {
    return 3
  }
  if (
    kind === 'ground' ||
    kind === 'vcc' ||
    kind === 'vee' ||
    kind === 'node' ||
    kind === 'terminal' ||
    kind === 'arrow' ||
    kind === 'label'
  ) {
    return 4
  }
  return 2
}

export function renderCircuitElement(
  el: CircuitElementInput,
  toPx: (pt: [number, number]) => { x: number; y: number },
  symbolStyle: 'iec' | 'ieee',
  key: string | number
): React.ReactNode {
  const p1 = toPx(el.from)
  const p2 = el.to ? toPx(el.to) : p1
  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  const len = Math.hypot(dx, dy)
  const mx = (p1.x + p2.x) / 2
  const my = (p1.y + p2.y) / 2
  const angle = Math.atan2(dy, dx) * (180 / Math.PI)
  const ux = len > 0.001 ? dx / len : 1
  const uy = len > 0.001 ? dy / len : 0
  const labelText = formatElementLabel(el)

  // ── Zone box (background) ──
  if (el.kind === 'box') {
    const bx = Math.min(p1.x, p2.x)
    const by = Math.min(p1.y, p2.y)
    const bw = Math.max(44, Math.abs(dx))
    const bh = Math.max(40, Math.abs(dy))
    return (
      <g key={key}>
        <rect
          x={bx}
          y={by}
          width={bw}
          height={bh}
          rx={10}
          fill={FILL_SUBTLE}
          fillOpacity={0.35}
          stroke="var(--border-strong)"
          strokeWidth={1.4}
          strokeDasharray="6 4"
        />
        {labelText && (
          <text x={bx + 12} y={by + 19} fontSize="13" fontWeight="600" fill={STROKE_MUTED}>
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Wire / polyline ──
  if (el.kind === 'wire') {
    if (el.points && el.points.length >= 2) {
      const d = el.points
        .map((pt, idx) => {
          const px = toPx(pt)
          return `${idx === 0 ? 'M' : 'L'} ${px.x.toFixed(1)} ${px.y.toFixed(1)}`
        })
        .join(' ')
      return (
        <path
          key={key}
          d={d}
          fill="none"
          stroke={STROKE_MAIN}
          strokeWidth={SW_WIRE}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={el.dashed ? '6 4' : undefined}
        />
      )
    }
    return (
      <line
        key={key}
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke={STROKE_MAIN}
        strokeWidth={SW_WIRE}
        strokeLinecap="round"
        strokeDasharray={el.dashed ? '6 4' : undefined}
      />
    )
  }

  // ── Reference arrow ──
  if (el.kind === 'arrow') {
    const aLen = Math.max(24, len)
    const ex = len > 0.001 ? p2.x : p1.x + 30
    const ey = len > 0.001 ? p2.y : p1.y
    const rot = len > 0.001 ? angle : 0
    return (
      <g key={key}>
        <line
          x1={p1.x}
          y1={p1.y}
          x2={ex}
          y2={ey}
          stroke={STROKE_MAIN}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <g transform={`translate(${ex}, ${ey}) rotate(${rot})`}>
          <polygon points="1,0 -10,-5 -10,5" fill={STROKE_MAIN} />
        </g>
        {labelText && aLen >= 24 && renderTwoTerminalLabel(labelText, (p1.x + ex) / 2, (p1.y + ey) / 2, ex - p1.x, ey - p1.y, 4, el.labelPos)}
      </g>
    )
  }

  // ── Pure text label ──
  if (el.kind === 'label') {
    const pos = el.labelPos || 'top'
    const anchor = pos === 'left' ? 'end' : pos === 'right' ? 'start' : 'middle'
    const ly = pos === 'bottom' ? p1.y + 20 : pos === 'top' ? p1.y - 8 : p1.y + 5
    const lx = pos === 'left' ? p1.x - 8 : pos === 'right' ? p1.x + 8 : p1.x
    return (
      <text key={key} x={lx} y={ly} textAnchor={anchor} fontSize="14.5" fontWeight="600" fill={STROKE_MAIN}>
        {renderCircuitLabel(labelText)}
      </text>
    )
  }

  // ── Node ──
  if (el.kind === 'node') {
    const pos = el.labelPos || 'top'
    return (
      <g key={key}>
        <circle cx={p1.x} cy={p1.y} r={4} fill={STROKE_MAIN} />
        {labelText && (
          <text
            x={pos === 'left' ? p1.x - 10 : pos === 'right' ? p1.x + 10 : p1.x}
            y={pos === 'bottom' ? p1.y + 20 : pos === 'left' || pos === 'right' ? p1.y + 5 : p1.y - 12}
            textAnchor={pos === 'left' ? 'end' : pos === 'right' ? 'start' : 'middle'}
            fontSize="14"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Terminal ──
  if (el.kind === 'terminal') {
    const pos = el.labelPos || 'top'
    return (
      <g key={key}>
        <circle cx={p1.x} cy={p1.y} r={5.2} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={2.2} />
        {labelText && (
          <text
            x={pos === 'left' ? p1.x - 13 : pos === 'right' ? p1.x + 13 : p1.x}
            y={pos === 'bottom' ? p1.y + 24 : pos === 'left' || pos === 'right' ? p1.y + 5 : p1.y - 15}
            textAnchor={pos === 'left' ? 'end' : pos === 'right' ? 'start' : 'middle'}
            fontSize="15.5"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Ground / VCC / VEE ──
  if (el.kind === 'ground') {
    return (
      <g key={key} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round">
        <line x1={p1.x} y1={p1.y} x2={p1.x} y2={p1.y + 13} />
        <line x1={p1.x - 16} y1={p1.y + 13} x2={p1.x + 16} y2={p1.y + 13} strokeWidth={2.2} />
        <line x1={p1.x - 10} y1={p1.y + 19.5} x2={p1.x + 10} y2={p1.y + 19.5} />
        <line x1={p1.x - 4.5} y1={p1.y + 26} x2={p1.x + 4.5} y2={p1.y + 26} />
        {labelText && (
          <text x={p1.x} y={p1.y + 42} textAnchor="middle" fontSize="12.5" fontWeight="600" stroke="none" fill={STROKE_MUTED}>
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  if (el.kind === 'vcc') {
    const railText = labelText || '+V_{CC}'
    return (
      <g key={key}>
        <line x1={p1.x} y1={p1.y} x2={p1.x} y2={p1.y - 19} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={p1.x - 14} y1={p1.y - 19} x2={p1.x + 14} y2={p1.y - 19} stroke={STROKE_MAIN} strokeWidth={2.4} strokeLinecap="round" />
        <text x={p1.x} y={p1.y - 28} textAnchor="middle" fontSize="14" fontWeight="600" fill={STROKE_MAIN}>
          {renderCircuitLabel(railText)}
        </text>
      </g>
    )
  }

  if (el.kind === 'vee') {
    const railText = labelText || '−V_{EE}'
    return (
      <g key={key}>
        <line x1={p1.x} y1={p1.y} x2={p1.x} y2={p1.y + 19} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={p1.x - 14} y1={p1.y + 19} x2={p1.x + 14} y2={p1.y + 19} stroke={STROKE_MAIN} strokeWidth={2.4} strokeLinecap="round" />
        <text x={p1.x} y={p1.y + 36} textAnchor="middle" fontSize="14" fontWeight="600" fill={STROKE_MAIN}>
          {renderCircuitLabel(railText)}
        </text>
      </g>
    )
  }

  // ── 2-Terminal: Resistor / Potentiometer / Var Resistor / Fuse ──
  if (
    el.kind === 'resistor' ||
    el.kind === 'potentiometer' ||
    el.kind === 'var_resistor' ||
    el.kind === 'fuse'
  ) {
    const half = 27
    const halfH = 10
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-half} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line x1={half} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          {symbolStyle === 'ieee' && el.kind !== 'fuse' ? (
            <path
              d={`M ${-half} 0 L -22 -8.5 L -13.5 8.5 L -4.5 -8.5 L 4.5 8.5 L 13.5 -8.5 L 22 8.5 L ${half} 0`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={SW_BODY}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : (
            <rect
              x={-half}
              y={-halfH}
              width={half * 2}
              height={halfH * 2}
              rx={1.5}
              fill={FILL_BG}
              stroke={STROKE_MAIN}
              strokeWidth={SW_BODY}
            />
          )}
          {el.kind === 'fuse' && (
            <line x1={-half} y1={0} x2={half} y2={0} stroke={STROKE_MAIN} strokeWidth={1.6} />
          )}
          {el.kind === 'potentiometer' && (
            <>
              <line x1={0} y1={-halfH - 13} x2={0} y2={-halfH - 1} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
              <polygon points={`0,${-halfH - 1} -4.2,${-halfH - 8} 4.2,${-halfH - 8}`} fill={STROKE_MAIN} />
            </>
          )}
          {el.kind === 'var_resistor' && (
            <>
              <line x1={-17} y1={17} x2={17} y2={-17} stroke={STROKE_MAIN} strokeWidth={1.7} strokeLinecap="round" />
              <polygon points="19,-19 10.5,-16 16,-10.5" fill={STROKE_MAIN} />
            </>
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, el.kind === 'potentiometer' ? 21 : 12, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Capacitors ──
  if (el.kind === 'capacitor' || el.kind === 'capacitor_pol') {
    const gap = 8
    const plateH = 16
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-gap / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line x1={gap / 2} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line x1={-gap / 2} y1={-plateH} x2={-gap / 2} y2={plateH} stroke={STROKE_MAIN} strokeWidth={SW_PLATE} strokeLinecap="round" />
          {el.kind === 'capacitor_pol' ? (
            <>
              <path
                d={`M ${gap / 2 + 3.2} ${-plateH} Q ${gap / 2 - 3.8} 0 ${gap / 2 + 3.2} ${plateH}`}
                fill="none"
                stroke={STROKE_MAIN}
                strokeWidth={SW_PLATE}
                strokeLinecap="round"
              />
              <text x={-gap / 2 - 10} y={-plateH + 6} fontSize="12" fontWeight="700" textAnchor="middle" fill={STROKE_MAIN}>
                +
              </text>
            </>
          ) : (
            <line x1={gap / 2} y1={-plateH} x2={gap / 2} y2={plateH} stroke={STROKE_MAIN} strokeWidth={SW_PLATE} strokeLinecap="round" />
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, 17, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Inductor ──
  if (el.kind === 'inductor') {
    const r = 8
    const coilHalf = r * 4
    const d = [
      `M ${-len / 2} 0 L ${-coilHalf} 0`,
      `A ${r} ${r} 0 0 1 ${-coilHalf + r * 2} 0`,
      `A ${r} ${r} 0 0 1 ${-coilHalf + r * 4} 0`,
      `A ${r} ${r} 0 0 1 ${-coilHalf + r * 6} 0`,
      `A ${r} ${r} 0 0 1 ${coilHalf} 0`,
      `L ${len / 2} 0`
    ].join(' ')
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <path d={d} fill="none" stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinecap="round" strokeLinejoin="round" />
          {el.core && (
            <>
              <line x1={-coilHalf + 2} y1={-12.5} x2={coilHalf - 2} y2={-12.5} stroke={STROKE_MAIN} strokeWidth={1.6} strokeLinecap="round" />
              <line x1={-coilHalf + 2} y1={-16.5} x2={coilHalf - 2} y2={-16.5} stroke={STROKE_MAIN} strokeWidth={1.6} strokeLinecap="round" />
            </>
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, el.core ? 18 : 13, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Diodes ──
  if (el.kind === 'diode' || el.kind === 'zener' || el.kind === 'led' || el.kind === 'schottky') {
    const dHalf = 12
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-dHalf} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line x1={dHalf} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <polygon
            points={`${-dHalf},-12 ${-dHalf},12 ${dHalf},0`}
            fill={FILL_BG}
            stroke={STROKE_MAIN}
            strokeWidth={SW_BODY}
            strokeLinejoin="round"
          />
          {el.kind === 'zener' ? (
            <path d={`M ${dHalf - 5.5} -14 L ${dHalf} -12 L ${dHalf} 12 L ${dHalf + 5.5} 14`} fill="none" stroke={STROKE_MAIN} strokeWidth={SW_PLATE} strokeLinecap="round" strokeLinejoin="round" />
          ) : el.kind === 'schottky' ? (
            <path
              d={`M ${dHalf - 4.5} -8.5 L ${dHalf - 4.5} -12.5 L ${dHalf} -12.5 L ${dHalf} 12.5 L ${dHalf + 4.5} 12.5 L ${dHalf + 4.5} 8.5`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={SW_BODY}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <line x1={dHalf} y1={-12.5} x2={dHalf} y2={12.5} stroke={STROKE_MAIN} strokeWidth={SW_PLATE} strokeLinecap="round" />
          )}
          {el.kind === 'led' && (
            <g stroke={STROKE_MAIN} strokeWidth={1.5} strokeLinecap="round">
              <line x1={-2} y1={-16} x2={6.5} y2={-24.5} />
              <polygon points="8,-26 2.2,-24 6,-20" fill={STROKE_MAIN} stroke="none" />
              <line x1={6.5} y1={-14} x2={15} y2={-22.5} />
              <polygon points="16.5,-24 10.7,-22 14.5,-18" fill={STROKE_MAIN} stroke="none" />
            </g>
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, el.kind === 'led' ? 25 : 16, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Switch ──
  if (el.kind === 'switch') {
    const gap = 19
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-gap} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line x1={gap} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line
            x1={-gap + 3}
            y1={el.closed ? 0 : -2}
            x2={gap - 3}
            y2={el.closed ? 0 : -16}
            stroke={STROKE_MAIN}
            strokeWidth={SW_BODY}
            strokeLinecap="round"
          />
          <circle cx={-gap} cy={0} r={3.5} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} />
          <circle cx={gap} cy={0} r={3.5} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} />
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, 18, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: DC Battery ──
  if (el.kind === 'vsource_dc') {
    const gap = 7.5
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-gap / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line x1={gap / 2} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          <line x1={-gap / 2} y1={-17} x2={-gap / 2} y2={17} stroke={STROKE_MAIN} strokeWidth={2.1} strokeLinecap="round" />
          <line x1={gap / 2} y1={-9.5} x2={gap / 2} y2={9.5} stroke={STROKE_MAIN} strokeWidth={3.4} strokeLinecap="round" />
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, 19, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Independent Sources & Meter (upright glyphs!) ──
  if (
    el.kind === 'vsource' ||
    el.kind === 'vsource_ac' ||
    el.kind === 'isource' ||
    el.kind === 'meter'
  ) {
    const r = 21
    const sx = p1.x + ux * (len / 2 - r)
    const sy = p1.y + uy * (len / 2 - r)
    const ex = p2.x - ux * (len / 2 - r)
    const ey = p2.y - uy * (len / 2 - r)
    const hasSpan = len >= r * 2
    const plusX = mx - ux * 9.2
    const plusY = my - uy * 9.2 + 4.5
    const minusX = mx + ux * 9.2
    const minusY = my + uy * 9.2 + 4.5
    const meterText = (el.label || el.value || 'V').slice(0, 2)
    return (
      <g key={key}>
        {hasSpan && (
          <>
            <line x1={p1.x} y1={p1.y} x2={sx} y2={sy} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
            <line x1={ex} y1={ey} x2={p2.x} y2={p2.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          </>
        )}
        <circle cx={mx} cy={my} r={r} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={SW_BODY} />
        {el.kind === 'vsource' && (
          <>
            <text x={plusX} y={plusY} textAnchor="middle" fontSize="14" fontWeight="700" fill={STROKE_MAIN}>+</text>
            <text x={minusX} y={minusY} textAnchor="middle" fontSize="15" fontWeight="700" fill={STROKE_MAIN}>−</text>
          </>
        )}
        {el.kind === 'vsource_ac' && (
          <path
            d={`M ${mx - 11} ${my} C ${mx - 5.5} ${my - 12}, ${mx - 2} ${my - 12}, ${mx} ${my} C ${mx + 2} ${my + 12}, ${mx + 5.5} ${my + 12}, ${mx + 11} ${my}`}
            fill="none"
            stroke={STROKE_MAIN}
            strokeWidth={SW_BODY}
            strokeLinecap="round"
          />
        )}
        {el.kind === 'isource' && (
          <g transform={`translate(${mx}, ${my}) rotate(${len > 0.001 ? angle : -90})`}>
            <line x1={-12} y1={0} x2={9.5} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinecap="round" />
            <polygon points="13.5,0 4.5,-5 4.5,5" fill={STROKE_MAIN} />
          </g>
        )}
        {el.kind === 'meter' && (
          <text x={mx} y={my + 5.5} textAnchor="middle" fontSize="15" fontWeight="700" fill={STROKE_MAIN}>
            {meterText}
          </text>
        )}
        {el.kind !== 'meter' && renderTwoTerminalLabel(labelText, mx, my, dx, dy, r + 3, el.labelPos)}
        {el.kind === 'meter' && el.value && el.label && renderTwoTerminalLabel(el.value, mx, my, dx, dy, r + 3, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Controlled Diamond Sources (VCVS / VCCS / CCVS / CCCS) ──
  if (el.kind === 'vcvs' || el.kind === 'vccs' || el.kind === 'ccvs' || el.kind === 'cccs') {
    const dR = 25
    const isVoltage = el.kind === 'vcvs' || el.kind === 'ccvs'
    const sx = p1.x + ux * (len / 2 - dR)
    const sy = p1.y + uy * (len / 2 - dR)
    const ex = p2.x - ux * (len / 2 - dR)
    const ey = p2.y - uy * (len / 2 - dR)
    const hasSpan = len >= dR * 2
    const plusX = mx - ux * 7.5
    const plusY = my - uy * 7.5 + 4.2
    const minusX = mx + ux * 7.5
    const minusY = my + uy * 7.5 + 4.2
    return (
      <g key={key}>
        {hasSpan && (
          <>
            <line x1={p1.x} y1={p1.y} x2={sx} y2={sy} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
            <line x1={ex} y1={ey} x2={p2.x} y2={p2.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
          </>
        )}
        <polygon
          points={`${mx},${my - dR} ${mx + dR},${my} ${mx},${my + dR} ${mx - dR},${my}`}
          fill={FILL_BG}
          stroke={STROKE_MAIN}
          strokeWidth={SW_BODY}
          strokeLinejoin="round"
        />
        {isVoltage ? (
          <>
            <text x={plusX} y={plusY} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={STROKE_MAIN}>+</text>
            <text x={minusX} y={minusY} textAnchor="middle" fontSize="13.5" fontWeight="700" fill={STROKE_MAIN}>−</text>
          </>
        ) : (
          <g transform={`translate(${mx}, ${my}) rotate(${len > 0.001 ? angle : 90})`}>
            <line x1={-12} y1={0} x2={9.5} y2={0} stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinecap="round" />
            <polygon points="13.5,0 4.5,-5 4.5,5" fill={STROKE_MAIN} />
          </g>
        )}
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, dR + 3, el.labelPos)}
      </g>
    )
  }

  // ── 3-Terminal Active: NPN / PNP BJT (dynamic toPx pin alignment!) ──
  if (el.kind === 'npn' || el.kind === 'pnp') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const pBase = toPx([el.from[0] - s, el.from[1]])
    const pTop = toPx([el.from[0], el.from[1] - 1])
    const pBot = toPx([el.from[0], el.from[1] + 1])
    const baseBarX = cx - s * 9.5
    const isNpn = el.kind === 'npn'
    const ax1 = baseBarX
    const ay1 = cy + 6.5
    const ax2 = cx
    const ay2 = cy + 18
    const arrowTip = isNpn ? { x: ax2, y: ay2 } : { x: ax1, y: ay1 }
    const arrowAng = Math.atan2(isNpn ? ay2 - ay1 : ay1 - ay2, isNpn ? ax2 - ax1 : ax1 - ax2) * (180 / Math.PI)
    return (
      <g key={key}>
        <circle cx={cx - s * 1} cy={cy} r={25.5} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.9} />
        <line x1={pBase.x} y1={cy} x2={baseBarX} y2={cy} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={cx} y1={cy - 18} x2={cx} y2={pTop.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={cx} y1={cy + 18} x2={cx} y2={pBot.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={baseBarX} y1={cy - 15} x2={baseBarX} y2={cy + 15} stroke={STROKE_MAIN} strokeWidth={3.2} strokeLinecap="round" />
        <line x1={baseBarX} y1={cy - 6.5} x2={cx} y2={cy - 18} stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinecap="round" />
        <line x1={ax1} y1={ay1} x2={ax2} y2={ay2} stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinecap="round" />
        <g transform={`translate(${arrowTip.x}, ${arrowTip.y}) rotate(${arrowAng})`}>
          <polygon points="0.5,0 -8.5,-4.2 -8.5,4.2" fill={STROKE_MAIN} />
        </g>
        {labelText && (
          <text
            x={cx + s * 33}
            y={cy + 5}
            textAnchor={s === 1 ? 'start' : 'end'}
            fontSize="15"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── 3-Terminal Active: NMOS / PMOS (dynamic toPx pin alignment!) ──
  if (el.kind === 'nmos' || el.kind === 'pmos') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const pGate = toPx([el.from[0] - s, el.from[1]])
    const pTop = toPx([el.from[0], el.from[1] - 1])
    const pBot = toPx([el.from[0], el.from[1] + 1])
    const gateX = cx - s * 14.5
    const chanX = cx - s * 8.5
    const isNmos = el.kind === 'nmos'
    const arrowTipX = isNmos ? chanX : cx + s * 0.5
    const arrowDir = isNmos ? (s === 1 ? 180 : 0) : (s === 1 ? 0 : 180)
    return (
      <g key={key}>
        <circle cx={cx - s * 2} cy={cy} r={26} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.8} strokeOpacity={0.8} />
        <line x1={pGate.x} y1={cy} x2={gateX} y2={cy} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={cx} y1={cy - 14} x2={cx} y2={pTop.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={cx} y1={cy + 14} x2={cx} y2={pBot.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={gateX} y1={cy - 16} x2={gateX} y2={cy + 16} stroke={STROKE_MAIN} strokeWidth={SW_PLATE} strokeLinecap="round" />
        <line x1={chanX} y1={cy - 17} x2={chanX} y2={cy - 8.5} stroke={STROKE_MAIN} strokeWidth={2.7} strokeLinecap="round" />
        <line x1={chanX} y1={cy - 4.2} x2={chanX} y2={cy + 4.2} stroke={STROKE_MAIN} strokeWidth={2.7} strokeLinecap="round" />
        <line x1={chanX} y1={cy + 8.5} x2={chanX} y2={cy + 17} stroke={STROKE_MAIN} strokeWidth={2.7} strokeLinecap="round" />
        <line x1={chanX} y1={cy - 14} x2={cx} y2={cy - 14} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={chanX} y1={cy + 14} x2={cx} y2={cy + 14} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={chanX} y1={cy} x2={cx} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.8} />
        <line x1={cx} y1={cy} x2={cx} y2={cy + 14} stroke={STROKE_MAIN} strokeWidth={1.8} />
        <g transform={`translate(${arrowTipX}, ${cy}) rotate(${arrowDir})`}>
          <polygon points="0,0 -7,-3.5 -7,3.5" fill={STROKE_MAIN} />
        </g>
        {labelText && (
          <text
            x={cx + s * 33}
            y={cy + 5}
            textAnchor={s === 1 ? 'start' : 'end'}
            fontSize="15"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── 3-Terminal Active: NJFET / PJFET (dynamic toPx pin alignment!) ──
  if (el.kind === 'njfet' || el.kind === 'pjfet') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const pGate = toPx([el.from[0] - s, el.from[1]])
    const pTop = toPx([el.from[0], el.from[1] - 1])
    const pBot = toPx([el.from[0], el.from[1] + 1])
    const chanX = cx - s * 8.5
    const isN = el.kind === 'njfet'
    const arrowTipX = isN ? chanX : chanX - s * 11.5
    const arrowDir = isN ? (s === 1 ? 0 : 180) : (s === 1 ? 180 : 0)
    return (
      <g key={key}>
        <circle cx={cx - s * 1} cy={cy} r={25.5} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.8} strokeOpacity={0.8} />
        <line x1={pGate.x} y1={cy} x2={chanX} y2={cy} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={cx} y1={cy - 14} x2={cx} y2={pTop.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={cx} y1={cy + 14} x2={cx} y2={pBot.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <line x1={chanX} y1={cy - 18} x2={chanX} y2={cy + 18} stroke={STROKE_MAIN} strokeWidth={3} strokeLinecap="round" />
        <line x1={chanX} y1={cy - 14} x2={cx} y2={cy - 14} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} />
        <line x1={chanX} y1={cy + 14} x2={cx} y2={cy + 14} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} />
        <g transform={`translate(${arrowTipX}, ${cy}) rotate(${arrowDir})`}>
          <polygon points="0,0 -7.5,-3.8 -7.5,3.8" fill={STROKE_MAIN} />
        </g>
        {labelText && (
          <text
            x={cx + s * 33}
            y={cy + 5}
            textAnchor={s === 1 ? 'start' : 'end'}
            fontSize="15"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Op-Amp (dynamic toPx pin alignment!) ──
  if (el.kind === 'opamp') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const pInTop = toPx([el.from[0] - s, el.from[1] - 0.5])
    const pInBot = toPx([el.from[0] - s, el.from[1] + 0.5])
    const pOut = toPx([el.from[0] + s, el.from[1]])
    const baseX = cx - s * 42
    const tipX = cx + s * 44
    const halfH = 54
    const portYOff = Math.min(44, Math.max(24, Math.abs(pInTop.y - cy)))
    const kneeX = baseX - s * 10
    return (
      <g key={key}>
        <path
          d={`M ${pInTop.x} ${pInTop.y} L ${kneeX} ${pInTop.y} L ${kneeX} ${cy - portYOff} L ${baseX} ${cy - portYOff}`}
          fill="none"
          stroke={STROKE_MAIN}
          strokeWidth={SW_WIRE}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={`M ${pInBot.x} ${pInBot.y} L ${kneeX} ${pInBot.y} L ${kneeX} ${cy + portYOff} L ${baseX} ${cy + portYOff}`}
          fill="none"
          stroke={STROKE_MAIN}
          strokeWidth={SW_WIRE}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1={tipX} y1={cy} x2={pOut.x} y2={pOut.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        <polygon
          points={`${baseX},${cy - halfH} ${baseX},${cy + halfH} ${tipX},${cy}`}
          fill={FILL_BG}
          stroke={STROKE_MAIN}
          strokeWidth={2.3}
          strokeLinejoin="round"
        />
        <text x={baseX + s * 15} y={cy - portYOff + 5.5} textAnchor="middle" fontSize="16" fontWeight="700" fill={STROKE_MAIN}>
          {el.inverted ? '+' : '−'}
        </text>
        <text x={baseX + s * 15} y={cy + portYOff + 5.5} textAnchor="middle" fontSize="16" fontWeight="700" fill={STROKE_MAIN}>
          {el.inverted ? '−' : '+'}
        </text>
        {labelText && (
          <text x={cx} y={cy - halfH - 9} textAnchor="middle" fontSize="14.5" fontWeight="600" fill={STROKE_MAIN}>
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Transformer (dynamic toPx pin alignment!) ──
  if (el.kind === 'transformer') {
    const cx = p1.x
    const cy = p1.y
    const pLT = toPx([el.from[0] - 1, el.from[1] - 0.5])
    const pLB = toPx([el.from[0] - 1, el.from[1] + 0.5])
    const pRT = toPx([el.from[0] + 1, el.from[1] - 0.5])
    const pRB = toPx([el.from[0] + 1, el.from[1] + 0.5])
    const r = 8.5
    const coilHalf = r * 4
    const leftD =
      `M ${pLT.x} ${pLT.y} L ${cx - 13} ${pLT.y} L ${cx - 13} ${cy - coilHalf} ` +
      Array.from({ length: 4 }, (_, i) => `A ${r} ${r} 0 0 1 ${cx - 13} ${cy - coilHalf + (i + 1) * r * 2}`).join(' ') +
      ` L ${cx - 13} ${pLB.y} L ${pLB.x} ${pLB.y}`
    const rightD =
      `M ${pRT.x} ${pRT.y} L ${cx + 13} ${pRT.y} L ${cx + 13} ${cy - coilHalf} ` +
      Array.from({ length: 4 }, (_, i) => `A ${r} ${r} 0 0 0 ${cx + 13} ${cy - coilHalf + (i + 1) * r * 2}`).join(' ') +
      ` L ${cx + 13} ${pRB.y} L ${pRB.x} ${pRB.y}`
    return (
      <g key={key}>
        <path d={leftD} fill="none" stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinecap="round" strokeLinejoin="round" />
        <path d={rightD} fill="none" stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinecap="round" strokeLinejoin="round" />
        <line x1={cx - 2.5} y1={cy - 36} x2={cx - 2.5} y2={cy + 36} stroke={STROKE_MAIN} strokeWidth={2} strokeLinecap="round" />
        <line x1={cx + 2.5} y1={cy - 36} x2={cx + 2.5} y2={cy + 36} stroke={STROKE_MAIN} strokeWidth={2} strokeLinecap="round" />
        <circle cx={cx - 22} cy={cy - 27} r={3} fill={STROKE_MAIN} />
        <circle cx={cx + 22} cy={cy - 27} r={3} fill={STROKE_MAIN} />
        {labelText && (
          <text x={cx} y={cy - 46} textAnchor="middle" fontSize="14" fontWeight="600" fill={STROKE_MAIN}>
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Digital Logic Gates (dynamic toPx pin alignment!) ──
  if (el.kind.startsWith('gate_')) {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const isNot = el.kind === 'gate_not'
    const hasBubble = el.kind === 'gate_not' || el.kind === 'gate_nand' || el.kind === 'gate_nor'
    const isOrStyle = el.kind === 'gate_or' || el.kind === 'gate_nor' || el.kind === 'gate_xor'
    const outX = hasBubble ? cx + s * 37 : cx + s * 29
    const pIn = toPx([el.from[0] - s, el.from[1]])
    const pInTop = toPx([el.from[0] - s, el.from[1] - 0.5])
    const pInBot = toPx([el.from[0] - s, el.from[1] + 0.5])
    const pOut = toPx([el.from[0] + s, el.from[1]])
    const kneeX = cx - s * 46

    return (
      <g key={key}>
        {isNot ? (
          <line x1={pIn.x} y1={cy} x2={cx - s * 23} y2={cy} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />
        ) : (
          <>
            <path
              d={`M ${pInTop.x} ${pInTop.y} L ${kneeX} ${pInTop.y} L ${kneeX} ${cy - 13} L ${cx - s * (isOrStyle ? 22 : 28)} ${cy - 13}`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={SW_WIRE}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={`M ${pInBot.x} ${pInBot.y} L ${kneeX} ${pInBot.y} L ${kneeX} ${cy + 13} L ${cx - s * (isOrStyle ? 22 : 28)} ${cy + 13}`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={SW_WIRE}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        <line x1={outX} y1={cy} x2={pOut.x} y2={pOut.y} stroke={STROKE_MAIN} strokeWidth={SW_WIRE} strokeLinecap="round" />

        <g transform={`translate(${cx}, ${cy}) scale(${s}, 1)`}>
          {isNot && (
            <polygon points="-23,-23 -23,23 25,0" fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={SW_BODY} strokeLinejoin="round" />
          )}
          {(el.kind === 'gate_and' || el.kind === 'gate_nand') && (
            <path
              d="M -28 -25 L 0 -25 A 25 25 0 0 1 0 25 L -28 25 Z"
              fill={FILL_BG}
              stroke={STROKE_MAIN}
              strokeWidth={SW_BODY}
              strokeLinejoin="round"
            />
          )}
          {isOrStyle && (
            <path
              d="M -29 -25 Q -16 0 -29 25 L -6 25 Q 16 24 27 0 Q 16 -24 -6 -25 Z"
              fill={FILL_BG}
              stroke={STROKE_MAIN}
              strokeWidth={SW_BODY}
              strokeLinejoin="round"
            />
          )}
          {el.kind === 'gate_xor' && (
            <path
              d="M -36 -25 Q -23 0 -36 25"
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={SW_BODY}
              strokeLinecap="round"
            />
          )}
          {hasBubble && (
            <circle cx={isNot ? 30.5 : 31.5} cy={0} r={5.2} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={SW_BODY} />
          )}
        </g>

        {labelText && (
          <text x={cx} y={cy - 35} textAnchor="middle" fontSize="13.5" fontWeight="600" fill={STROKE_MAIN}>
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  return null
}

/**
 * Miniature standalone SVG glyph for `<SymbolTable>` and the in-app Symbol Library modal.
 * Uses normalized grid projection so dynamic `toPx` pins stay perfectly aligned.
 */
export const CircuitSymbolGlyph: React.FC<{
  kind: CircuitSymbolKind
  width?: number
  height?: number
  symbolStyle?: 'iec' | 'ieee'
}> = ({ kind, width = 84, height = 56, symbolStyle = 'iec' }) => {
  const isThreeTerm =
    kind === 'npn' ||
    kind === 'pnp' ||
    kind === 'nmos' ||
    kind === 'pmos' ||
    kind === 'njfet' ||
    kind === 'pjfet' ||
    kind === 'opamp' ||
    kind === 'transformer' ||
    kind.startsWith('gate_')
  const isPoint =
    kind === 'ground' ||
    kind === 'vcc' ||
    kind === 'vee' ||
    kind === 'node' ||
    kind === 'terminal' ||
    kind === 'label'

  const toPx = (pt: [number, number]) => ({
    x: pt[0] * CIRCUIT_CELL_W,
    y: pt[1] * CIRCUIT_CELL_H
  })
  let viewBox = '-52 -32 104 64'
  let elem: CircuitElementInput = { kind, from: [-0.46, 0], to: [0.46, 0] }

  if (isThreeTerm) {
    if (kind === 'opamp') {
      viewBox = '-76 -62 152 124'
    } else if (kind === 'transformer') {
      viewBox = '-92 -52 184 104'
    } else if (kind.startsWith('gate_')) {
      viewBox = '-86 -48 172 96'
    } else {
      viewBox = '-66 -54 132 108'
    }
    elem = { kind, from: [0, 0] }
  } else if (kind === 'vcc') {
    viewBox = '-36 -46 72 60'
    elem = { kind, from: [0, 0.1], label: '+V' }
  } else if (kind === 'vee') {
    viewBox = '-36 -14 72 62'
    elem = { kind, from: [0, -0.08], label: '−V' }
  } else if (kind === 'ground') {
    viewBox = '-28 -8 56 48'
    elem = { kind, from: [0, -0.02] }
  } else if (kind === 'box') {
    viewBox = '-46 -28 92 56'
    elem = { kind, from: [-0.4, -0.25], to: [0.4, 0.25], label: '模块' }
  } else if (isPoint) {
    viewBox = '-36 -28 72 56'
    elem = { kind, from: [0, 0], label: kind === 'label' ? 'u_o' : undefined }
  } else if (kind === 'vsource' || kind === 'isource' || kind === 'vcvs' || kind === 'vccs' || kind === 'ccvs' || kind === 'cccs') {
    viewBox = '-52 -34 104 68'
    elem = { kind, from: [-0.46, 0], to: [0.46, 0] }
  } else if (kind === 'meter') {
    viewBox = '-50 -32 100 64'
    elem = { kind, from: [-0.46, 0], to: [0.46, 0], label: 'V' }
  } else if (kind === 'led') {
    viewBox = '-50 -38 100 64'
    elem = { kind, from: [-0.46, 0], to: [0.46, 0] }
  } else if (kind === 'arrow') {
    viewBox = '-48 -24 96 48'
    elem = { kind, from: [-0.38, 0], to: [0.38, 0] }
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={viewBox}
      className="block shrink-0"
      aria-hidden="true"
    >
      {renderCircuitElement(elem, toPx, symbolStyle, kind)}
    </svg>
  )
}
