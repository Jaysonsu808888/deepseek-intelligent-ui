import { describe, expect, it } from 'vitest'
import { computeFlowchartLayout } from '@renderer/components/catalog/Flowchart'

describe('Flowchart Dagre layout geometric invariants', () => {
  it('ensures zero pairwise node overlap and zero viewBox clipping on multi-branch Chinese flowchart', () => {
    const nodes = [
      { id: 'start', label: '明确设计指标（增益 / 带宽 / 阻抗）', type: 'start' as const },
      { id: 'topo', label: '选择反馈组态（电压/电流 + 串联/并联）', type: 'process' as const },
      { id: 'gain', label: '确定开环放大电路与基本增益 A', type: 'process' as const },
      { id: 'fb', label: '按深度负反馈估算反馈系数 F', type: 'process' as const },
      { id: 'checkGain', label: '闭环增益与带宽满足指标？', type: 'decision' as const },
      { id: 'phase', label: '相位裕度 ≥ 45°（无自激）？', type: 'decision' as const },
      { id: 'comp', label: '加入滞后/超前补偿网络', type: 'process' as const },
      { id: 'adjust', label: '调整 Rf 或前级增益 A', type: 'process' as const },
      { id: 'done', label: '电路定型并完成实测验证', type: 'end' as const }
    ]
    const edges = [
      { from: 'start', to: 'topo' },
      { from: 'topo', to: 'gain' },
      { from: 'gain', to: 'fb' },
      { from: 'fb', to: 'checkGain' },
      { from: 'checkGain', to: 'phase', label: '是' },
      { from: 'checkGain', to: 'adjust', label: '否' },
      { from: 'adjust', to: 'fb' },
      { from: 'phase', to: 'done', label: '是' },
      { from: 'phase', to: 'comp', label: '否' },
      { from: 'comp', to: 'phase' }
    ]

    const layout = computeFlowchartLayout(nodes, edges, 'TB')

    // Assert every node stays strictly inside [0, viewBoxWidth] x [0, viewBoxHeight]
    for (const n of layout.nodes) {
      expect(n.cx - n.width / 2).toBeGreaterThanOrEqual(0)
      expect(n.cx + n.width / 2).toBeLessThanOrEqual(layout.viewBoxWidth)
      expect(n.cy - n.height / 2).toBeGreaterThanOrEqual(0)
      expect(n.cy + n.height / 2).toBeLessThanOrEqual(layout.viewBoxHeight)
    }

    // Assert zero pairwise node bounding-box overlap
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i]
        const b = layout.nodes[j]
        const overlapX = Math.abs(a.cx - b.cx) < (a.width + b.width) / 2 - 0.5
        const overlapY = Math.abs(a.cy - b.cy) < (a.height + b.height) / 2 - 0.5
        expect(
          overlapX && overlapY,
          `Nodes "${a.id}" and "${b.id}" overlapped!`
        ).toBe(false)
      }
    }

    // Assert edge labels stay inside viewBox
    for (const e of layout.edges) {
      if (e.label && e.labelX !== undefined && e.labelY !== undefined && e.labelWidth && e.labelHeight) {
        expect(e.labelX - e.labelWidth / 2).toBeGreaterThanOrEqual(0)
        expect(e.labelX + e.labelWidth / 2).toBeLessThanOrEqual(layout.viewBoxWidth)
        expect(e.labelY - e.labelHeight / 2).toBeGreaterThanOrEqual(0)
        expect(e.labelY + e.labelHeight / 2).toBeLessThanOrEqual(layout.viewBoxHeight)
      }
    }
  })
})
