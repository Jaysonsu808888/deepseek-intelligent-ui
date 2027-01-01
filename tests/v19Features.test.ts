import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MotionConfig } from 'motion/react'
import { Tooltip } from 'radix-ui'
import { describe, expect, it, vi } from 'vitest'
import {
  buildSandboxSrcDoc,
  promoteSvgBareScripts
} from '../src/renderer/src/components/catalog/SandboxView'
import { renderCircuitLabel } from '../src/renderer/src/components/catalog/symbols/circuitSymbols'
import { Callout } from '../src/renderer/src/components/catalog/RichBlocks'
import { UpdateModal } from '../src/renderer/src/components/app/UpdateModal'
import {
  LiquidGlassButton,
  ShimmerNewChatButton,
  SpringSegmentedControl
} from '../src/renderer/src/components/ui/ChromeControls'
import { APP_CONFIG } from '../src/shared/appConfig'

describe('V1.9 features', () => {
  it('sets app version metadata to 1.9.0 / V1.9', () => {
    expect(APP_CONFIG.version).toBe('1.9.0')
    expect(APP_CONFIG.displayVersion).toBe('V1.9')
  })

  describe('SVG bare subscript / superscript & parallel promotion', () => {
    it('converts all small-signal circuit labels from Screenshot 1 into inline <tspan dy> without x reset', () => {
      const input = `<svg viewBox="0 0 800 320">
        <text x="120" y="60">u_gs≈uᵢ (源极交流地)</text>
        <text x="240" y="140">gₘu_gs</text>
        <text x="340" y="140">i_b</text>
        <text x="380" y="140">r_be</text>
        <text x="520" y="140">βi_b</text>
        <text x="640" y="100">u_o</text>
        <text x="100" y="160">R₁||R₂||R₃</text>
        <text x="440" y="160">R₆||R₇</text>
        <text x="580" y="160">R_L'</text>
        <text x="680" y="160">V_{CC}</text>
        <text x="720" y="160">10^-3</text>
      </svg>`

      const out = promoteSvgBareScripts(input)
      expect(out).toContain('u<tspan dy="3.2" font-size="0.72em">gs</tspan><tspan dy="-3.2" font-size="0.01em">&#8203;</tspan>≈uᵢ')
      expect(out).toContain('gₘu<tspan dy="3.2" font-size="0.72em">gs</tspan>')
      expect(out).toContain('i<tspan dy="3.2" font-size="0.72em">b</tspan>')
      expect(out).toContain('r<tspan dy="3.2" font-size="0.72em">be</tspan>')
      expect(out).toContain('βi<tspan dy="3.2" font-size="0.72em">b</tspan>')
      expect(out).toContain('u<tspan dy="3.2" font-size="0.72em">o</tspan>')
      expect(out).toContain('R₁ ∥ R₂ ∥ R₃')
      expect(out).toContain('R₆ ∥ R₇')
      expect(out).toContain('R<tspan dy="3.2" font-size="0.72em">L</tspan><tspan dy="-3.2" font-size="0.01em">&#8203;</tspan>\'')
      expect(out).toContain('V<tspan dy="3.2" font-size="0.72em">CC</tspan>')
      expect(out).toContain('10<tspan dy="-4.0" font-size="0.72em">-3</tspan>')
      // Never inject x="..." inside generated subscript tspans
      expect(out).not.toMatch(/<tspan[^>]*\bx=/)
      // Idempotent when called twice
      expect(promoteSvgBareScripts(out)).toBe(out)
    })

    it('preserves existing dy subscript tspans and skips code snake_case identifiers', () => {
      const input = `<svg viewBox="0 0 400 120">
        <text x="20" y="30">v<tspan dy="3" font-size="10">out</tspan></text>
        <text x="20" y="60">view_state a_id x_pos</text>
      </svg>`
      const out = promoteSvgBareScripts(input)
      expect(out).toContain('v<tspan dy="3" font-size="10">out</tspan>')
      expect(out).toContain('view_state a_id x_pos')
    })

    it('builds valid sandbox inline JS containing upgradeSvgTextScripts before resolveSvgTextCollisions', () => {
      const srcDoc = buildSandboxSrcDoc(
        'svg',
        '<svg viewBox="0 0 400 200"><text x="40" y="80">βi_b</text></svg>',
        true
      )
      expect(srcDoc).toContain('function upgradeSvgTextScripts(svg)')
      expect(srcDoc.indexOf('upgradeSvgTextScripts(svg);')).toBeLessThan(
        srcDoc.indexOf('resolveSvgTextCollisions(svg);')
      )
      expect(srcDoc).toContain('βi<tspan dy="3.2" font-size="0.72em">b</tspan>')

      const scripts = [...srcDoc.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
      expect(scripts.length).toBeGreaterThanOrEqual(2)
      for (const code of scripts) {
        expect(() => new Function(code)).not.toThrow()
      }
    })
  })

  describe('renderCircuitLabel refinement', () => {
    it('keeps Greek coefficient upright for βi_b and prime outside subscript for R_L\'', () => {
      const { container: c1 } = render(
        React.createElement('svg', null, React.createElement('text', null, renderCircuitLabel('βi_b')))
      )
      const spans1 = Array.from(c1.querySelectorAll('tspan'))
      expect(spans1[0].textContent).toBe('β')
      expect(spans1[0].getAttribute('font-style')).toBe('normal')
      expect(spans1[1].textContent).toBe('i')
      expect(spans1[1].getAttribute('font-style')).toBe('italic')
      expect(spans1[2].textContent).toBe('b')
      expect(spans1[2].getAttribute('dy')).toBe('3.4')

      const { container: c2 } = render(
        React.createElement('svg', null, React.createElement('text', null, renderCircuitLabel("R_L'")))
      )
      const spans2 = Array.from(c2.querySelectorAll('tspan'))
      const subSpan = spans2.find((s) => s.getAttribute('dy') === '3.4')
      const primeSpan = spans2.find((s) => s.textContent === "'")
      expect(subSpan?.textContent).toBe('L')
      expect(primeSpan).toBeTruthy()
      expect(primeSpan?.getAttribute('dy')).toBeNull()
    })
  })

  describe('ChatGPT-style neutral Callout & UpdateModal announcement', () => {
    it('renders Callout tone="info" with neutral surface (no harsh blue box) and KaTeX subscripts', () => {
      const { container } = render(
        React.createElement(Callout, {
          tone: 'info',
          title: '关键点',
          body: 'R_5、R_9均被旁路电容交流短路，R_o = R_8 // r_ce。'
        })
      )
      const card = container.firstElementChild as HTMLElement
      expect(card.className).toContain('bg-[#F7F8FA]')
      expect(card.className).toContain('dark:bg-[#28292D]')
      expect(card.className).not.toContain('dark:bg-[#1A2436]')
      expect(card.className).not.toContain('dark:border-[#1E3A8A]')
      expect(card.className).not.toContain('dark:text-[#93C5FD]')
      expect(container.querySelector('.katex')).toBeTruthy()
      expect(screen.getByText('关键点')).toBeInTheDocument()
    })

    it('renders UpdateModal announcement banner with neutral ChatGPT surface', () => {
      const { container } = render(
        React.createElement(UpdateModal, {
          open: true,
          updateState: {
            status: 'not-available',
            channel: 'stable',
            currentVersion: '1.9.0',
            announcement: '国内 CDN 正常连通',
            manualDownloadUrl: 'https://github.com/Jaysonsu808888/deepseek-intelligent-ui/releases'
          },
          onClose: vi.fn(),
          onCheckAgain: vi.fn(),
          onDownload: vi.fn(),
          onInstall: vi.fn()
        })
      )
      const banner = screen.getByText('国内 CDN 正常连通').parentElement as HTMLElement
      expect(banner.className).toContain('bg-[#F7F8FA]')
      expect(banner.className).toContain('dark:bg-[#28292D]')
      expect(container.innerHTML).not.toContain('dark:bg-[#172554]')
    })
  })

  describe('iOS 26 Liquid Glass chrome controls', () => {
    it('renders LiquidGlassButton, ShimmerNewChatButton, and SpringSegmentedControl with .ios-glass-* classes', () => {
      const onClick = vi.fn()
      const onNewChat = vi.fn()
      const onChange = vi.fn()

      render(
        React.createElement(
          MotionConfig,
          { reducedMotion: 'user' },
          React.createElement(
            Tooltip.Provider,
            null,
            React.createElement(
              React.Fragment,
              null,
              React.createElement(LiquidGlassButton, { variant: 'primary', onClick }, '保存设置'),
              React.createElement(LiquidGlassButton, { variant: 'default' }, '取消'),
              React.createElement(ShimmerNewChatButton, { onClick: onNewChat }),
              React.createElement(SpringSegmentedControl, {
                layoutId: 'test-glass-pill',
                value: 'a',
                options: [
                  { id: 'a', label: '模型 A' },
                  { id: 'b', label: '模型 B' }
                ],
                onChange
              })
            )
          )
        )
      )

      const primary = screen.getByRole('button', { name: '保存设置' })
      const secondary = screen.getByRole('button', { name: '取消' })
      expect(primary.className).toContain('ios-glass-btn-primary')
      expect(secondary.className).toContain('ios-glass-btn')
      fireEvent.click(primary)
      expect(onClick).toHaveBeenCalledTimes(1)

      const newChat = screen.getByRole('button', { name: /新建对话/ })
      expect(newChat.className).toContain('ios-glass-btn')
      fireEvent.click(newChat)
      expect(onNewChat).toHaveBeenCalledTimes(1)

      const tablist = screen.getByRole('tablist')
      expect(tablist.className).toContain('ios-glass-track')
      fireEvent.click(screen.getByRole('tab', { name: '模型 B' }))
      expect(onChange).toHaveBeenCalledWith('b')
    })
  })
})
