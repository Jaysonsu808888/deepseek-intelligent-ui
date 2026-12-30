import { describe, expect, it } from 'vitest'
import { sanitizeSvgSubscriptMarkup } from '../src/renderer/src/components/catalog/SandboxView'
import { compileMdxDil } from '../src/shared/ui-engine/streamingCompiler'
import { resolveEffectiveModel } from '../src/main/deepseek/client'
import { parseFileBuffer } from '../src/main/attachments/attachmentService'

describe('V1.1.0 features', () => {
  describe('sanitizeSvgSubscriptMarkup', () => {
    it('strips bogus x attribute from inline subscript tspan inside text', () => {
      const broken = `<svg viewBox="0 0 200 100"><text x="40" y="50">v<tspan x="40" dy="4" font-size="10">i</tspan></text></svg>`
      const cleaned = sanitizeSvgSubscriptMarkup(broken)
      expect(cleaned).toContain(`<text x="40" y="50">v<tspan dy="4" font-size="10">i</tspan></text>`)
      expect(cleaned).not.toMatch(/<tspan[^>]*\bx=/)
    })

    it('preserves baseline-shift or normal tspan without subscript cues', () => {
      const normal = `<svg><text x="10" y="20"><tspan x="10" dy="0">Line 1</tspan><tspan x="10" y="40">Line 2</tspan></text></svg>`
      const cleaned = sanitizeSvgSubscriptMarkup(normal)
      expect(cleaned).toContain(`Line 2`)
      expect(cleaned).toContain(`x="10" y="40"`)
    })

    it('strips x on baseline-shift sub tspan', () => {
      const sub = `<text x="90" y="30">v<tspan x="90" baseline-shift="sub" font-size="11">out</tspan></text>`
      const cleaned = sanitizeSvgSubscriptMarkup(sub)
      expect(cleaned).toBe(`<text x="90" y="30">v<tspan baseline-shift="sub" font-size="11">out</tspan></text>`)
    })
  })

  describe('CircuitDiagram declarative schema & compiler', () => {
    it('compiles a valid CircuitDiagram and strips forbidden pixel props', () => {
      const doc = [
        '<CircuitDiagram',
        '  title="一阶 RC 低通滤波器"',
        '  cols={5}',
        '  rows={3}',
        '  style={{ width: 999 }}',
        '  elements={[',
        '    { kind: "terminal", from: [0, 1], label: "v_i", labelPos: "top" },',
        '    { kind: "resistor", from: [0, 1], to: [2, 1], label: "R" },',
        '    { kind: "node", from: [2, 1] },',
        '    { kind: "capacitor", from: [2, 1], to: [2, 2], label: "C" },',
        '    { kind: "ground", from: [2, 2] },',
        '    { kind: "wire", from: [2, 1], to: [4, 1] },',
        '    { kind: "terminal", from: [4, 1], label: "v_o", labelPos: "top" }',
        '  ]}',
        '/>'
      ].join('\n')

      const compiled = compileMdxDil(doc, { isStreaming: false })
      expect(compiled.hasBlockingErrors).toBe(false)
      expect(compiled.usedComponents).toContain('CircuitDiagram')
      const node = compiled.nodes.find((n) => n.kind === 'component' && n.name === 'CircuitDiagram')
      expect(node).toBeDefined()
      if (node && node.kind === 'component') {
        expect(node.props.style).toBeUndefined()
        expect(Array.isArray(node.props.elements)).toBe(true)
      }
      expect(compiled.diagnostics.some((d) => d.code === 'STRIPPED_FORBIDDEN_PROP')).toBe(true)
    })
  })

  describe('resolveEffectiveModel multimodal auto-routing', () => {
    it('switches deepseek-v4-pro to deepseek-flash when message contains an image', () => {
      const res = resolveEffectiveModel('deepseek-v4-pro', [
        {
          content: [
            { type: 'text', text: '分析这张电路图' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' } }
          ]
        }
      ])
      expect(res).toEqual({ model: 'deepseek-flash', autoSwitched: true })
    })

    it('keeps deepseek-v4-pro for text-only messages', () => {
      const res = resolveEffectiveModel('deepseek-v4-pro', [
        { content: '请解释 RC 低通滤波器' }
      ])
      expect(res).toEqual({ model: 'deepseek-v4-pro', autoSwitched: false })
    })

    it('keeps deepseek-flash without flagging autoSwitched when images are attached', () => {
      const res = resolveEffectiveModel('deepseek-flash', [
        {
          content: [
            { type: 'text', text: '看图' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }
          ]
        }
      ])
      expect(res).toEqual({ model: 'deepseek-flash', autoSwitched: false })
    })
  })

  describe('parseFileBuffer document & image extraction', () => {
    it('extracts UTF-8 text from .md and .txt files', async () => {
      const md = '# 标题\r\n测试正文'
      const att = await parseFileBuffer('notes.md', 'text/markdown', Buffer.from(md, 'utf-8'))
      expect(att.kind).toBe('document')
      expect(att.extractedText).toBe('# 标题\n测试正文')
      expect(att.truncated).toBe(false)
    })

    it('truncates oversized plain-text documents at 30,000 characters', async () => {
      const longText = 'A'.repeat(35_000)
      const att = await parseFileBuffer('big.txt', 'text/plain', Buffer.from(longText, 'utf-8'))
      expect(att.kind).toBe('document')
      expect(att.truncated).toBe(true)
      expect(att.extractedText?.length).toBe(30_000)
    })

    it('encodes small PNG images as base64 data URLs', async () => {
      const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      const att = await parseFileBuffer('test.png', 'image/png', bytes)
      expect(att.kind).toBe('image')
      expect(att.mimeType).toBe('image/png')
      expect(att.dataUrl).toBe(`data:image/png;base64,${bytes.toString('base64')}`)
    })
  })
})
