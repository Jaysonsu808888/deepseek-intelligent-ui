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
  return s.replace(/\\([A-Za-z]+)/g, (full, cmd: string) => GREEK_MAP[cmd] ?? full)
}

/**
 * Renders inline math-style subscripts, superscripts, and Greek symbols inside SVG `<text>`
 * WITHOUT resetting `x` on `<tspan>` — preventing DeepSeek's character overlap bug.
 * Examples:
 *  - "v_i" -> vᵢ
 *  - "R_{be}" -> R_be
 *  - "R_L'" -> R_L'
 *  - "g_m u_{gs}" -> g_m u_gs
 *  - "\beta i_b" -> β i_b
 *  - "+V_{CC}" -> +V_CC
 */
export function renderCircuitLabel(text: string): React.ReactNode {
  const normalized = replaceGreekTokens(text)
  const tokenRe = /([A-Za-zα-ωΑ-Ω]+)(?:_\{([^}]+)\}|_([A-Za-z0-9']+))?(?:\^\{([^}]+)\}|\^([A-Za-z0-9+\-']+))?/g
  const hasScript = /[_^]/.test(normalized)
  if (!hasScript) return normalized

  const parts: React.ReactNode[] = []
  let last = 0
  let match: RegExpExecArray | null
  let k = 0

  while ((match = tokenRe.exec(normalized)) !== null) {
    const [full, base, subBraced, subPlain, supBraced, supPlain] = match
    const sub = subBraced ?? subPlain
    const sup = supBraced ?? supPlain
    if (!sub && !sup) continue
    if (match.index > last) {
      parts.push(<React.Fragment key={`t-${k++}`}>{normalized.slice(last, match.index)}</React.Fragment>)
    }
    parts.push(
      <tspan key={`b-${k++}`} fontStyle={base.length <= 2 ? 'italic' : 'normal'}>
        {base}
      </tspan>
    )
    if (sub) {
      parts.push(
        <tspan key={`sub-${k++}`} dy="3.2" fontSize="0.76em" fontStyle="normal">
          {sub}
        </tspan>
      )
      parts.push(
        <tspan key={`rst-${k++}`} dy="-3.2" fontSize="0.01em">
          {'\u200B'}
        </tspan>
      )
    }
    if (sup) {
      parts.push(
        <tspan key={`sup-${k++}`} dy="-4.2" fontSize="0.74em" fontStyle="normal">
          {sup}
        </tspan>
      )
      parts.push(
        <tspan key={`srst-${k++}`} dy="4.2" fontSize="0.01em">
          {'\u200B'}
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
    ly = my + 4
    anchor = 'end'
  } else if (labelPos === 'right') {
    lx = mx + bodyOffset + 10
    ly = my + 4
    anchor = 'start'
  } else if (labelPos === 'bottom') {
    lx = mx
    ly = my + bodyOffset + 16
    anchor = 'middle'
  } else if (labelPos === 'top') {
    lx = mx
    ly = my - bodyOffset - 10
    anchor = 'middle'
  } else if (isVertical) {
    lx = mx + bodyOffset + 10
    ly = my + 4
    anchor = 'start'
  } else {
    lx = mx
    ly = my - bodyOffset - 10
    anchor = 'middle'
  }

  return (
    <text
      x={lx}
      y={ly}
      textAnchor={anchor}
      fontSize="13"
      fontWeight="500"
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
    const bw = Math.max(40, Math.abs(dx))
    const bh = Math.max(36, Math.abs(dy))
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
          strokeWidth={1.3}
          strokeDasharray="6 4"
        />
        {labelText && (
          <text x={bx + 10} y={by + 16} fontSize="11.5" fontWeight="600" fill={STROKE_MUTED}>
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
          strokeWidth={1.8}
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
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeDasharray={el.dashed ? '6 4' : undefined}
      />
    )
  }

  // ── Reference arrow ──
  if (el.kind === 'arrow') {
    const aLen = Math.max(24, len)
    const ex = len > 0.001 ? p2.x : p1.x + 28
    const ey = len > 0.001 ? p2.y : p1.y
    const rot = len > 0.001 ? angle : 0
    return (
      <g key={key}>
        <line
          x1={p1.x}
          y1={p1.y}
          x2={ex}
          y2={ey}
          stroke="var(--ink-primary)"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <g transform={`translate(${ex}, ${ey}) rotate(${rot})`}>
          <polygon points="1,0 -9,-4.5 -9,4.5" fill={STROKE_MAIN} />
        </g>
        {labelText && aLen >= 24 && renderTwoTerminalLabel(labelText, (p1.x + ex) / 2, (p1.y + ey) / 2, ex - p1.x, ey - p1.y, 4, el.labelPos)}
      </g>
    )
  }

  // ── Pure text label ──
  if (el.kind === 'label') {
    const pos = el.labelPos || 'top'
    const anchor = pos === 'left' ? 'end' : pos === 'right' ? 'start' : 'middle'
    const ly = pos === 'bottom' ? p1.y + 18 : pos === 'top' ? p1.y - 8 : p1.y + 4
    const lx = pos === 'left' ? p1.x - 8 : pos === 'right' ? p1.x + 8 : p1.x
    return (
      <text key={key} x={lx} y={ly} textAnchor={anchor} fontSize="13" fontWeight="500" fill={STROKE_MAIN}>
        {renderCircuitLabel(labelText)}
      </text>
    )
  }

  // ── Node ──
  if (el.kind === 'node') {
    const pos = el.labelPos || 'top'
    return (
      <g key={key}>
        <circle cx={p1.x} cy={p1.y} r={3.6} fill={STROKE_MAIN} />
        {labelText && (
          <text
            x={pos === 'left' ? p1.x - 10 : pos === 'right' ? p1.x + 10 : p1.x}
            y={pos === 'bottom' ? p1.y + 18 : pos === 'left' || pos === 'right' ? p1.y + 4 : p1.y - 11}
            textAnchor={pos === 'left' ? 'end' : pos === 'right' ? 'start' : 'middle'}
            fontSize="12.5"
            fontWeight="500"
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
        <circle cx={p1.x} cy={p1.y} r={4.8} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={2} />
        {labelText && (
          <text
            x={pos === 'left' ? p1.x - 12 : pos === 'right' ? p1.x + 12 : p1.x}
            y={pos === 'bottom' ? p1.y + 22 : pos === 'left' || pos === 'right' ? p1.y + 4 : p1.y - 14}
            textAnchor={pos === 'left' ? 'end' : pos === 'right' ? 'start' : 'middle'}
            fontSize="13.5"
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
      <g key={key} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round">
        <line x1={p1.x} y1={p1.y} x2={p1.x} y2={p1.y + 12} />
        <line x1={p1.x - 14} y1={p1.y + 12} x2={p1.x + 14} y2={p1.y + 12} strokeWidth={2} />
        <line x1={p1.x - 9} y1={p1.y + 18} x2={p1.x + 9} y2={p1.y + 18} />
        <line x1={p1.x - 4} y1={p1.y + 24} x2={p1.x + 4} y2={p1.y + 24} />
        {labelText && (
          <text x={p1.x} y={p1.y + 39} textAnchor="middle" fontSize="11" stroke="none" fill={STROKE_MUTED}>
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
        <line x1={p1.x} y1={p1.y} x2={p1.x} y2={p1.y - 18} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={p1.x - 13} y1={p1.y - 18} x2={p1.x + 13} y2={p1.y - 18} stroke={STROKE_MAIN} strokeWidth={2.2} strokeLinecap="round" />
        <text x={p1.x} y={p1.y - 26} textAnchor="middle" fontSize="12.5" fontWeight="600" fill={STROKE_MAIN}>
          {renderCircuitLabel(railText)}
        </text>
      </g>
    )
  }

  if (el.kind === 'vee') {
    const railText = labelText || '−V_{EE}'
    return (
      <g key={key}>
        <line x1={p1.x} y1={p1.y} x2={p1.x} y2={p1.y + 18} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={p1.x - 13} y1={p1.y + 18} x2={p1.x + 13} y2={p1.y + 18} stroke={STROKE_MAIN} strokeWidth={2.2} strokeLinecap="round" />
        <text x={p1.x} y={p1.y + 34} textAnchor="middle" fontSize="12.5" fontWeight="600" fill={STROKE_MAIN}>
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
    const half = 26
    const halfH = 9
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-half} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={half} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          {symbolStyle === 'ieee' && el.kind !== 'fuse' ? (
            <path
              d={`M ${-half} 0 L -21 -8 L -13 8 L -5 -8 L 3 8 L 11 -8 L 19 8 L ${half} 0`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={1.9}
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
              strokeWidth={1.9}
            />
          )}
          {el.kind === 'fuse' && (
            <line x1={-half} y1={0} x2={half} y2={0} stroke={STROKE_MAIN} strokeWidth={1.4} />
          )}
          {el.kind === 'potentiometer' && (
            <>
              <line x1={0} y1={-halfH - 12} x2={0} y2={-halfH - 1} stroke={STROKE_MAIN} strokeWidth={1.6} strokeLinecap="round" />
              <polygon points={`0,${-halfH - 1} -3.8,${-halfH - 7.5} 3.8,${-halfH - 7.5}`} fill={STROKE_MAIN} />
            </>
          )}
          {el.kind === 'var_resistor' && (
            <>
              <line x1={-16} y1={16} x2={16} y2={-16} stroke={STROKE_MAIN} strokeWidth={1.5} strokeLinecap="round" />
              <polygon points="18,-18 10,-15.5 15.5,-10" fill={STROKE_MAIN} />
            </>
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, el.kind === 'potentiometer' ? 19 : 11, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Capacitors ──
  if (el.kind === 'capacitor' || el.kind === 'capacitor_pol') {
    const gap = 8
    const plateH = 15
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-gap / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={gap / 2} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={-gap / 2} y1={-plateH} x2={-gap / 2} y2={plateH} stroke={STROKE_MAIN} strokeWidth={2.2} strokeLinecap="round" />
          {el.kind === 'capacitor_pol' ? (
            <>
              <path
                d={`M ${gap / 2 + 3} ${-plateH} Q ${gap / 2 - 3.5} 0 ${gap / 2 + 3} ${plateH}`}
                fill="none"
                stroke={STROKE_MAIN}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              <text x={-gap / 2 - 9} y={-plateH + 6} fontSize="11" fontWeight="700" textAnchor="middle" fill={STROKE_MAIN}>
                +
              </text>
            </>
          ) : (
            <line x1={gap / 2} y1={-plateH} x2={gap / 2} y2={plateH} stroke={STROKE_MAIN} strokeWidth={2.2} strokeLinecap="round" />
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, 16, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Inductor ──
  if (el.kind === 'inductor') {
    const r = 7.5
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
          <path d={d} fill="none" stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
          {el.core && (
            <>
              <line x1={-coilHalf + 2} y1={-12} x2={coilHalf - 2} y2={-12} stroke={STROKE_MAIN} strokeWidth={1.5} strokeLinecap="round" />
              <line x1={-coilHalf + 2} y1={-15.5} x2={coilHalf - 2} y2={-15.5} stroke={STROKE_MAIN} strokeWidth={1.5} strokeLinecap="round" />
            </>
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, el.core ? 17 : 12, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Diodes ──
  if (el.kind === 'diode' || el.kind === 'zener' || el.kind === 'led' || el.kind === 'schottky') {
    const dHalf = 11
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-dHalf} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={dHalf} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <polygon
            points={`${-dHalf},-11 ${-dHalf},11 ${dHalf},0`}
            fill={FILL_BG}
            stroke={STROKE_MAIN}
            strokeWidth={1.9}
            strokeLinejoin="round"
          />
          {el.kind === 'zener' ? (
            <path d={`M ${dHalf - 5} -13 L ${dHalf} -11 L ${dHalf} 11 L ${dHalf + 5} 13`} fill="none" stroke={STROKE_MAIN} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
          ) : el.kind === 'schottky' ? (
            <path
              d={`M ${dHalf - 4} -8 L ${dHalf - 4} -11.5 L ${dHalf} -11.5 L ${dHalf} 11.5 L ${dHalf + 4} 11.5 L ${dHalf + 4} 8`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <line x1={dHalf} y1={-11.5} x2={dHalf} y2={11.5} stroke={STROKE_MAIN} strokeWidth={2.2} strokeLinecap="round" />
          )}
          {el.kind === 'led' && (
            <g stroke={STROKE_MAIN} strokeWidth={1.3} strokeLinecap="round">
              <line x1={-2} y1={-15} x2={6} y2={-23} />
              <polygon points="7.5,-24.5 2,-22.5 5.5,-19" fill={STROKE_MAIN} stroke="none" />
              <line x1={6} y1={-13} x2={14} y2={-21} />
              <polygon points="15.5,-22.5 10,-20.5 13.5,-17" fill={STROKE_MAIN} stroke="none" />
            </g>
          )}
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, el.kind === 'led' ? 24 : 15, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Switch ──
  if (el.kind === 'switch') {
    const gap = 18
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-gap} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={gap} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line
            x1={-gap + 3}
            y1={el.closed ? 0 : -2}
            x2={gap - 3}
            y2={el.closed ? 0 : -15}
            stroke={STROKE_MAIN}
            strokeWidth={2.1}
            strokeLinecap="round"
          />
          <circle cx={-gap} cy={0} r={3.2} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.8} />
          <circle cx={gap} cy={0} r={3.2} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.8} />
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, 17, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: DC Battery ──
  if (el.kind === 'vsource_dc') {
    const gap = 7
    return (
      <g key={key}>
        <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
          <line x1={-len / 2} y1={0} x2={-gap / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={gap / 2} y1={0} x2={len / 2} y2={0} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={-gap / 2} y1={-16} x2={-gap / 2} y2={16} stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" />
          <line x1={gap / 2} y1={-9} x2={gap / 2} y2={9} stroke={STROKE_MAIN} strokeWidth={3.2} strokeLinecap="round" />
        </g>
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, 18, el.labelPos)}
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
    const r = 19
    const sx = p1.x + ux * (len / 2 - r)
    const sy = p1.y + uy * (len / 2 - r)
    const ex = p2.x - ux * (len / 2 - r)
    const ey = p2.y - uy * (len / 2 - r)
    const hasSpan = len >= r * 2
    const plusX = mx - ux * 8.5
    const plusY = my - uy * 8.5 + 4
    const minusX = mx + ux * 8.5
    const minusY = my + uy * 8.5 + 4
    const meterText = (el.label || el.value || 'V').slice(0, 2)
    return (
      <g key={key}>
        {hasSpan && (
          <>
            <line x1={p1.x} y1={p1.y} x2={sx} y2={sy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
            <line x1={ex} y1={ey} x2={p2.x} y2={p2.y} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          </>
        )}
        <circle cx={mx} cy={my} r={r} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.9} />
        {el.kind === 'vsource' && (
          <>
            <text x={plusX} y={plusY} textAnchor="middle" fontSize="13" fontWeight="700" fill={STROKE_MAIN}>+</text>
            <text x={minusX} y={minusY} textAnchor="middle" fontSize="14" fontWeight="700" fill={STROKE_MAIN}>−</text>
          </>
        )}
        {el.kind === 'vsource_ac' && (
          <path
            d={`M ${mx - 10} ${my} C ${mx - 5} ${my - 11}, ${mx - 2} ${my - 11}, ${mx} ${my} C ${mx + 2} ${my + 11}, ${mx + 5} ${my + 11}, ${mx + 10} ${my}`}
            fill="none"
            stroke={STROKE_MAIN}
            strokeWidth={1.9}
            strokeLinecap="round"
          />
        )}
        {el.kind === 'isource' && (
          <g transform={`translate(${mx}, ${my}) rotate(${len > 0.001 ? angle : -90})`}>
            <line x1={-11} y1={0} x2={9} y2={0} stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" />
            <polygon points="12.5,0 4.5,-4.5 4.5,4.5" fill={STROKE_MAIN} />
          </g>
        )}
        {el.kind === 'meter' && (
          <text x={mx} y={my + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill={STROKE_MAIN}>
            {meterText}
          </text>
        )}
        {el.kind !== 'meter' && renderTwoTerminalLabel(labelText, mx, my, dx, dy, r + 2, el.labelPos)}
        {el.kind === 'meter' && el.value && el.label && renderTwoTerminalLabel(el.value, mx, my, dx, dy, r + 2, el.labelPos)}
      </g>
    )
  }

  // ── 2-Terminal: Controlled Diamond Sources (VCVS / VCCS / CCVS / CCCS) ──
  if (el.kind === 'vcvs' || el.kind === 'vccs' || el.kind === 'ccvs' || el.kind === 'cccs') {
    const dR = 24
    const isVoltage = el.kind === 'vcvs' || el.kind === 'ccvs'
    const sx = p1.x + ux * (len / 2 - dR)
    const sy = p1.y + uy * (len / 2 - dR)
    const ex = p2.x - ux * (len / 2 - dR)
    const ey = p2.y - uy * (len / 2 - dR)
    const hasSpan = len >= dR * 2
    const plusX = mx - ux * 6.8
    const plusY = my - uy * 6.8 + 4
    const minusX = mx + ux * 6.8
    const minusY = my + uy * 6.8 + 4
    return (
      <g key={key}>
        {hasSpan && (
          <>
            <line x1={p1.x} y1={p1.y} x2={sx} y2={sy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
            <line x1={ex} y1={ey} x2={p2.x} y2={p2.y} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
          </>
        )}
        <polygon
          points={`${mx},${my - dR} ${mx + dR},${my} ${mx},${my + dR} ${mx - dR},${my}`}
          fill={FILL_BG}
          stroke={STROKE_MAIN}
          strokeWidth={1.9}
          strokeLinejoin="round"
        />
        {isVoltage ? (
          <>
            <text x={plusX} y={plusY} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={STROKE_MAIN}>+</text>
            <text x={minusX} y={minusY} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={STROKE_MAIN}>−</text>
          </>
        ) : (
          <g transform={`translate(${mx}, ${my}) rotate(${len > 0.001 ? angle : 90})`}>
            <line x1={-11} y1={0} x2={9} y2={0} stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" />
            <polygon points="12.5,0 4.5,-4.5 4.5,4.5" fill={STROKE_MAIN} />
          </g>
        )}
        {renderTwoTerminalLabel(labelText, mx, my, dx, dy, dR + 2, el.labelPos)}
      </g>
    )
  }

  // ── 3-Terminal Active: NPN / PNP BJT ──
  if (el.kind === 'npn' || el.kind === 'pnp') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const baseBarX = cx - s * 9
    const isNpn = el.kind === 'npn'
    const ax1 = baseBarX
    const ay1 = cy + 6
    const ax2 = cx
    const ay2 = cy + 17
    const arrowTip = isNpn ? { x: ax2, y: ay2 } : { x: ax1, y: ay1 }
    const arrowAng = Math.atan2(isNpn ? ay2 - ay1 : ay1 - ay2, isNpn ? ax2 - ax1 : ax1 - ax2) * (180 / Math.PI)
    return (
      <g key={key}>
        {/* Outer circle */}
        <circle cx={cx - s * 1} cy={cy} r={24} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.6} />
        {/* Leads aligned exactly to [x-s, y], [x, y-1], [x, y+1] */}
        <line x1={cx - s * CIRCUIT_CELL_W} y1={cy} x2={baseBarX} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx} y1={cy - 17} x2={cx} y2={cy - CIRCUIT_CELL_H} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx} y1={cy + 17} x2={cx} y2={cy + CIRCUIT_CELL_H} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        {/* Base bar */}
        <line x1={baseBarX} y1={cy - 14} x2={baseBarX} y2={cy + 14} stroke={STROKE_MAIN} strokeWidth={3} strokeLinecap="round" />
        {/* Collector & Emitter legs */}
        <line x1={baseBarX} y1={cy - 6} x2={cx} y2={cy - 17} stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" />
        <line x1={ax1} y1={ay1} x2={ax2} y2={ay2} stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" />
        {/* Emitter arrow */}
        <g transform={`translate(${arrowTip.x}, ${arrowTip.y}) rotate(${arrowAng})`}>
          <polygon points="0.5,0 -8,-4 -8,4" fill={STROKE_MAIN} />
        </g>
        {labelText && (
          <text
            x={cx + s * 30}
            y={cy + 4}
            textAnchor={s === 1 ? 'start' : 'end'}
            fontSize="13"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── 3-Terminal Active: NMOS / PMOS ──
  if (el.kind === 'nmos' || el.kind === 'pmos') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const gateX = cx - s * 14
    const chanX = cx - s * 8
    const isNmos = el.kind === 'nmos'
    const arrowTipX = isNmos ? chanX : cx + s * 0.5
    const arrowDir = isNmos ? (s === 1 ? 180 : 0) : (s === 1 ? 0 : 180)
    return (
      <g key={key}>
        <circle cx={cx - s * 2} cy={cy} r={25} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.5} strokeOpacity={0.75} />
        {/* Grid-aligned leads */}
        <line x1={cx - s * CIRCUIT_CELL_W} y1={cy} x2={gateX} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx} y1={cy - 13} x2={cx} y2={cy - CIRCUIT_CELL_H} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx} y1={cy + 13} x2={cx} y2={cy + CIRCUIT_CELL_H} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        {/* Insulated gate bar */}
        <line x1={gateX} y1={cy - 15} x2={gateX} y2={cy + 15} stroke={STROKE_MAIN} strokeWidth={2.2} strokeLinecap="round" />
        {/* 3 segmented enhancement channel bars */}
        <line x1={chanX} y1={cy - 16} x2={chanX} y2={cy - 8} stroke={STROKE_MAIN} strokeWidth={2.5} strokeLinecap="round" />
        <line x1={chanX} y1={cy - 4} x2={chanX} y2={cy + 4} stroke={STROKE_MAIN} strokeWidth={2.5} strokeLinecap="round" />
        <line x1={chanX} y1={cy + 8} x2={chanX} y2={cy + 16} stroke={STROKE_MAIN} strokeWidth={2.5} strokeLinecap="round" />
        {/* Drain / Source / Bulk ties */}
        <line x1={chanX} y1={cy - 13} x2={cx} y2={cy - 13} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={chanX} y1={cy + 13} x2={cx} y2={cy + 13} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={chanX} y1={cy} x2={cx} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.6} />
        <line x1={cx} y1={cy} x2={cx} y2={cy + 13} stroke={STROKE_MAIN} strokeWidth={1.6} />
        {/* Bulk arrow */}
        <g transform={`translate(${arrowTipX}, ${cy}) rotate(${arrowDir})`}>
          <polygon points="0,0 -6.5,-3.2 -6.5,3.2" fill={STROKE_MAIN} />
        </g>
        {labelText && (
          <text
            x={cx + s * 30}
            y={cy + 4}
            textAnchor={s === 1 ? 'start' : 'end'}
            fontSize="13"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── 3-Terminal Active: NJFET / PJFET ──
  if (el.kind === 'njfet' || el.kind === 'pjfet') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const chanX = cx - s * 8
    const isN = el.kind === 'njfet'
    const arrowTipX = isN ? chanX : chanX - s * 11
    const arrowDir = isN ? (s === 1 ? 0 : 180) : (s === 1 ? 180 : 0)
    return (
      <g key={key}>
        <circle cx={cx - s * 1} cy={cy} r={24} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={1.5} strokeOpacity={0.75} />
        <line x1={cx - s * CIRCUIT_CELL_W} y1={cy} x2={chanX} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx} y1={cy - 13} x2={cx} y2={cy - CIRCUIT_CELL_H} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx} y1={cy + 13} x2={cx} y2={cy + CIRCUIT_CELL_H} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        {/* Continuous channel bar */}
        <line x1={chanX} y1={cy - 17} x2={chanX} y2={cy + 17} stroke={STROKE_MAIN} strokeWidth={2.8} strokeLinecap="round" />
        <line x1={chanX} y1={cy - 13} x2={cx} y2={cy - 13} stroke={STROKE_MAIN} strokeWidth={1.8} />
        <line x1={chanX} y1={cy + 13} x2={cx} y2={cy + 13} stroke={STROKE_MAIN} strokeWidth={1.8} />
        {/* Gate arrow */}
        <g transform={`translate(${arrowTipX}, ${cy}) rotate(${arrowDir})`}>
          <polygon points="0,0 -7,-3.5 -7,3.5" fill={STROKE_MAIN} />
        </g>
        {labelText && (
          <text
            x={cx + s * 30}
            y={cy + 4}
            textAnchor={s === 1 ? 'start' : 'end'}
            fontSize="13"
            fontWeight="600"
            fill={STROKE_MAIN}
          >
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Op-Amp ──
  if (el.kind === 'opamp') {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const baseX = cx - s * 42
    const tipX = cx + s * 44
    const halfH = 54
    const inOff = CIRCUIT_CELL_H * 0.5 // ±40 aligns cleanly to [x-s, y±0.5]
    return (
      <g key={key}>
        {/* Input / Output grid-aligned stubs */}
        <line x1={cx - s * CIRCUIT_CELL_W} y1={cy - inOff} x2={baseX} y2={cy - inOff} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx - s * CIRCUIT_CELL_W} y1={cy + inOff} x2={baseX} y2={cy + inOff} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={tipX} y1={cy} x2={cx + s * CIRCUIT_CELL_W} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        {/* Triangle body */}
        <polygon
          points={`${baseX},${cy - halfH} ${baseX},${cy + halfH} ${tipX},${cy}`}
          fill={FILL_BG}
          stroke={STROKE_MAIN}
          strokeWidth={2.1}
          strokeLinejoin="round"
        />
        <text x={baseX + s * 14} y={cy - inOff + 5} textAnchor="middle" fontSize="15" fontWeight="700" fill={STROKE_MAIN}>
          {el.inverted ? '+' : '−'}
        </text>
        <text x={baseX + s * 14} y={cy + inOff + 5} textAnchor="middle" fontSize="15" fontWeight="700" fill={STROKE_MAIN}>
          {el.inverted ? '−' : '+'}
        </text>
        {labelText && (
          <text x={cx} y={cy - halfH - 8} textAnchor="middle" fontSize="12.5" fontWeight="600" fill={STROKE_MAIN}>
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Transformer ──
  if (el.kind === 'transformer') {
    const cx = p1.x
    const cy = p1.y
    const r = 8
    const pinY = CIRCUIT_CELL_H * 0.5 // ±40
    const leftD =
      `M ${cx - CIRCUIT_CELL_W} ${cy - pinY} L ${cx - 12} ${cy - pinY} L ${cx - 12} ${cy - r * 4} ` +
      Array.from({ length: 4 }, (_, i) => `A ${r} ${r} 0 0 1 ${cx - 12} ${cy - r * 4 + (i + 1) * r * 2}`).join(' ') +
      ` L ${cx - 12} ${cy + pinY} L ${cx - CIRCUIT_CELL_W} ${cy + pinY}`
    const rightD =
      `M ${cx + CIRCUIT_CELL_W} ${cy - pinY} L ${cx + 12} ${cy - pinY} L ${cx + 12} ${cy - r * 4} ` +
      Array.from({ length: 4 }, (_, i) => `A ${r} ${r} 0 0 0 ${cx + 12} ${cy - r * 4 + (i + 1) * r * 2}`).join(' ') +
      ` L ${cx + 12} ${cy + pinY} L ${cx + CIRCUIT_CELL_W} ${cy + pinY}`
    return (
      <g key={key}>
        <path d={leftD} fill="none" stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
        <path d={rightD} fill="none" stroke={STROKE_MAIN} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
        <line x1={cx - 2.5} y1={cy - 34} x2={cx - 2.5} y2={cy + 34} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        <line x1={cx + 2.5} y1={cy - 34} x2={cx + 2.5} y2={cy + 34} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        {/* Dot convention */}
        <circle cx={cx - 20} cy={cy - 26} r={2.6} fill={STROKE_MAIN} />
        <circle cx={cx + 20} cy={cy - 26} r={2.6} fill={STROKE_MAIN} />
        {labelText && (
          <text x={cx} y={cy - 44} textAnchor="middle" fontSize="12.5" fontWeight="600" fill={STROKE_MAIN}>
            {renderCircuitLabel(labelText)}
          </text>
        )}
      </g>
    )
  }

  // ── Digital Logic Gates ──
  if (el.kind.startsWith('gate_')) {
    const cx = p1.x
    const cy = p1.y
    const s = el.flip ? -1 : 1
    const inOff = CIRCUIT_CELL_H * 0.5
    const isNot = el.kind === 'gate_not'
    const hasBubble = el.kind === 'gate_not' || el.kind === 'gate_nand' || el.kind === 'gate_nor'
    const isOrStyle = el.kind === 'gate_or' || el.kind === 'gate_nor' || el.kind === 'gate_xor'
    const outX = hasBubble ? cx + s * 36 : cx + s * 28

    return (
      <g key={key}>
        {/* Orthogonal stepped leads to exact grid pins */}
        {isNot ? (
          <line x1={cx - s * CIRCUIT_CELL_W} y1={cy} x2={cx - s * 22} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />
        ) : (
          <>
            <path
              d={`M ${cx - s * CIRCUIT_CELL_W} ${cy - inOff} L ${cx - s * 46} ${cy - inOff} L ${cx - s * 46} ${cy - 13} L ${cx - s * (isOrStyle ? 22 : 28)} ${cy - 13}`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={`M ${cx - s * CIRCUIT_CELL_W} ${cy + inOff} L ${cx - s * 46} ${cy + inOff} L ${cx - s * 46} ${cy + 13} L ${cx - s * (isOrStyle ? 22 : 28)} ${cy + 13}`}
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        <line x1={outX} y1={cy} x2={cx + s * CIRCUIT_CELL_W} y2={cy} stroke={STROKE_MAIN} strokeWidth={1.8} strokeLinecap="round" />

        {/* Gate body (flipped cleanly around center) */}
        <g transform={`translate(${cx}, ${cy}) scale(${s}, 1)`}>
          {isNot && (
            <polygon points="-22,-22 -22,22 24,0" fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={2} strokeLinejoin="round" />
          )}
          {(el.kind === 'gate_and' || el.kind === 'gate_nand') && (
            <path
              d="M -28 -25 L 0 -25 A 25 25 0 0 1 0 25 L -28 25 Z"
              fill={FILL_BG}
              stroke={STROKE_MAIN}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
          {isOrStyle && (
            <path
              d="M -29 -25 Q -16 0 -29 25 L -6 25 Q 16 24 27 0 Q 16 -24 -6 -25 Z"
              fill={FILL_BG}
              stroke={STROKE_MAIN}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
          {el.kind === 'gate_xor' && (
            <path
              d="M -36 -25 Q -23 0 -36 25"
              fill="none"
              stroke={STROKE_MAIN}
              strokeWidth={2}
              strokeLinecap="round"
            />
          )}
          {hasBubble && (
            <circle cx={isNot ? 29.5 : 30.5} cy={0} r={5} fill={FILL_BG} stroke={STROKE_MAIN} strokeWidth={2} />
          )}
        </g>

        {labelText && (
          <text x={cx} y={cy - 34} textAnchor="middle" fontSize="12" fontWeight="600" fill={STROKE_MAIN}>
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
  const isPoint = kind === 'ground' || kind === 'vcc' || kind === 'vee' || kind === 'node' || kind === 'terminal' || kind === 'label'

  const toPx = (pt: [number, number]) => ({ x: pt[0], y: pt[1] })
  let viewBox = '-52 -32 104 64'
  let elem: CircuitElementInput = { kind, from: [-42, 0], to: [42, 0] }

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
    viewBox = '-36 -42 72 56'
    elem = { kind, from: [0, 8], label: '+V' }
  } else if (kind === 'vee') {
    viewBox = '-36 -14 72 58'
    elem = { kind, from: [0, -6], label: '−V' }
  } else if (kind === 'ground') {
    viewBox = '-28 -8 56 46'
    elem = { kind, from: [0, -2] }
  } else if (kind === 'box') {
    viewBox = '-46 -26 92 52'
    elem = { kind, from: [-38, -20], to: [38, 20], label: '模块' }
  } else if (isPoint) {
    viewBox = '-36 -28 72 56'
    elem = { kind, from: [0, 0], label: kind === 'label' ? 'u_o' : undefined }
  } else if (kind === 'vsource' || kind === 'isource' || kind === 'vcvs' || kind === 'vccs' || kind === 'ccvs' || kind === 'cccs') {
    viewBox = '-48 -32 96 64'
    elem = { kind, from: [-42, 0], to: [42, 0] }
  } else if (kind === 'meter') {
    viewBox = '-48 -30 96 60'
    elem = { kind, from: [-42, 0], to: [42, 0], label: 'V' }
  } else if (kind === 'led') {
    viewBox = '-48 -36 96 60'
    elem = { kind, from: [-42, 0], to: [42, 0] }
  } else if (kind === 'arrow') {
    viewBox = '-48 -24 96 48'
    elem = { kind, from: [-36, 0], to: [36, 0] }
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
