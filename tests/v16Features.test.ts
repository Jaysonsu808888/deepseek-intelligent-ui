import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  generateConversationTitle,
  sanitizeGeneratedTitle
} from '../src/main/deepseek/client'
import { clampPageZoom, DEFAULT_SETTINGS } from '../src/main/storage/store'
import { SettingsModal } from '../src/renderer/src/components/app/SettingsModal'
import {
  Callout,
  InlineMathText,
  normalizeDisplayMath,
  promoteBareMathScripts
} from '../src/renderer/src/components/catalog/RichBlocks'
import type { AppSettings } from '../src/shared/types'

const SCREENSHOT1_CALLOUT_BODY =
  '若考虑三极管输出电阻 r_ce，则输出电阻应修正为 R_o = R_8 // r_ce；通常模电计算中可忽略 r_ce，直接取 R_o = R_8。'

describe('V1.6.0 features', () => {
  describe('Bare engineering subscripts, parallel chains & superscripts', () => {
    it('promotes screenshot #1 Callout text cleanly to inline KaTeX math', () => {
      const promoted = promoteBareMathScripts(SCREENSHOT1_CALLOUT_BODY)
      expect(promoted).toContain('$r_{ce}$')
      expect(promoted).toContain('$R_o = R_8 \\parallel r_{ce}$')
      expect(promoted).toContain('$R_o = R_8$')
      expect(promoted).not.toContain(' // ')

      const { container } = render(
        React.createElement(Callout, {
          tone: 'info',
          title: '说明',
          body: SCREENSHOT1_CALLOUT_BODY
        })
      )
      const katexNodes = container.querySelectorAll('.katex')
      expect(katexNodes.length).toBeGreaterThanOrEqual(4)
      expect(container.textContent).not.toContain('r_ce')
      expect(container.textContent).not.toContain('R_o = R_8 // r_ce')
      expect(container.textContent).toContain('∥')
    })

    it('promotes R_L\', V_CC, g_m, R_8 || R_L, and scientific superscripts', () => {
      const input = "负载 R_L' 与 V_CC、g_m、R_8 || R_L，范围 10^4 Hz，电容 10^{-3} F，漏电 10^-6 A，传递 s^2"
      const promoted = promoteBareMathScripts(input)
      expect(promoted).toContain("$R_L'$")
      expect(promoted).toContain('$V_{CC}$')
      expect(promoted).toContain('$g_m$')
      expect(promoted).toContain('$R_8 \\parallel R_L$')
      expect(promoted).toContain('$10^4$')
      expect(promoted).toContain('$10^{-3}$')
      expect(promoted).toContain('$10^{-6}$')
      expect(promoted).toContain('$s^2$')

      const { container } = render(React.createElement(InlineMathText, { text: input }))
      expect(container.querySelectorAll('.katex').length).toBe(8)
    })

    it('never corrupts snake_case identifiers, URLs, markdown links, inline code, or fenced blocks', () => {
      const plain =
        '状态 view_state、api_key、close_to_tray、a_id、x_pos、foo_bar_baz；链接 https://example.com/r_ce?a_b=10^4 与 [说明](https://foo.bar/r_ce) 及 `r_ce`'
      expect(promoteBareMathScripts(plain)).toBe(plain)

      const doc = [
        '正文 r_ce 与 `R_o = R_8 // r_ce` 以及 [文档](https://a.b/r_ce)',
        '```ts',
        'const r_ce = 10^4; const R_o = R_8;',
        '```'
      ].join('\n')
      const normalized = normalizeDisplayMath(doc)
      expect(normalized).toContain('正文 $r_{ce}$ 与 `R_o = R_8 // r_ce` 以及 [文档](https://a.b/r_ce)')
      expect(normalized).toContain('const r_ce = 10^4; const R_o = R_8;')
    })
  })

  describe('AI conversation title summarization', () => {
    it('sanitizes quotes, prefixes, punctuation, length, and rejects generic titles', () => {
      expect(sanitizeGeneratedTitle('  标题：《共源-共射两级放大电路分析》。\n第二行')).toBe(
        '共源-共射两级放大电路分析'
      )
      expect(sanitizeGeneratedTitle('**# "一阶RC低通滤波器原理"！**')).toBe('一阶RC低通滤波器原理')
      expect(sanitizeGeneratedTitle('解决这道题')).toBe('')
      expect(sanitizeGeneratedTitle('分析这张图')).toBe('')
      expect(sanitizeGeneratedTitle('看图解题')).toBe('')
      expect(sanitizeGeneratedTitle('这是一个非常非常非常非常非常非常非常非常长的标题超过二十四个字符测试')).toHaveLength(
        24
      )
    })

    it('calls deepseek-flash with stripped SVG/HTML and caps lengths', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '「两级放大电路小信号分析」' } }]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      const longUser = '请帮我分析'.repeat(120)
      const svgHeavy = `前面说明 <SvgView><svg>${'<line x1="0"/>'.repeat(200)}</svg></SvgView> 中间 <HtmlView><div>${'x'.repeat(2000)}</div></HtmlView> ${'总结'.repeat(800)}`

      const res = await generateConversationTitle({
        apiKey: 'sk-test-placeholder',
        baseUrl: 'https://api.deepseek.com',
        userText: longUser,
        assistantContent: svgHeavy,
        attachmentNames: ['circuit.png'],
        fetchImpl: mockFetch as unknown as typeof fetch
      })

      expect(res).toEqual({ ok: true, title: '两级放大电路小信号分析' })
      expect(mockFetch).toHaveBeenCalledTimes(1)
      const body = JSON.parse(String(mockFetch.mock.calls[0][1]?.body))
      expect(body.model).toBe('deepseek-flash')
      expect(body.stream).toBe(false)
      expect(body.max_tokens).toBe(48)
      expect(body.temperature).toBe(0.3)
      expect(body.thinking).toEqual({ type: 'disabled' })
      expect(body.messages[1].content).not.toContain('<svg>')
      expect(body.messages[1].content).not.toContain('<HtmlView>')
      expect(body.messages[1].content).toContain('[矢量图]')
      expect(body.messages[1].content).toContain('[交互图]')
      expect(body.messages[1].content).toContain('circuit.png')
    })

    it('retries once omitting thinking when server returns HTTP 400', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"message":"unknown param thinking"}}', { status: 400 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ choices: [{ message: { content: '推挽与开漏输出对比' } }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )

      const res = await generateConversationTitle({
        apiKey: 'sk-test-placeholder',
        userText: '解释推挽和开漏',
        assistantContent: '推挽可输出高低电平，开漏需上拉电阻。',
        fetchImpl: mockFetch as unknown as typeof fetch
      })

      expect(res).toEqual({ ok: true, title: '推挽与开漏输出对比' })
      expect(mockFetch).toHaveBeenCalledTimes(2)
      const firstBody = JSON.parse(String(mockFetch.mock.calls[0][1]?.body))
      const secondBody = JSON.parse(String(mockFetch.mock.calls[1][1]?.body))
      expect(firstBody.thinking).toEqual({ type: 'disabled' })
      expect(secondBody.thinking).toBeUndefined()
    })
  })

  describe('Page zoom defaults, clamping & Settings UI', () => {
    it('defaults pageZoom to 100 and clamps/snaps values to [75, 150] step 5', () => {
      expect(DEFAULT_SETTINGS.pageZoom).toBe(100)
      expect(clampPageZoom(undefined)).toBe(100)
      expect(clampPageZoom(NaN)).toBe(100)
      expect(clampPageZoom(50)).toBe(75)
      expect(clampPageZoom(75)).toBe(75)
      expect(clampPageZoom(102)).toBe(100)
      expect(clampPageZoom(103)).toBe(105)
      expect(clampPageZoom('125')).toBe(125)
      expect(clampPageZoom(180)).toBe(150)
    })

    it('renders page zoom presets & slider in SettingsModal and saves immediately', () => {
      const onSaveSettings = vi.fn().mockResolvedValue(undefined)
      const settings: AppSettings = { ...DEFAULT_SETTINGS, pageZoom: 100 }
      render(
        React.createElement(SettingsModal, {
          open: true,
          settings,
          keyStatus: {
            configured: false,
            masked: '',
            source: 'none',
            encryptionAvailable: true
          },
          serperKeyStatus: {
            configured: false,
            masked: '',
            encryptionAvailable: true
          },
          runtimeInfo: null,
          balance: null,
          onClose: vi.fn(),
          onSaveSettings,
          onKeyChanged: vi.fn(),
          onSerperKeyChanged: vi.fn(),
          onRefreshBalance: vi.fn().mockResolvedValue(undefined),
          onCheckUpdates: vi.fn().mockResolvedValue(undefined),
          onToast: vi.fn()
        })
      )

      expect(screen.getByText('页面缩放')).toBeTruthy()
      expect(screen.getByLabelText('页面缩放比例')).toBeTruthy()

      fireEvent.click(screen.getByRole('button', { name: '125%' }))
      expect(onSaveSettings).toHaveBeenCalledWith({ pageZoom: 125 })

      fireEvent.click(screen.getByRole('button', { name: '重置' }))
      expect(onSaveSettings).toHaveBeenCalledWith({ pageZoom: 100 })
    })
  })
})
