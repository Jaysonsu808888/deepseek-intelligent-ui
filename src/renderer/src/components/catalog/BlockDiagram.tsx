import dagre from '@dagrejs/dagre'
import React, { useMemo } from 'react'
import type { BlockNodeKind } from '@shared/ui-engine/symbolCatalog'
import { estimateTextWidth, wrapLabel } from './Flowchart'
import { renderCircuitLabel } from './symbols/circuitSymbols'

export interface BlockNodeInput {
  id: string
  label: string
  sublabel?: string
  type?: Exclude<BlockNodeKind, 'group'>
  signs?: string
}

export interface BlockEdgeInput {
  from: string
  to: string
  label?: string
  feedback?: boolean
  dashed?: boolean
}

export interface BlockGroupInput {
  id?: string
  label: string
  nodes: string[]
}

export interface BlockLayoutNode {
  id: string
  label: string
  sublabel?: string
  lines: string[]
  type: Exclude<BlockNodeKind, 'group'>
  signs?: string
  cx: number
  cy: number
  width: number
  height: number
}

export interface BlockLayoutEdge {
  from: string
  to: string
  label?: string
  feedback?: boolean
  dashed?: boolean
  points: Array<{ x: number; y: number }>
  labelX?: number
  labelY?: number
  labelWidth?: number
  labelHeight?: number
}

export interface BlockLayoutGroup {
  label: string
  x: number
  y: number
  width: number
  height: number
}

export interface BlockDiagramLayoutResult {
  nodes: BlockLayoutNode[]
  edges: BlockLayoutEdge[]
  groups: BlockLayoutGroup[]
  viewBoxWidth: number
  viewBoxHeight: number
}

function getNodeBoxSize(node: BlockNodeInput): { width: number; height: number; lines: string[] } {
  const type = node.type ?? 'block'
  if (type === 'sum') {
    return { width: 52, height: 52, lines: [node.label || 'Σ'] }
  }
  if (type === 'branch') {
    return { width: 20, height: 20, lines: node.label ? [node.label] : [] }
  }
  if (type === 'gain') {
    const lines = wrapLabel(node.label, 86, 12.5).slice(0, 2)
    const maxW = Math.max(...lines.map((l) => estimateTextWidth(l, 12.5)), 40)
    return { width: Math.max(92, Math.ceil(maxW + 52)), height: 68, lines }
  }
  if (type === 'database') {
    const lines = wrapLabel(node.label, 140, 12.5).slice(0, 2)
    const maxW = Math.max(...lines.map((l) => estimateTextWidth(l, 12.5)), 64)
    return { width: Math.max(122, Math.ceil(maxW + 34)), height: 68, lines }
  }
  if (type === 'cloud') {
    const lines = wrapLabel(node.label, 130, 12.5).slice(0, 2)
    const maxW = Math.max(...lines.map((l) => estimateTextWidth(l, 12.5)), 64)
    return { width: Math.max(134, Math.ceil(maxW + 44)), height: 64, lines }
  }
  if (type === 'mux') {
    const lines = wrapLabel(node.label, 88, 12).slice(0, 2)
    return { width: 88, height: Math.max(70, lines.length * 18 + 30), lines }
  }

  const lines = wrapLabel(node.label, 165, 13).slice(0, 3)
  const subW = node.sublabel ? estimateTextWidth(node.sublabel, 11) : 0
  const maxW = Math.max(...lines.map((l) => estimateTextWidth(l, 13)), subW, 64)
  const baseH = lines.length * 18 + (node.sublabel ? 18 : 0) + 22
  const extraPad = type === 'mcu' || type === 'actuator' ? 14 : 0
  return {
    width: Math.max(118, Math.ceil(maxW + 36 + extraPad)),
    height: Math.max(50, Math.ceil(baseH + (type === 'mcu' ? 8 : 0))),
    lines
  }
}

/**
 * Pure Dagre layout engine for `<BlockDiagram>`, exported for geometric unit tests.
 */
export function computeBlockDiagramLayout(
  nodes: BlockNodeInput[],
  edges: BlockEdgeInput[],
  direction: 'LR' | 'TB' = 'LR',
  groups: BlockGroupInput[] = []
): BlockDiagramLayoutResult {
  const g = new dagre.graphlib.Graph({ multigraph: false })
  g.setGraph({
    rankdir: direction,
    nodesep: direction === 'LR' ? 42 : 46,
    ranksep: direction === 'LR' ? 62 : 52,
    edgesep: 24,
    marginx: 34,
    marginy: 34
  })
  g.setDefaultEdgeLabel(() => ({}))

  const validIds = new Set(nodes.map((n) => n.id))
  const sizeMap = new Map<string, { width: number; height: number; lines: string[] }>()
  for (const n of nodes) {
    const size = getNodeBoxSize(n)
    sizeMap.set(n.id, size)
    g.setNode(n.id, { width: size.width, height: size.height })
  }

  const validEdges = edges.filter((e) => validIds.has(e.from) && validIds.has(e.to))
  const forwardEdges = validEdges.filter((e) => !e.feedback)
  const feedbackEdges = validEdges.filter((e) => e.feedback)

  for (const e of forwardEdges) {
    const lw = e.label ? Math.max(30, estimateTextWidth(e.label.trim(), 11.5) + 14) : 0
    g.setEdge(e.from, e.to, { label: e.label?.trim() || '', width: lw, height: e.label ? 20 : 0 })
  }

  dagre.layout(g)

  const rawNodes: BlockLayoutNode[] = nodes.map((n) => {
    const pos = g.node(n.id)
    const size = sizeMap.get(n.id)!
    return {
      id: n.id,
      label: n.label,
      sublabel: n.sublabel,
      lines: size.lines,
      type: n.type ?? 'block',
      signs: n.signs,
      cx: pos.x,
      cy: pos.y,
      width: size.width,
      height: size.height
    }
  })
  const nodeMap = new Map(rawNodes.map((n) => [n.id, n]))

  const rawEdges: BlockLayoutEdge[] = forwardEdges.map((e) => {
    const ed = g.edge(e.from, e.to) as { points?: Array<{ x: number; y: number }>; x?: number; y?: number }
    const pts = ed?.points || []
    const labelText = e.label?.trim()
    let labelX: number | undefined
    let labelY: number | undefined
    let labelWidth: number | undefined
    let labelHeight: number | undefined
    if (labelText && pts.length >= 2) {
      labelWidth = Math.max(30, Math.ceil(estimateTextWidth(labelText, 11.5) + 14))
      labelHeight = 20
      if (typeof ed.x === 'number' && typeof ed.y === 'number') {
        labelX = ed.x
        labelY = ed.y
      } else {
        const mid = pts[Math.floor(pts.length / 2)]
        labelX = mid.x
        labelY = mid.y
      }
    }
    return {
      from: e.from,
      to: e.to,
      label: labelText,
      feedback: false,
      dashed: e.dashed,
      points: pts,
      labelX,
      labelY,
      labelWidth,
      labelHeight
    }
  })

  // Route feedback edges neatly around bottom (LR) or right (TB) outside main nodes
  const maxBottomY = Math.max(...rawNodes.map((n) => n.cy + n.height / 2), 0)
  const maxRightX = Math.max(...rawNodes.map((n) => n.cx + n.width / 2), 0)

  feedbackEdges.forEach((e, idx) => {
    const src = nodeMap.get(e.from)
    const dst = nodeMap.get(e.to)
    if (!src || !dst) return
    const offset = 42 + idx * 34
    const pts =
      direction === 'LR'
        ? [
            { x: src.cx, y: src.cy + src.height / 2 },
            { x: src.cx, y: maxBottomY + offset },
            { x: dst.cx, y: maxBottomY + offset },
            { x: dst.cx, y: dst.cy + dst.height / 2 }
          ]
        : [
            { x: src.cx + src.width / 2, y: src.cy },
            { x: maxRightX + offset, y: src.cy },
            { x: maxRightX + offset, y: dst.cy },
            { x: dst.cx + dst.width / 2, y: dst.cy }
          ]
    const labelText = e.label?.trim()
    rawEdges.push({
      from: e.from,
      to: e.to,
      label: labelText,
      feedback: true,
      dashed: e.dashed,
      points: pts,
      labelX: direction === 'LR' ? (src.cx + dst.cx) / 2 : maxRightX + offset,
      labelY: direction === 'LR' ? maxBottomY + offset : (src.cy + dst.cy) / 2,
      labelWidth: labelText ? Math.max(30, Math.ceil(estimateTextWidth(labelText, 11.5) + 14)) : undefined,
      labelHeight: labelText ? 20 : undefined
    })
  })

  // Compute dashed group enclosures
  const rawGroups: BlockLayoutGroup[] = []
  for (const grp of groups) {
    const members = grp.nodes.map((id) => nodeMap.get(id)).filter(Boolean) as BlockLayoutNode[]
    if (members.length === 0) continue
    const gx1 = Math.min(...members.map((m) => m.cx - m.width / 2)) - 18
    const gx2 = Math.max(...members.map((m) => m.cx + m.width / 2)) + 18
    const gy1 = Math.min(...members.map((m) => m.cy - m.height / 2)) - 30
    const gy2 = Math.max(...members.map((m) => m.cy + m.height / 2)) + 18
    rawGroups.push({ label: grp.label, x: gx1, y: gy1, width: gx2 - gx1, height: gy2 - gy1 })
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const n of rawNodes) {
    minX = Math.min(minX, n.cx - n.width / 2)
    maxX = Math.max(maxX, n.cx + n.width / 2)
    minY = Math.min(minY, n.cy - n.height / 2)
    maxY = Math.max(maxY, n.cy + n.height / 2)
  }
  for (const e of rawEdges) {
    for (const p of e.points) {
      minX = Math.min(minX, p.x)
      maxX = Math.max(maxX, p.x)
      minY = Math.min(minY, p.y)
      maxY = Math.max(maxY, p.y)
    }
    if (e.labelX !== undefined && e.labelY !== undefined && e.labelWidth && e.labelHeight) {
      minX = Math.min(minX, e.labelX - e.labelWidth / 2)
      maxX = Math.max(maxX, e.labelX + e.labelWidth / 2)
      minY = Math.min(minY, e.labelY - e.labelHeight / 2)
      maxY = Math.max(maxY, e.labelY + e.labelHeight / 2)
    }
  }
  for (const grp of rawGroups) {
    minX = Math.min(minX, grp.x)
    maxX = Math.max(maxX, grp.x + grp.width)
    minY = Math.min(minY, grp.y)
    maxY = Math.max(maxY, grp.y + grp.height)
  }

  const PAD = 32
  const shiftX = PAD - (Number.isFinite(minX) ? minX : 0)
  const shiftY = PAD - (Number.isFinite(minY) ? minY : 0)

  return {
    nodes: rawNodes.map((n) => ({ ...n, cx: n.cx + shiftX, cy: n.cy + shiftY })),
    edges: rawEdges.map((e) => ({
      ...e,
      points: e.points.map((p) => ({ x: p.x + shiftX, y: p.y + shiftY })),
      labelX: e.labelX !== undefined ? e.labelX + shiftX : undefined,
      labelY: e.labelY !== undefined ? e.labelY + shiftY : undefined
    })),
    groups: rawGroups.map((grp) => ({ ...grp, x: grp.x + shiftX, y: grp.y + shiftY })),
    viewBoxWidth: Math.max(360, Math.ceil((maxX - minX) + PAD * 2)),
    viewBoxHeight: Math.max(180, Math.ceil((maxY - minY) + PAD * 2))
  }
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]
    const curr = points[i]
    const next = points[i + 1]
    const dx1 = curr.x - prev.x
    const dy1 = curr.y - prev.y
    const dx2 = next.x - curr.x
    const dy2 = next.y - curr.y
    const l1 = Math.hypot(dx1, dy1) || 1
    const l2 = Math.hypot(dx2, dy2) || 1
    const rad = Math.min(10, l1 / 2.2, l2 / 2.2)
    d += ` L ${(curr.x - (dx1 / l1) * rad).toFixed(1)} ${(curr.y - (dy1 / l1) * rad).toFixed(1)}`
    d += ` Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${(curr.x + (dx2 / l2) * rad).toFixed(1)} ${(curr.y + (dy2 / l2) * rad).toFixed(1)}`
  }
  const last = points[points.length - 1]
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`
  return d
}

function renderBlockNodeShape(n: BlockLayoutNode, direction: 'LR' | 'TB'): React.ReactNode {
  const left = n.cx - n.width / 2
  const top = n.cy - n.height / 2
  const lineH = 18
  const hasSub = Boolean(n.sublabel)
  const textStartY = n.cy - (((n.lines.length - 1) * lineH) + (hasSub ? 14 : 0)) / 2

  const renderLines = (yOffset = 0, fontSize = 12.5, fontWeight = '600') => (
    <>
      {n.lines.length > 0 && (
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize}
          fontWeight={fontWeight}
          fill="var(--ink-primary)"
        >
          {n.lines.map((line, i) => (
            <tspan key={i} x={n.cx} y={textStartY + yOffset + i * lineH}>
              {renderCircuitLabel(line)}
            </tspan>
          ))}
        </text>
      )}
      {n.sublabel && (
        <text
          x={n.cx}
          y={textStartY + yOffset + n.lines.length * lineH + 1}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="10.8"
          fill="var(--ink-secondary)"
        >
          {renderCircuitLabel(n.sublabel)}
        </text>
      )}
    </>
  )

  if (n.type === 'branch') {
    return (
      <g>
        <circle cx={n.cx} cy={n.cy} r={5} fill="var(--ink-primary)" />
        {n.label && (
          <text x={n.cx} y={n.cy - 12} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--ink-primary)">
            {renderCircuitLabel(n.label)}
          </text>
        )}
      </g>
    )
  }

  if (n.type === 'sum') {
    const r = 22
    const signStr = n.signs || '+−'
    const topSign = signStr[0] || '+'
    const botSign = signStr[1] || '−'
    return (
      <g>
        <circle cx={n.cx} cy={n.cy} r={r} fill="var(--bg-main)" stroke="var(--ink-primary)" strokeWidth={1.8} />
        <line x1={n.cx - r * 0.707} y1={n.cy - r * 0.707} x2={n.cx + r * 0.707} y2={n.cy + r * 0.707} stroke="var(--ink-secondary)" strokeWidth={1.2} />
        <line x1={n.cx - r * 0.707} y1={n.cy + r * 0.707} x2={n.cx + r * 0.707} y2={n.cy - r * 0.707} stroke="var(--ink-secondary)" strokeWidth={1.2} />
        <text x={n.cx - 11} y={n.cy + 4} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink-primary)">
          {topSign}
        </text>
        <text x={n.cx} y={n.cy + 14} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink-primary)">
          {botSign}
        </text>
      </g>
    )
  }

  if (n.type === 'gain') {
    const pts =
      direction === 'TB'
        ? `${left},${top} ${left + n.width},${top} ${n.cx},${top + n.height}`
        : `${left},${top} ${left},${top + n.height} ${left + n.width},${n.cy}`
    return (
      <g>
        <polygon points={pts} fill="var(--bg-subtle)" stroke="var(--ink-primary)" strokeWidth={1.8} strokeLinejoin="round" />
        <text
          x={direction === 'TB' ? n.cx : n.cx - 12}
          y={direction === 'TB' ? n.cy - 8 : n.cy + 1}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="12.5"
          fontWeight="600"
          fill="var(--ink-primary)"
        >
          {renderCircuitLabel(n.label)}
        </text>
      </g>
    )
  }

  if (n.type === 'database') {
    const ry = 10
    return (
      <g>
        <path
          d={`M ${left} ${top + ry} L ${left} ${top + n.height - ry} A ${n.width / 2} ${ry} 0 0 0 ${left + n.width} ${top + n.height - ry} L ${left + n.width} ${top + ry} Z`}
          fill="var(--bg-main)"
          stroke="var(--ink-primary)"
          strokeWidth={1.6}
        />
        <ellipse cx={n.cx} cy={top + ry} rx={n.width / 2} ry={ry} fill="var(--bg-subtle)" stroke="var(--ink-primary)" strokeWidth={1.6} />
        {renderLines(6)}
      </g>
    )
  }

  if (n.type === 'cloud') {
    const w = n.width
    const h = n.height
    const d = `M ${left + w * 0.22} ${top + h * 0.78} C ${left - 4} ${top + h * 0.78}, ${left - 2} ${top + h * 0.32}, ${left + w * 0.24} ${top + h * 0.32} C ${left + w * 0.3} ${top + 2}, ${left + w * 0.72} ${top + 2}, ${left + w * 0.76} ${top + h * 0.32} C ${left + w + 2} ${top + h * 0.32}, ${left + w + 4} ${top + h * 0.78}, ${left + w * 0.78} ${top + h * 0.78} Z`
    return (
      <g>
        <path d={d} fill="var(--bg-subtle)" stroke="var(--ink-primary)" strokeWidth={1.6} strokeLinejoin="round" />
        {renderLines(4)}
      </g>
    )
  }

  if (n.type === 'mcu') {
    const pinYs = [top + 14, n.cy, top + n.height - 14]
    const pinXs = [left + n.width * 0.3, n.cx, left + n.width * 0.7]
    return (
      <g>
        {pinYs.map((py, i) => (
          <React.Fragment key={`py-${i}`}>
            <line x1={left - 6} y1={py} x2={left} y2={py} stroke="var(--ink-primary)" strokeWidth={1.8} strokeLinecap="round" />
            <line x1={left + n.width} y1={py} x2={left + n.width + 6} y2={py} stroke="var(--ink-primary)" strokeWidth={1.8} strokeLinecap="round" />
          </React.Fragment>
        ))}
        {pinXs.map((px, i) => (
          <React.Fragment key={`px-${i}`}>
            <line x1={px} y1={top - 6} x2={px} y2={top} stroke="var(--ink-primary)" strokeWidth={1.8} strokeLinecap="round" />
            <line x1={px} y1={top + n.height} x2={px} y2={top + n.height + 6} stroke="var(--ink-primary)" strokeWidth={1.8} strokeLinecap="round" />
          </React.Fragment>
        ))}
        <rect x={left} y={top} width={n.width} height={n.height} rx={6} fill="var(--bg-subtle)" stroke="var(--ink-primary)" strokeWidth={2} />
        <rect x={left + 4} y={top + 4} width={n.width - 8} height={n.height - 8} rx={3} fill="none" stroke="var(--border-strong)" strokeWidth={1} />
        {renderLines()}
      </g>
    )
  }

  if (n.type === 'io') {
    return (
      <g>
        <polygon
          points={`${left + 12},${top} ${left + n.width},${top} ${left + n.width - 12},${top + n.height} ${left},${top + n.height}`}
          fill="var(--bg-main)"
          stroke="var(--ink-primary)"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        {renderLines()}
      </g>
    )
  }

  if (n.type === 'mux') {
    return (
      <g>
        <polygon
          points={`${left},${top} ${left + n.width},${top + 12} ${left + n.width},${top + n.height - 12} ${left},${top + n.height}`}
          fill="var(--bg-subtle)"
          stroke="var(--ink-primary)"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        {renderLines()}
      </g>
    )
  }

  if (n.type === 'sensor') {
    return (
      <g>
        <rect x={left} y={top} width={n.width} height={n.height} rx={10} fill="var(--bg-main)" stroke="var(--ink-primary)" strokeWidth={1.6} />
        <path
          d={`M ${left + 9} ${n.cy - 9} A 10 10 0 0 1 ${left + 9} ${n.cy + 9}`}
          fill="none"
          stroke="var(--ink-secondary)"
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        {renderLines(0, 12.5)}
      </g>
    )
  }

  if (n.type === 'actuator') {
    return (
      <g>
        <rect x={left} y={top} width={n.width} height={n.height} rx={6} fill="var(--bg-main)" stroke="var(--ink-primary)" strokeWidth={1.8} />
        <line x1={left + 9} y1={top} x2={left + 9} y2={top + n.height} stroke="var(--ink-primary)" strokeWidth={1.4} />
        <line x1={left + n.width - 9} y1={top} x2={left + n.width - 9} y2={top + n.height} stroke="var(--ink-primary)" strokeWidth={1.4} />
        {renderLines()}
      </g>
    )
  }

  return (
    <g>
      <rect x={left} y={top} width={n.width} height={n.height} rx={10} fill="var(--bg-main)" stroke="var(--ink-primary)" strokeWidth={1.6} />
      {renderLines()}
    </g>
  )
}

/**
 * Miniature block diagram primitive glyph for the in-app Symbol Library modal.
 */
export const BlockNodeGlyph: React.FC<{
  kind: BlockNodeKind
  width?: number
  height?: number
}> = ({ kind, width = 92, height = 52 }) => {
  if (kind === 'group') {
    return (
      <svg width={width} height={height} viewBox="0 0 92 52" aria-hidden="true">
        <rect x="6" y="6" width="80" height="40" rx="8" fill="var(--bg-subtle)" fillOpacity="0.4" stroke="var(--border-strong)" strokeWidth="1.4" strokeDasharray="5 3" />
        <text x="14" y="18" fontSize="9.5" fontWeight="600" fill="var(--ink-secondary)">子系统分组</text>
      </svg>
    )
  }
  const fakeNode: BlockLayoutNode = {
    id: kind,
    label: kind === 'sum' ? 'Σ' : kind === 'gain' ? 'A' : kind === 'branch' ? '' : kind === 'mux' ? 'MUX' : '模块',
    lines: kind === 'branch' ? [] : [kind === 'gain' ? 'A' : kind === 'mux' ? 'MUX' : kind === 'sum' ? 'Σ' : '模块'],
    type: kind,
    cx: 46,
    cy: 26,
    width: kind === 'sum' ? 38 : kind === 'branch' ? 12 : kind === 'mux' ? 54 : 66,
    height: kind === 'sum' ? 38 : kind === 'branch' ? 12 : kind === 'database' ? 38 : 34
  }
  return (
    <svg width={width} height={height} viewBox="0 0 92 52" aria-hidden="true">
      {renderBlockNodeShape(fakeNode, 'LR')}
    </svg>
  )
}

export interface BlockDiagramProps {
  title?: string
  subtitle?: string
  direction?: 'LR' | 'TB'
  nodes: BlockNodeInput[]
  edges?: BlockEdgeInput[]
  groups?: BlockGroupInput[]
}

export const BlockDiagram: React.FC<BlockDiagramProps> = ({
  title,
  subtitle,
  direction = 'LR',
  nodes,
  edges = [],
  groups = []
}) => {
  const layout = useMemo(
    () => computeBlockDiagramLayout(nodes, edges, direction, groups),
    [nodes, edges, direction, groups]
  )
  const markerId = useMemo(() => `bd-arrow-${Math.random().toString(36).slice(2, 8)}`, [])

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      {(title || subtitle) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
          <div>
            {title && <div className="text-[13px] font-semibold text-[var(--ink-primary)]">{title}</div>}
            {subtitle && <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">{subtitle}</div>}
          </div>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            标准系统框图
          </span>
        </div>
      )}
      <div className="overflow-x-auto px-3 py-3">
        <svg
          viewBox={`0 0 ${layout.viewBoxWidth} ${layout.viewBoxHeight}`}
          className="mx-auto block h-auto w-full"
          style={{ maxWidth: `${Math.max(layout.viewBoxWidth, 680)}px`, minWidth: '300px' }}
          role="img"
          aria-label={title || '系统框图'}
        >
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--ink-primary)" />
            </marker>
          </defs>

          {/* Groups layer */}
          {layout.groups.map((grp, idx) => (
            <g key={`grp-${idx}`}>
              <rect
                x={grp.x}
                y={grp.y}
                width={grp.width}
                height={grp.height}
                rx={12}
                fill="var(--bg-subtle)"
                fillOpacity={0.35}
                stroke="var(--border-strong)"
                strokeWidth={1.3}
                strokeDasharray="6 4"
              />
              <text x={grp.x + 12} y={grp.y + 17} fontSize="11.5" fontWeight="600" fill="var(--ink-secondary)">
                {renderCircuitLabel(grp.label)}
              </text>
            </g>
          ))}

          {/* Edges layer */}
          {layout.edges.map((e, idx) => (
            <path
              key={`edge-${e.from}-${e.to}-${idx}`}
              d={buildSmoothPath(e.points)}
              fill="none"
              stroke="var(--ink-primary)"
              strokeWidth={1.6}
              strokeOpacity={e.feedback ? 0.9 : 0.85}
              strokeDasharray={e.dashed ? '5 4' : undefined}
              markerEnd={`url(#${markerId})`}
            />
          ))}

          {/* Nodes layer */}
          {layout.nodes.map((n) => (
            <g key={n.id}>{renderBlockNodeShape(n, direction)}</g>
          ))}

          {/* Edge labels on top */}
          {layout.edges.map((e, idx) =>
            e.label && e.labelX !== undefined && e.labelY !== undefined && e.labelWidth && e.labelHeight ? (
              <g key={`elabel-${idx}`}>
                <rect
                  x={e.labelX - e.labelWidth / 2}
                  y={e.labelY - e.labelHeight / 2}
                  width={e.labelWidth}
                  height={e.labelHeight}
                  rx={10}
                  fill="var(--bg-main)"
                  stroke="var(--border-strong)"
                  strokeWidth={1}
                />
                <text
                  x={e.labelX}
                  y={e.labelY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="11.5"
                  fontWeight="600"
                  fill="var(--ink-primary)"
                >
                  {renderCircuitLabel(e.label)}
                </text>
              </g>
            ) : null
          )}
        </svg>
      </div>
    </div>
  )
}
