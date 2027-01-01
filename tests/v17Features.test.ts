import { tmpdir } from 'os'
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MotionConfig } from 'motion/react'
import { Tooltip } from 'radix-ui'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getPath: () => tmpdir()
  }
}))
import {
  streamDeepSeekChat,
  warmupDeepSeekConnection
} from '../src/main/deepseek/client'
import { loadPersistedState, resetStoreCache } from '../src/main/storage/store'
import { buildSandboxDesignCss, DESIGN_TOKENS } from '../src/shared/ui-engine/designTokens'
import { checkCompiledSemantics, evaluateCompiledDocument } from '../src/shared/ui-engine/evaluator'
import { compileMdxDil } from '../src/shared/ui-engine/streamingCompiler'
import { DEMO_SCENARIOS } from '../src/shared/ui-engine/demoFixtures'
import { buildSandboxSrcDoc } from '../src/renderer/src/components/catalog/SandboxView'
import { WaveformChart } from '../src/renderer/src/components/catalog/WaveformChart'
import { CommandPalette } from '../src/renderer/src/components/app/CommandPalette'
import {
  ShimmerNewChatButton,
  SpringSegmentedControl
} from '../src/renderer/src/components/ui/ChromeControls'

function makeSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c))
      controller.close()
    }
  })
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' }
  })
}

describe('V1.7.0 features', () => {
  describe('DESIGN.md tokens & sandbox curve-collision anti-occlusion', () => {
    it('exports light/dark design tokens and injects valid inline JS with curve collision & halo', () => {
      expect(DESIGN_TOKENS.light.bg).toBe('#ffffff')
      expect(DESIGN_TOKENS.dark.bg).toBe('#212121')
      expect(buildSandboxDesignCss(false)).toContain('.iui-card')
      expect(buildSandboxDesignCss(true)).toContain('#212121')

      const html = buildSandboxSrcDoc(
        'html',
        '<svg viewBox="0 0 600 260"><path d="M 40 200 L 500 50" stroke="#f59e0b" /><text x="200" y="130">τ = 180 ns</text></svg>',
        false
      )
      expect(html).toContain('--radius-md:')
      expect(html).toContain('sampleCurvePoints')
      expect(html).toContain('data-orig-x')
      expect(html).toContain('paintOrder')
      expect(html).toContain('MutationObserver')

      const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
      expect(scripts.length).toBeGreaterThanOrEqual(2)
      for (const code of scripts) {
        expect(() => new Function(code)).not.toThrow()
      }
    })
  })

  describe('Semantic checker, generative-ui-bench evaluator & streaming skeletons', () => {
    it('scores all 4 built-in demo scenarios >= 90/100', () => {
      for (const demo of DEMO_SCENARIOS) {
        const compiled = compileMdxDil(demo.content, { isStreaming: false })
        const ev = evaluateCompiledDocument(compiled)
        expect(ev.score).toBeGreaterThanOrEqual(90)
        expect(ev.checks.parseOk).toBe(true)
        expect(ev.checks.referencesResolved).toBe(true)
      }
    })

    it('detects missing stateKey, broken Flowchart edges, invalid Quiz answerIndex, and bad log xDomain', () => {
      const broken = [
        '{@state\nR = 100\n}',
        '<Slider stateKey="MISSING_KEY" label="漏写" min={0} max={10} />',
        '<Flowchart nodes={[{id:"a",label:"A"}]} edges={[{from:"a",to:"ghost"}]} />',
        '<Quiz question="Q" options={["A","B"]} answerIndex={5} />',
        '<WaveformChart xLabel="f" yLabel="y" xDomain={[0,100]} xScale="log" series={[{label:"s",expr:"x"}]} />'
      ].join('\n\n')
      const compiled = compileMdxDil(broken, { isStreaming: false })
      const diags = checkCompiledSemantics(compiled)
      expect(diags.some((d) => d.code === 'SEMANTIC_REF_ERROR' && d.prop === 'stateKey')).toBe(true)
      expect(diags.some((d) => d.code === 'SEMANTIC_REF_ERROR' && d.component === 'Flowchart')).toBe(true)
      expect(diags.some((d) => d.code === 'SEMANTIC_REF_ERROR' && d.prop === 'answerIndex')).toBe(true)
      expect(diags.some((d) => d.code === 'SEMANTIC_REF_ERROR' && d.prop === 'xDomain')).toBe(true)
      expect(compiled.hasBlockingErrors).toBe(true)

      const ev = evaluateCompiledDocument(compiled)
      expect(ev.checks.referencesResolved).toBe(false)
      expect(ev.score).toBeLessThan(90)
    })

    it('emits streaming-skeleton node for incomplete native tag while streaming', () => {
      const partial = '说明文本\n\n<WaveformChart title="正在生成'
      const compiled = compileMdxDil(partial, { isStreaming: true })
      expect(compiled.nodes.some((n) => n.kind === 'markdown')).toBe(true)
      expect(
        compiled.nodes.some((n) => n.kind === 'streaming-skeleton' && n.name === 'WaveformChart')
      ).toBe(true)
    })
  })

  describe('Fast mode (off), TTFT tracking, warmup & store cache', () => {
    it('disables thinking in off mode, omits reasoning_effort, retries on HTTP 400, and reports firstTokenMs', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response('{"error":{"message":"unsupported param thinking"}}', { status: 400 })
        )
        .mockResolvedValueOnce(
          makeSseResponse([
            'data: {"choices":[{"delta":{"content":"极速"}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"回复"}}]}\n\n',
            'data: [DONE]\n\n'
          ])
        )

      const res = await streamDeepSeekChat({
        apiKey: 'sk-test-placeholder',
        model: 'deepseek-flash',
        reasoningEffort: 'off',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: mockFetch as unknown as typeof fetch
      })

      expect(res.content).toBe('极速回复')
      expect(typeof res.firstTokenMs).toBe('number')
      expect(res.firstTokenMs!).toBeGreaterThanOrEqual(0)

      const firstBody = JSON.parse(String(mockFetch.mock.calls[0][1]?.body))
      const secondBody = JSON.parse(String(mockFetch.mock.calls[1][1]?.body))
      expect(firstBody.thinking).toEqual({ type: 'disabled' })
      expect(firstBody.reasoning_effort).toBeUndefined()
      expect(secondBody.thinking).toBeUndefined()
    })

    it('warmupDeepSeekConnection never throws on network error or HTTP status', async () => {
      const okFetch = vi.fn().mockResolvedValue(new Response('', { status: 401 }))
      const okRes = await warmupDeepSeekConnection('https://api.deepseek.com', okFetch as unknown as typeof fetch)
      expect(okRes.ok).toBe(true)
      expect(typeof okRes.latencyMs).toBe('number')

      const failFetch = vi.fn().mockRejectedValue(new Error('offline'))
      const failRes = await warmupDeepSeekConnection('https://api.deepseek.com', failFetch as unknown as typeof fetch)
      expect(failRes.ok).toBe(false)
    })

    it('memoizes loadPersistedState in memory cache until resetStoreCache()', () => {
      resetStoreCache()
      const first = loadPersistedState()
      const second = loadPersistedState()
      expect(second).toBe(first)
      resetStoreCache()
      const third = loadPersistedState()
      expect(third).not.toBe(first)
    })
  })

  describe('WaveformChart unique clipPath & annotations schema', () => {
    it('gives sibling WaveformChart instances distinct clipPath IDs and compiles annotations', () => {
      const doc = `<WaveformChart
        title="阶跃响应"
        xLabel="t (ns)"
        yLabel="v"
        xDomain={[0, 100]}
        series={[{ label: "开漏", expr: "1 - Math.exp(-x/20)" }]}
        annotations={[{ label: "τ = 20 ns → 63.2%", xExpr: "20", seriesIndex: 0 }]}
      />`
      const compiled = compileMdxDil(doc, { isStreaming: false })
      expect(compiled.hasBlockingErrors).toBe(false)

      const { container } = render(
        React.createElement(
          'div',
          null,
          React.createElement(WaveformChart, {
            title: '图A',
            xLabel: 'x',
            yLabel: 'y',
            xDomain: [0, 10],
            series: [{ label: 'a', expr: 'x' }],
            state: {},
            computed: {}
          }),
          React.createElement(WaveformChart, {
            title: '图B',
            xLabel: 'x',
            yLabel: 'y',
            xDomain: [0, 10],
            series: [{ label: 'b', expr: 'x*2' }],
            state: {},
            computed: {}
          })
        )
      )
      const clipIds = Array.from(container.querySelectorAll('clipPath')).map((el) => el.id)
      expect(clipIds).toHaveLength(2)
      expect(clipIds[0]).not.toBe(clipIds[1])
    })
  })

  describe('frontend-pro-stack non-chat chrome controls & cmdk CommandPalette', () => {
    it('opens CommandPalette on Ctrl+K, filters commands, and invokes selection', () => {
      const onOpenChange = vi.fn()
      const onSelectTheme = vi.fn()
      const { rerender } = render(
        React.createElement(
          MotionConfig,
          { reducedMotion: 'user' },
          React.createElement(CommandPalette, {
            open: false,
            onOpenChange,
            conversations: [
              { id: 'c1', title: '推挽与开漏输出对比', createdAt: 1, updatedAt: 1, messages: [] }
            ],
            currentModel: 'deepseek-flash',
            currentEffort: 'high',
            currentTheme: 'light',
            pageZoom: 100,
            onNewChat: vi.fn(),
            onToggleSidebar: vi.fn(),
            onOpenSymbolLib: vi.fn(),
            onOpenSettings: vi.fn(),
            onOpenFeedback: vi.fn(),
            onCheckUpdates: vi.fn(),
            onRefreshBalance: vi.fn(),
            onSelectModel: vi.fn(),
            onSelectEffort: vi.fn(),
            onSelectTheme,
            onZoomChange: vi.fn(),
            onSelectConversation: vi.fn()
          })
        )
      )

      fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
      expect(onOpenChange).toHaveBeenCalledWith(true)

      rerender(
        React.createElement(
          MotionConfig,
          { reducedMotion: 'user' },
          React.createElement(CommandPalette, {
            open: true,
            onOpenChange,
            conversations: [
              { id: 'c1', title: '推挽与开漏输出对比', createdAt: 1, updatedAt: 1, messages: [] }
            ],
            currentModel: 'deepseek-flash',
            currentEffort: 'high',
            currentTheme: 'light',
            pageZoom: 100,
            onNewChat: vi.fn(),
            onToggleSidebar: vi.fn(),
            onOpenSymbolLib: vi.fn(),
            onOpenSettings: vi.fn(),
            onOpenFeedback: vi.fn(),
            onCheckUpdates: vi.fn(),
            onRefreshBalance: vi.fn(),
            onSelectModel: vi.fn(),
            onSelectEffort: vi.fn(),
            onSelectTheme,
            onZoomChange: vi.fn(),
            onSelectConversation: vi.fn()
          })
        )
      )

      const input = screen.getByPlaceholderText(/搜索命令/)
      fireEvent.change(input, { target: { value: '深色' } })
      fireEvent.click(screen.getByText('切换为深色主题'))
      expect(onSelectTheme).toHaveBeenCalledWith('dark')
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('renders ShimmerNewChatButton and SpringSegmentedControl with Tooltip.Provider', () => {
      const onNew = vi.fn()
      const onChange = vi.fn()
      render(
        React.createElement(
          MotionConfig,
          { reducedMotion: 'user' },
          React.createElement(
            Tooltip.Provider,
            null,
            React.createElement(
              'div',
              null,
              React.createElement(ShimmerNewChatButton, { onClick: onNew }),
              React.createElement(SpringSegmentedControl, {
                layoutId: 'test-pill',
                value: 'high',
                options: [
                  { id: 'off', label: '极速' },
                  { id: 'high', label: 'High' }
                ],
                onChange
              })
            )
          )
        )
      )

      fireEvent.click(screen.getByRole('button', { name: /新建对话/ }))
      expect(onNew).toHaveBeenCalledTimes(1)

      fireEvent.click(screen.getByRole('tab', { name: '极速' }))
      expect(onChange).toHaveBeenCalledWith('off')
    })
  })
})
