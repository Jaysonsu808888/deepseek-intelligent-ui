import { describe, expect, it } from 'vitest'
import { compileMdxDil, parseSafeLiteral } from '@shared/ui-engine/streamingCompiler'
import { DEMO_SCENARIOS } from '@shared/ui-engine/demoFixtures'

describe('streamingCompiler (MDX-DIL v1)', () => {
  it('parses JS-like object/array literals safely without eval', () => {
    const res = parseSafeLiteral(`{ nodes: [{ id: 'a', label: "开始" }], ok: true, n: 42, }`)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.value).toEqual({
        nodes: [{ id: 'a', label: '开始' }],
        ok: true,
        n: 42
      })
    }
  })

  it('extracts {@state} (line & useState hook) and {@computed} before controls', () => {
    const src = `{@state
R = 1000
const [C_nF, setC] = useState(100)
}
{@computed
const fc = 1 / (2 * Math.PI * R * C_nF * 1e-9);
return { fc };
}
<Slider stateKey="R" label="电阻" min={100} max={10000} step={100} unit="Ω" />`
    const doc = compileMdxDil(src, { isStreaming: false })
    expect(doc.hasBlockingErrors).toBe(false)
    expect(doc.initialState).toEqual({ R: 1000, C_nF: 100 })
    expect(doc.computedCode).toContain('const fc =')
    expect(doc.usedComponents).toContain('Slider')
  })

  it('strips forbidden pixel-coordinate props on declarative components', () => {
    const src = `<Slider stateKey="R" label="R" min={10} max={100} x={50} y={80} style="color:red" />`
    const doc = compileMdxDil(src, { isStreaming: false })
    expect(doc.hasBlockingErrors).toBe(false)
    const stripped = doc.diagnostics.filter((d) => d.code === 'STRIPPED_FORBIDDEN_PROP')
    expect(stripped.length).toBe(3)
    const comp = doc.nodes.find((n) => n.kind === 'component')
    expect(comp && comp.kind === 'component' && 'x' in comp.props).toBe(false)
    expect(comp && comp.kind === 'component' && 'y' in comp.props).toBe(false)
    expect(comp && comp.kind === 'component' && 'style' in comp.props).toBe(false)
  })

  it('auto-closes incomplete tags smoothly during streaming', () => {
    const partial = `前面讲解文字\n\n<HtmlView title="实时电路" height={240}>\n<div>正在生成`
    const doc = compileMdxDil(partial, { isStreaming: true })
    expect(doc.hasBlockingErrors).toBe(false)
    expect(doc.nodes.some((n) => n.kind === 'html-sandbox')).toBe(true)
    expect(doc.diagnostics.some((d) => d.code === 'AUTO_CLOSED_TAG')).toBe(true)

    // Half-typed trailing tag should be held back cleanly without error
    const tail = `讲解内容\n\n<Slider stateKey="R" label="电`
    const tailDoc = compileMdxDil(tail, { isStreaming: true })
    expect(tailDoc.hasBlockingErrors).toBe(false)
    expect(tailDoc.nodes.length).toBe(1)
    expect(tailDoc.nodes[0].kind).toBe('markdown')
  })

  it('flags blocking errors on invalid schema props at stream end and generates fallback markdown', () => {
    const broken = `引言说明。\n\n<Flowchart title="残缺图" nodes={[]} />\n\n<DataTable title="表" columns={["A","B"]} rows={[["1","2"]]} />`
    const doc = compileMdxDil(broken, { isStreaming: false })
    expect(doc.hasBlockingErrors).toBe(true)
    expect(doc.fallbackMarkdown).toContain('引言说明')
    expect(doc.fallbackMarkdown).toContain('| A | B |')
  })

  it('compiles all 4 built-in offline demo scenarios cleanly with zero blocking errors', () => {
    for (const s of DEMO_SCENARIOS) {
      const doc = compileMdxDil(s.content, { isStreaming: false })
      expect(doc.hasBlockingErrors, `Demo scenario ${s.id} failed`).toBe(false)
      const errors = doc.diagnostics.filter((d) => d.severity === 'error')
      expect(errors, `Demo scenario ${s.id} had errors`).toEqual([])
    }
    // Concept scenario must NOT force sliders
    const conceptDoc = compileMdxDil(DEMO_SCENARIOS[3].content, { isStreaming: false })
    expect(conceptDoc.usedComponents).not.toContain('Slider')
  })
})
