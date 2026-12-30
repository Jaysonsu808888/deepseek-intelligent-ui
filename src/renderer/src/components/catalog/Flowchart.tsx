import dagre from '@dagrejs/dagre'
import React, { useMemo } from 'react'

export interface FlowchartNodeInput {
  id: string
  label: string
  type?: 'start' | 'process' | 'decision' | 'io' | 'end'
  sublabel?: string
}

export interface FlowchartEdgeInput {
  from: string
  to: string
  label?: string
}

export interface LayoutNode {
  id: string
  label: string
  lines: string[]
  type: 'start' | 'process' | 'decision' | 'io' | 'end'
  cx: number
  cy: number
  width: number
  height: number
}

export interface LayoutEdge {
  from: string
  to: string
  label?: string
  points: Array<{ x: number; y: number }>
  labelX?: number
  labelY?: number
  labelWidth?: number
  labelHeight?: number
}

export interface FlowchartLayoutResult {
  nodes: LayoutNode[]
  edges: LayoutEdge[]
  viewBoxWidth: number
  viewBoxHeight: number
}

/**
 * Estimates display width of a string mixing CJK fullwidth and ASCII characters.
 */
export function estimateTextWidth(text: string, fontSize = 13): number {
  let width = 0
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0
    if (code > 0x7f) {
      width += fontSize * 1.05
    } else if (ch === 'i' || ch === 'l' || ch === '1' || ch === '.' || ch === ' ') {
      width += fontSize * 0.42
    } else if (ch === ch.toUpperCase() && /[A-Z]/.test(ch)) {
      width += fontSize * 0.72
    } else {
      width += fontSize * 0.58
    }
  }
  return width
}

/**
 * Wraps Chinese or English labels cleanly so node boxes stay compact and readable.
 */
export function wrapLabel(label: string, maxCharsWidth = 170, fontSize = 13): string[] {
  const clean = label.replace(/\s+/g, ' ').trim()
  if (!clean) return ['']
  const lines: string[] = []
  let current = ''
  for (const ch of clean) {
    const candidate = current + ch
    if (estimateTextWidth(candidate, fontSize) > maxCharsWidth && current.length >= 4) {
      lines.push(current.trim())
      current = ch === ' ' ? '' : ch
    } else {
      current = candidate
    }
  }
  if (current.trim()) lines.push(current.trim())
  return lines.slice(0, 4)
}

/**
 * Pure Dagre layout helper exported separately for geometric unit tests
 * (verifying zero node overlap and zero clipping inside viewBox).
 */
export function computeFlowchartLayout(
  nodes: FlowchartNodeInput[],
  edges: FlowchartEdgeInput[],
  direction: 'TB' | 'LR' = 'TB'
): FlowchartLayoutResult {
  const g = new dagre.graphlib.Graph({ multigraph: false })
  g.setGraph({
    rankdir: direction,
    nodesep: direction === 'TB' ? 46 : 42,
    ranksep: direction === 'TB' ? 52 : 66,
    edgesep: 24,
    marginx: 32,
    marginy: 28
  })
  g.setDefaultEdgeLabel(() => ({}))

  const metaMap = new Map<string, { lines: string[]; type: LayoutNode['type']; label: string }>()
  const validNodeIds = new Set(nodes.map((n) => n.id))

  for (const node of nodes) {
    const nodeType = node.type ?? 'process'
    const isDecision = nodeType === 'decision'
    const wrapWidth = isDecision ? 175 : 235
    const lines = wrapLabel(node.label, wrapWidth, 13)
    const maxLineW = Math.max(...lines.map((l) => estimateTextWidth(l, 13)), 48)
    const lineHeight = 19

    // Diamonds need substantial extra width/height so text stays safely inside slanted edges
    const width = isDecision
      ? Math.max(176, Math.ceil((maxLineW + 40) * 1.42))
      : Math.max(138, Math.ceil(maxLineW + 38))
    const height = isDecision
      ? Math.max(92, Math.ceil((lines.length * lineHeight + 28) * 1.42))
      : Math.max(44, Math.ceil(lines.length * lineHeight + 22))

    metaMap.set(node.id, { lines, type: nodeType, label: node.label })
    g.setNode(node.id, { width, height })
  }

  const validEdges = edges.filter((e) => validNodeIds.has(e.from) && validNodeIds.has(e.to))
  for (const edge of validEdges) {
    const hasLabel = Boolean(edge.label?.trim())
    const lw = hasLabel ? Math.max(34, estimateTextWidth(edge.label!.trim(), 11.5) + 16) : 0
    g.setEdge(edge.from, edge.to, {
      label: edge.label?.trim() || '',
      width: lw,
      height: hasLabel ? 22 : 0,
      labelpos: 'c'
    })
  }

  dagre.layout(g)

  const layoutNodes: LayoutNode[] = nodes.map((n) => {
    const pos = g.node(n.id)
    const meta = metaMap.get(n.id)!
    return {
      id: n.id,
      label: meta.label,
      lines: meta.lines,
      type: meta.type,
      cx: pos.x,
      cy: pos.y,
      width: pos.width,
      height: pos.height
    }
  })

  const layoutEdges: LayoutEdge[] = validEdges.map((e) => {
    const edgeData = g.edge(e.from, e.to) as {
      points: Array<{ x: number; y: number }>
      x?: number
      y?: number
    }
    const pts = edgeData.points || []
    const labelText = e.label?.trim()
    let labelX: number | undefined
    let labelY: number | undefined
    let labelWidth: number | undefined
    let labelHeight: number | undefined

    if (labelText && pts.length >= 2) {
      labelWidth = Math.max(32, Math.ceil(estimateTextWidth(labelText, 11.5) + 16))
      labelHeight = 22
      if (typeof edgeData.x === 'number' && typeof edgeData.y === 'number') {
        labelX = edgeData.x
        labelY = edgeData.y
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
      points: pts,
      labelX,
      labelY,
      labelWidth,
      labelHeight
    }
  })

  // Compute tight bounding box across nodes, edge points, and edge labels + safe padding
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const n of layoutNodes) {
    minX = Math.min(minX, n.cx - n.width / 2)
    maxX = Math.max(maxX, n.cx + n.width / 2)
    minY = Math.min(minY, n.cy - n.height / 2)
    maxY = Math.max(maxY, n.cy + n.height / 2)
  }
  for (const e of layoutEdges) {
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

  const PAD = 32
  const shiftX = PAD - (Number.isFinite(minX) ? minX : 0)
  const shiftY = PAD - (Number.isFinite(minY) ? minY : 0)

  const shiftedNodes = layoutNodes.map((n) => ({ ...n, cx: n.cx + shiftX, cy: n.cy + shiftY }))
  const shiftedEdges = layoutEdges.map((e) => ({
    ...e,
    points: e.points.map((p) => ({ x: p.x + shiftX, y: p.y + shiftY })),
    labelX: e.labelX !== undefined ? e.labelX + shiftX : undefined,
    labelY: e.labelY !== undefined ? e.labelY + shiftY : undefined
  }))

  const viewBoxWidth = Math.max(320, Math.ceil((maxX - minX) + PAD * 2))
  const viewBoxHeight = Math.max(180, Math.ceil((maxY - minY) + PAD * 2))

  return {
    nodes: shiftedNodes,
    edges: shiftedEdges,
    viewBoxWidth,
    viewBoxHeight
  }
}

function buildPolylinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]
    const curr = points[i]
    const next = points[i + 1]
    const r = 8
    const dx1 = curr.x - prev.x
    const dy1 = curr.y - prev.y
    const len1 = Math.hypot(dx1, dy1) || 1
    const dx2 = next.x - curr.x
    const dy2 = next.y - curr.y
    const len2 = Math.hypot(dx2, dy2) || 1
    const rad = Math.min(r, len1 / 2.2, len2 / 2.2)
    const p1x = curr.x - (dx1 / len1) * rad
    const p1y = curr.y - (dy1 / len1) * rad
    const p2x = curr.x + (dx2 / len2) * rad
    const p2y = curr.y + (dy2 / len2) * rad
    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`
  }
  const last = points[points.length - 1]
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`
  return d
}

export interface FlowchartProps {
  title?: string
  direction?: 'TB' | 'LR'
  nodes: FlowchartNodeInput[]
  edges?: FlowchartEdgeInput[]
}

export const Flowchart: React.FC<FlowchartProps> = ({
  title,
  direction = 'TB',
  nodes,
  edges = []
}) => {
  const layout = useMemo(
    () => computeFlowchartLayout(nodes, edges, direction),
    [nodes, edges, direction]
  )
  const markerId = useMemo(
    () => `fc-arrow-${Math.random().toString(36).slice(2, 8)}`,
    []
  )

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      {/* Dedicated header outside SVG so title NEVER collides with nodes */}
      {title && (
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
          <span className="text-[13px] font-semibold tracking-tight text-[var(--ink-primary)]">{title}</span>
          <span className="text-[11px] text-[var(--ink-secondary)]">自动拓扑布局</span>
        </div>
      )}
      <div className="overflow-x-auto px-3 py-3">
        <svg
          viewBox={`0 0 ${layout.viewBoxWidth} ${layout.viewBoxHeight}`}
          className="mx-auto block h-auto w-full"
          style={{ maxWidth: `${Math.max(layout.viewBoxWidth, 640)}px`, minWidth: '300px' }}
          role="img"
          aria-label={title || '流程图'}
        >
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--ink-primary)" />
            </marker>
          </defs>

          {/* Edges */}
          {layout.edges.map((edge, idx) => (
            <g key={`edge-${edge.from}-${edge.to}-${idx}`}>
              <path
                d={buildPolylinePath(edge.points)}
                fill="none"
                stroke="var(--ink-primary)"
                strokeWidth={1.6}
                strokeOpacity={0.85}
                markerEnd={`url(#${markerId})`}
              />
            </g>
          ))}

          {/* Nodes */}
          {layout.nodes.map((node) => {
            const left = node.cx - node.width / 2
            const top = node.cy - node.height / 2
            const lineHeight = 19
            const startY = node.cy - ((node.lines.length - 1) * lineHeight) / 2

            return (
              <g key={node.id}>
                {node.type === 'decision' ? (
                  <polygon
                    points={`${node.cx},${top} ${left + node.width},${node.cy} ${node.cx},${top + node.height} ${left},${node.cy}`}
                    fill="var(--bg-subtle)"
                    stroke="var(--ink-primary)"
                    strokeWidth={1.8}
                  />
                ) : node.type === 'start' || node.type === 'end' ? (
                  <rect
                    x={left}
                    y={top}
                    width={node.width}
                    height={node.height}
                    rx={node.height / 2}
                    ry={node.height / 2}
                    fill={node.type === 'start' ? 'var(--accent-bg)' : 'var(--bg-main)'}
                    stroke="var(--ink-primary)"
                    strokeWidth={node.type === 'end' ? 2.2 : 1.6}
                  />
                ) : node.type === 'io' ? (
                  <polygon
                    points={`${left + 14},${top} ${left + node.width},${top} ${left + node.width - 14},${top + node.height} ${left},${top + node.height}`}
                    fill="var(--bg-main)"
                    stroke="var(--ink-primary)"
                    strokeWidth={1.5}
                  />
                ) : (
                  <rect
                    x={left}
                    y={top}
                    width={node.width}
                    height={node.height}
                    rx={10}
                    ry={10}
                    fill="var(--bg-main)"
                    stroke="var(--ink-primary)"
                    strokeWidth={1.5}
                  />
                )}

                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={node.type === 'start' ? 'var(--accent-fg)' : 'var(--ink-primary)'}
                  fontSize="13"
                  fontWeight={node.type === 'start' || node.type === 'end' || node.type === 'decision' ? '600' : '500'}
                >
                  {node.lines.map((line, i) => (
                    <tspan key={i} x={node.cx} y={startY + i * lineHeight}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            )
          })}

          {/* Edge Labels drawn last with crisp pill backing */}
          {layout.edges.map((edge, idx) =>
            edge.label &&
            edge.labelX !== undefined &&
            edge.labelY !== undefined &&
            edge.labelWidth &&
            edge.labelHeight ? (
              <g key={`elabel-${edge.from}-${edge.to}-${idx}`}>
                <rect
                  x={edge.labelX - edge.labelWidth / 2}
                  y={edge.labelY - edge.labelHeight / 2}
                  width={edge.labelWidth}
                  height={edge.labelHeight}
                  rx={11}
                  fill="var(--bg-main)"
                  stroke="var(--border-strong)"
                  strokeWidth={1}
                />
                <text
                  x={edge.labelX}
                  y={edge.labelY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="11.5"
                  fontWeight="600"
                  fill="var(--ink-primary)"
                >
                  {edge.label}
                </text>
              </g>
            ) : null
          )}
        </svg>
      </div>
    </div>
  )
}
