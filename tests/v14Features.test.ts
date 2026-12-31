import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/main/storage/store'
import { CloseConfirmModal } from '../src/renderer/src/components/app/CloseConfirmModal'
import {
  CircuitDiagram,
  computeCircuitLayout,
  normalizeCircuitGroundBus,
  type CircuitElementInput
} from '../src/renderer/src/components/catalog/CircuitDiagram'
import { compileMdxDil } from '../src/shared/ui-engine/streamingCompiler'

const SCREENSHOT2_ELEMENTS: CircuitElementInput[] = [
  { kind: 'terminal', from: [0, 1], label: 'u_i', labelPos: 'top' },
  { kind: 'wire', from: [0, 1], to: [1, 1] },
  { kind: 'resistor', from: [1, 1], to: [1, 3], label: "R_i'" },
  { kind: 'ground', from: [1, 3] },
  { kind: 'resistor', from: [4, 1], to: [4, 3], label: 'R_{L1}' },
  { kind: 'ground', from: [4, 3] },
  { kind: 'wire', from: [4, 1], to: [5, 1] },
  { kind: 'vccs', from: [5, 1], to: [5, 3], label: 'g_m u_{gs}' },
  { kind: 'ground', from: [5, 3] },
  { kind: 'wire', from: [5, 1], to: [7, 1] },
  { kind: 'resistor', from: [7, 1], to: [7, 3], label: 'r_{be}' },
  { kind: 'ground', from: [7, 3] },
  { kind: 'cccs', from: [9, 1], to: [9, 3], label: '\\beta i_b' },
  { kind: 'ground', from: [9, 3] },
  { kind: 'wire', from: [9, 1], to: [11, 1] },
  { kind: 'resistor', from: [11, 1], to: [11, 3], label: 'R_8' },
  { kind: 'ground', from: [11, 3] },
  { kind: 'wire', from: [11, 1], to: [12, 1] },
  { kind: 'terminal', from: [12, 1], label: 'u_o', labelPos: 'top' }
]

describe('V1.4.0 features', () => {
  describe('Close window confirmation & 3-state behavior', () => {
    it('defaults closeBehavior to ask while keeping closeToTray false', () => {
      expect(DEFAULT_SETTINGS.closeBehavior).toBe('ask')
      expect(DEFAULT_SETTINGS.closeToTray).toBe(false)
    })

    it('lets user choose exit, check remember, and confirms payload cleanly', () => {
      const onCancel = vi.fn()
      const onConfirm = vi.fn()
      render(React.createElement(CloseConfirmModal, { open: true, onCancel, onConfirm }))

      fireEvent.click(screen.getByText('直接退出程序'))
      fireEvent.click(screen.getByText(/记住我的选择/))
      fireEvent.click(screen.getByRole('button', { name: '确定' }))

      expect(onConfirm).toHaveBeenCalledTimes(1)
      expect(onConfirm).toHaveBeenCalledWith({ action: 'exit', remember: true })

      fireEvent.click(screen.getByRole('button', { name: '取消' }))
      expect(onCancel).toHaveBeenCalledTimes(1)
    })
  })

  describe('Common ground bus auto-merging', () => {
    it('merges 6 scattered grounds from screenshot #2 into 1 bus wire, T-nodes, and 1 centered ground', () => {
      const res = normalizeCircuitGroundBus(SCREENSHOT2_ELEMENTS, true)
      const grounds = res.elements.filter((e) => e.kind === 'ground')
      const busWires = res.elements.filter(
        (e) =>
          e.kind === 'wire' &&
          e.from[1] === 3 &&
          e.to?.[1] === 3 &&
          Math.min(e.from[0], e.to[0]) === 1 &&
          Math.max(e.from[0], e.to[0]) === 11
      )
      const tNodes = res.elements.filter((e) => e.kind === 'node' && e.from[1] === 3)

      expect(res.mergedGroundCount).toBe(5)
      expect(grounds).toHaveLength(1)
      expect(grounds[0].from[0]).toBeGreaterThanOrEqual(5)
      expect(grounds[0].from[0]).toBeLessThanOrEqual(7)
      expect(busWires).toHaveLength(1)
      expect(tNodes.length).toBeGreaterThanOrEqual(4)
    })

    it('keeps grounds isolated across a transformer', () => {
      const els: CircuitElementInput[] = [
        { kind: 'ground', from: [0, 2] },
        { kind: 'transformer', from: [2, 1] },
        { kind: 'ground', from: [4, 2] }
      ]
      const res = normalizeCircuitGroundBus(els, true)
      expect(res.mergedGroundCount).toBe(0)
      expect(res.elements.filter((e) => e.kind === 'ground')).toHaveLength(2)
    })

    it('does not short across a horizontal component on the ground row', () => {
      const els: CircuitElementInput[] = [
        { kind: 'ground', from: [0, 2] },
        { kind: 'resistor', from: [1, 2], to: [3, 2], label: 'R_s' },
        { kind: 'ground', from: [4, 2] }
      ]
      const res = normalizeCircuitGroundBus(els, true)
      expect(res.mergedGroundCount).toBe(0)
      expect(res.elements.filter((e) => e.kind === 'ground')).toHaveLength(2)
    })

    it('does not merge distinctly named grounds (AGND vs DGND)', () => {
      const els: CircuitElementInput[] = [
        { kind: 'ground', from: [0, 2], label: 'AGND' },
        { kind: 'ground', from: [2, 2], label: 'AGND' },
        { kind: 'ground', from: [4, 2], label: 'DGND' },
        { kind: 'ground', from: [6, 2], label: 'DGND' }
      ]
      const res = normalizeCircuitGroundBus(els, true)
      expect(res.mergedGroundCount).toBe(2)
      const grounds = res.elements.filter((e) => e.kind === 'ground')
      expect(grounds).toHaveLength(2)
      expect(grounds.map((g) => g.label).sort()).toEqual(['AGND', 'DGND'])
    })

    it('leaves grounds untouched when mergeGrounds is false', () => {
      const res = normalizeCircuitGroundBus(SCREENSHOT2_ELEMENTS, false)
      expect(res.mergedGroundCount).toBe(0)
      expect(res.elements.filter((e) => e.kind === 'ground')).toHaveLength(6)
    })
  })

  describe('Adaptive compact circuit layout, typography & lightbox', () => {
    it('shrink-wraps and compresses sparse 13x6 circuit into crisp readable proportions', () => {
      const layout = computeCircuitLayout(SCREENSHOT2_ELEMENTS, true)
      expect(layout.mergedGroundCount).toBe(5)
      expect(layout.width).toBeLessThan(820)
      expect(layout.height).toBeLessThan(340)
      for (const el of layout.elements) {
        const p = layout.toPx(el.from)
        expect(Number.isFinite(p.x)).toBe(true)
        expect(Number.isFinite(p.y)).toBe(true)
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(layout.width)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeLessThanOrEqual(layout.height)
      }
    })

    it('compiles mergeGrounds prop and opens/closes fullscreen vector lightbox', () => {
      const doc = `<CircuitDiagram
        title="交流小信号等效电路"
        cols={14}
        rows={6}
        mergeGrounds={true}
        elements={[
          { kind: "resistor", from: [1, 1], to: [1, 3], label: "R_1" },
          { kind: "ground", from: [1, 3] },
          { kind: "resistor", from: [4, 1], to: [4, 3], label: "R_2" },
          { kind: "ground", from: [4, 3] }
        ]}
      />`
      const compiled = compileMdxDil(doc, { isStreaming: false })
      expect(compiled.hasBlockingErrors).toBe(false)

      const { container } = render(
        React.createElement(CircuitDiagram, {
          title: '交流小信号等效电路',
          cols: 14,
          rows: 6,
          elements: SCREENSHOT2_ELEMENTS
        })
      )
      // Verify enlarged 15px labels rendered
      expect(container.querySelector('text[font-size="15"]')).not.toBeNull()

      // Open lightbox
      fireEvent.click(screen.getByRole('button', { name: /放大/ }))
      expect(screen.getByRole('dialog')).toBeTruthy()
      expect(screen.getByRole('button', { name: '125%' })).toBeTruthy()

      // Close via Esc
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
