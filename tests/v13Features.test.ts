import React from 'react'
import { render } from '@testing-library/react'
import JSZip from 'jszip'
import katex from 'katex'
import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { compileMdxDil, parseSafeLiteral } from '../src/shared/ui-engine/streamingCompiler'
import {
  CIRCUIT_SYMBOL_KINDS,
  CIRCUIT_SYMBOL_META,
  BLOCK_NODE_META,
  SYMBOL_TABLE_PRESETS
} from '../src/shared/ui-engine/symbolCatalog'
import {
  Callout,
  FormulaBlock,
  normalizeDisplayMath,
  normalizeLatex
} from '../src/renderer/src/components/catalog/RichBlocks'
import { ComparePanel, DataTable } from '../src/renderer/src/components/catalog/ComparePanel'
import { Timeline } from '../src/renderer/src/components/catalog/Timeline'
import { CircuitDiagram } from '../src/renderer/src/components/catalog/CircuitDiagram'
import {
  BlockDiagram,
  computeBlockDiagramLayout
} from '../src/renderer/src/components/catalog/BlockDiagram'
import { SymbolTable } from '../src/renderer/src/components/catalog/SymbolTable'
import { TruthTable } from '../src/renderer/src/components/catalog/TruthTable'
import { extractRtfText, parseFileBuffer } from '../src/main/attachments/attachmentService'
import { DEFAULT_SETTINGS } from '../src/main/storage/store'

describe('V1.3.0 features', () => {
  describe('4-layer math formula garbling fixes', () => {
    it('skips JSON.parse mangling when literal contains LaTeX backslashes', () => {
      const jsonObj = '{"latex": "\\frac{\\beta R_8}{r_{be}} \\neq \\text{ok} \\right)"}'
      const parsed = parseSafeLiteral(jsonObj)
      expect(parsed.ok).toBe(true)
      if (parsed.ok) {
        const latex = (parsed.value as { latex: string }).latex
        expect(latex).toBe('\\frac{\\beta R_8}{r_{be}} \\neq \\text{ok} \\right)')
        expect(latex).not.toMatch(/[\x08\x09\x0c\x0d]/)
      }
    })

    it('recovers historical control chars produced by JSON.parse in normalizeLatex', () => {
      const mangled = '\x0crac{\x08eta R_8}{r_{be}} \\quad \x09ext{忽略 } r_{ce} \x0dight)'
      const fixed = normalizeLatex(mangled)
      expect(fixed).toBe('\\frac{\\beta R_8}{r_{be}} \\quad \\text{忽略 } r_{ce} \\right)')
    })

    it('converts multi-line \\[...\\] and \\(...\\) to remark-math delimiters', () => {
      const raw = [
        '令第二级输入电阻为',
        '\\[',
        'R_{i2} = R_6 \\parallel R_7 \\parallel r_{be}',
        '\\]',
        '若计入漏源电阻 \\(',
        'r_{ds}',
        '\\) 则并联。'
      ].join('\n')
      const out = normalizeDisplayMath(raw)
      expect(out).toContain('$$\nR_{i2} = R_6 \\parallel R_7 \\parallel r_{be}\n$$')
      expect(out).toContain('$r_{ds}$')
    })

    it('rescues bare [ ... ] LaTeX formulas from screenshot #2 without harming links or code', () => {
      const screenshotProse = [
        '令第二级输入电阻为 [ R_{i2}=R_6\\parallel R_7\\parallel r_{be} ] 第一级漏极交流负载为 [ R_L\'=R_4\\parallel R_6\\parallel R_7\\parallel r_{be} ]',
        '因此总电压放大倍数： [ \\boxed{ A_u=\\frac{u_o}{u_i} =g_m\\frac{\\beta R_8}{r_{be}} \\left(R_4\\parallel R_6\\parallel R_7\\parallel r_{be}\\right) } ]',
        '输入电阻： [ \\boxed{ R_i\\approx R_1\\parallel R_2\\parallel R_3 } ]',
        '输出电阻： [ \\boxed{ R_o\\approx R_8 } ]',
        '参考链接：[ 查看详情 ](https://example.com) 与引用 [1] 以及 `\\[keep\\]`',
        '```tex',
        '[ \\boxed{ keep_in_fence } ]',
        '```'
      ].join('\n')
      const out = normalizeDisplayMath(screenshotProse)
      expect(out).toContain('$$\nR_{i2}=R_6\\parallel R_7\\parallel r_{be}\n$$')
      expect(out).toContain('$$\n\\boxed{ A_u=\\frac{u_o}{u_i} =g_m\\frac{\\beta R_8}{r_{be}} \\left(R_4\\parallel R_6\\parallel R_7\\parallel r_{be}\\right) }\n$$')
      expect(out).toContain('$$\n\\boxed{ R_i\\approx R_1\\parallel R_2\\parallel R_3 }\n$$')
      expect(out).toContain('$$\n\\boxed{ R_o\\approx R_8 }\n$$')
      // Must NOT touch markdown link, citation, inline code, or fenced code block
      expect(out).toContain('[ 查看详情 ](https://example.com)')
      expect(out).toContain('[1]')
      expect(out).toContain('`\\[keep\\]`')
      expect(out).toContain('[ \\boxed{ keep_in_fence } ]')
      // Confirm KaTeX renders rescued formula cleanly
      const rendered = katex.renderToString(
        '\\boxed{ A_u=\\frac{u_o}{u_i} =g_m\\frac{\\beta R_8}{r_{be}} \\left(R_4\\parallel R_6\\parallel R_7\\parallel r_{be}\\right) }',
        { displayMode: true, strict: false, throwOnError: false }
      )
      expect(rendered).toContain('katex')
    })

    it('wraps bare top-level LaTeX environments into display math', () => {
      const md = '结果如下：\n\\begin{cases} x = 1 \\\\ y = 2 \\end{cases}\n完毕。'
      const out = normalizeDisplayMath(md)
      expect(out).toContain('$$\n\\begin{cases} x = 1 \\\\ y = 2 \\end{cases}\n$$')
    })

    it('renders inline KaTeX math inside DataTable, ComparePanel, Callout, Timeline, and FormulaBlock.note', () => {
      const { container } = render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(DataTable, {
            columns: ['参数 $R$', '表达式'],
            rows: [['输入电阻', '$R_i = R_1 \\parallel R_2$']]
          }),
          React.createElement(ComparePanel, {
            columns: [
              { title: '方案 A', summary: '增益 $A_u$', points: ['条件 $|AF| \\gg 1$'] },
              { title: '方案 B', summary: '电阻 $R_o$', points: ['约等于 $R_8$'] }
            ]
          }),
          React.createElement(Callout, { title: '提示', body: '忽略 $r_{ce}$ 影响' }),
          React.createElement(Timeline, {
            items: [{ title: '计算 $R_L\'$', description: '并联 $r_{be}$' }]
          }),
          React.createElement(FormulaBlock, {
            title: '闭环增益',
            latex: 'A_f = \\frac{A}{1+AF}',
            note: '深度负反馈满足 $|AF| \\ge 10$'
          })
        )
      )
      expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(10)
    })
  })

  describe('Standard circuit symbol library (44 kinds)', () => {
    it('keeps CIRCUIT_SYMBOL_KINDS and CIRCUIT_SYMBOL_META in sync with 44 symbols', () => {
      expect(CIRCUIT_SYMBOL_KINDS.length).toBe(44)
      expect(CIRCUIT_SYMBOL_META.length).toBe(44)
      const metaKinds = new Set(CIRCUIT_SYMBOL_META.map((m) => m.kind))
      for (const k of CIRCUIT_SYMBOL_KINDS) {
        expect(metaKinds.has(k)).toBe(true)
      }
    })

    it('compiles and renders complex multi-stage circuit with active devices, controlled sources & boxes', () => {
      const doc = `<CircuitDiagram
        title="两级共源-共射放大器小信号等效与原型元件测试"
        cols={12}
        rows={5}
        elements={[
          { kind: "box", from: [1, 0], to: [5, 4], label: "第一级 共源放大" },
          { kind: "box", from: [6, 0], to: [10, 4], label: "第二级 共射放大" },
          { kind: "vsource_ac", from: [0, 3], to: [0, 1], label: "u_i" },
          { kind: "nmos", at: [3, 2], label: "Q_1" },
          { kind: "npn", at: [8, 2], label: "Q_2" },
          { kind: "vccs", from: [4, 1], to: [4, 3], label: "g_m u_{gs}" },
          { kind: "cccs", from: [9, 1], to: [9, 3], label: "\\\\beta i_b" },
          { kind: "vcc", from: [3, 0] },
          { kind: "ground", from: [3, 4] },
          { kind: "wire", points: [[0, 1], [1, 1], [2, 2]], dashed: true },
          { kind: "diode", from: [5, 1], to: [6, 1], label: "D_1" },
          { kind: "zener", from: [5, 2], to: [6, 2] },
          { kind: "led", from: [5, 3], to: [6, 3] },
          { kind: "opamp", at: [11, 2], label: "U_1" },
          { kind: "gate_nand", at: [7, 0] }
        ]}
      />`
      const compiled = compileMdxDil(doc, { isStreaming: false })
      expect(compiled.hasBlockingErrors).toBe(false)
      expect(compiled.usedComponents).toContain('CircuitDiagram')

      const node = compiled.nodes.find((n) => n.kind === 'component' && n.name === 'CircuitDiagram')
      expect(node).toBeDefined()
      if (node && node.kind === 'component') {
        const { container } = render(
          React.createElement(CircuitDiagram, {
            title: String(node.props.title),
            cols: Number(node.props.cols),
            rows: Number(node.props.rows),
            elements: node.props.elements as Parameters<typeof CircuitDiagram>[0]['elements']
          })
        )
        const svg = container.querySelector('svg')
        expect(svg).not.toBeNull()
        expect(svg?.getAttribute('viewBox')).toBeTruthy()
      }
    })
  })

  describe('General standard library (BlockDiagram, SymbolTable, TruthTable)', () => {
    it('computes non-overlapping BlockDiagram layout with sum, gain, mcu, database, group & feedback', () => {
      expect(BLOCK_NODE_META.length).toBe(12)
      const nodes = [
        { id: 'in', label: '输入 R(s)', type: 'io' as const },
        { id: 'sum', label: 'Σ', type: 'sum' as const, signs: '+−' },
        { id: 'ctrl', label: '主控 MCU', type: 'mcu' as const },
        { id: 'amp', label: 'A(s)', type: 'gain' as const },
        { id: 'db', label: '参数库', type: 'database' as const },
        { id: 'out', label: '输出 Y(s)', type: 'io' as const }
      ]
      const edges = [
        { from: 'in', to: 'sum' },
        { from: 'sum', to: 'ctrl', label: 'e(t)' },
        { from: 'ctrl', to: 'amp' },
        { from: 'amp', to: 'out' },
        { from: 'ctrl', to: 'db', dashed: true },
        { from: 'out', to: 'sum', label: '反馈 F', feedback: true }
      ]
      const groups = [{ label: '前向通道', nodes: ['ctrl', 'amp'] }]

      const layout = computeBlockDiagramLayout(nodes, edges, 'LR', groups)
      expect(layout.groups).toHaveLength(1)
      expect(layout.edges).toHaveLength(6)
      // Verify zero node-to-node bounding box overlap
      for (let i = 0; i < layout.nodes.length; i++) {
        for (let j = i + 1; j < layout.nodes.length; j++) {
          const a = layout.nodes[i]
          const b = layout.nodes[j]
          const overlapX = Math.abs(a.cx - b.cx) < (a.width + b.width) / 2 - 1
          const overlapY = Math.abs(a.cy - b.cy) < (a.height + b.height) / 2 - 1
          expect(overlapX && overlapY).toBe(false)
        }
      }
      // Verify all nodes stay inside viewBox
      for (const n of layout.nodes) {
        expect(n.cx - n.width / 2).toBeGreaterThanOrEqual(0)
        expect(n.cy - n.height / 2).toBeGreaterThanOrEqual(0)
        expect(n.cx + n.width / 2).toBeLessThanOrEqual(layout.viewBoxWidth)
        expect(n.cy + n.height / 2).toBeLessThanOrEqual(layout.viewBoxHeight)
      }

      const { container } = render(
        React.createElement(BlockDiagram, { title: '闭环控制系统', nodes, edges, groups })
      )
      expect(container.querySelector('svg')).not.toBeNull()
    })

    it('compiles and renders SymbolTable preset and TruthTable', () => {
      expect(Object.keys(SYMBOL_TABLE_PRESETS)).toEqual([
        'circuit',
        'feedback',
        'greek',
        'math',
        'logic',
        'units'
      ])
      const stDoc = '<SymbolTable preset="circuit" columns={2} />'
      const stCompiled = compileMdxDil(stDoc, { isStreaming: false })
      expect(stCompiled.hasBlockingErrors).toBe(false)
      const { container: stC } = render(React.createElement(SymbolTable, { preset: 'circuit' }))
      expect(stC.querySelectorAll('svg').length).toBeGreaterThan(0)

      const ttDoc = '<TruthTable title="异或门真值表" inputs={["A","B"]} outputs={["Y"]} rows={[[0,0,0],[0,1,1],[1,0,1],[1,1,0]]} expression="Y = A \\\\oplus B" />'
      const ttCompiled = compileMdxDil(ttDoc, { isStreaming: false })
      expect(ttCompiled.hasBlockingErrors).toBe(false)
      const { container: ttC } = render(
        React.createElement(TruthTable, {
          title: '异或门真值表',
          inputs: ['A', 'B'],
          outputs: ['Y'],
          rows: [
            [0, 0, 0],
            [0, 1, 1],
            [1, 0, 1],
            [1, 1, 0]
          ],
          expression: 'Y = A \\oplus B'
        })
      )
      expect(ttC.querySelector('.katex')).not.toBeNull()
    })
  })

  describe('Expanded document parsing', () => {
    it('extracts XLSX workbook sheets as Markdown tables', async () => {
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet([
        ['器件', '阻值(Ω)'],
        ['R1', 1000],
        ['R2', 4700]
      ])
      XLSX.utils.book_append_sheet(wb, ws, 'BOM表')
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
      const att = await parseFileBuffer('bom.xlsx', '', buf)
      expect(att.kind).toBe('document')
      expect(att.pageCount).toBe(1)
      expect(att.extractedText).toContain('## 工作表：BOM表')
      expect(att.extractedText).toContain('| R1 | 1000 |')
    })

    it('extracts PPTX slides and speaker notes', async () => {
      const zip = new JSZip()
      zip.file(
        'ppt/slides/slide1.xml',
        '<p:sld xmlns:p="x" xmlns:a="y"><a:p><a:r><a:t>模电复习重点</a:t></a:r></a:p></p:sld>'
      )
      zip.file(
        'ppt/notesSlides/notesSlide1.xml',
        '<p:notes xmlns:p="x" xmlns:a="y"><a:p><a:r><a:t>强调虚短与虚断</a:t></a:r></a:p></p:notes>'
      )
      const buf = await zip.generateAsync({ type: 'nodebuffer' })
      const att = await parseFileBuffer('deck.pptx', '', buf)
      expect(att.pageCount).toBe(1)
      expect(att.extractedText).toContain('模电复习重点')
      expect(att.extractedText).toContain('强调虚短与虚断')
    })

    it('extracts ODT content.xml paragraphs', async () => {
      const zip = new JSZip()
      zip.file(
        'content.xml',
        '<office:document-content xmlns:office="x" xmlns:text="y"><office:body><text:h>实验标题</text:h><text:p>测试正文内容</text:p></office:body></office:document-content>'
      )
      const buf = await zip.generateAsync({ type: 'nodebuffer' })
      const att = await parseFileBuffer('lab.odt', '', buf)
      expect(att.extractedText).toContain('实验标题')
      expect(att.extractedText).toContain('测试正文内容')
    })

    it('extracts EPUB chapters following OPF spine order', async () => {
      const zip = new JSZip()
      zip.file(
        'META-INF/container.xml',
        '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>'
      )
      zip.file(
        'OEBPS/content.opf',
        '<package><manifest><item id="c1" href="ch1.xhtml"/></manifest><spine><itemref idref="c1"/></spine></package>'
      )
      zip.file(
        'OEBPS/ch1.xhtml',
        '<html><body><h1>第一章 放大电路</h1><p>深度负反馈概念。</p></body></html>'
      )
      const buf = await zip.generateAsync({ type: 'nodebuffer' })
      const att = await parseFileBuffer('book.epub', '', buf)
      expect(att.pageCount).toBe(1)
      expect(att.extractedText).toContain('第一章 放大电路')
      expect(att.extractedText).toContain('深度负反馈概念。')
    })

    it('extracts RTF text while skipping font/color tables', () => {
      const rtf = '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}{\\colortbl;\\red0\\green0\\blue0;}Hello \\u20013?\\u25991?\\par World!}'
      const txt = extractRtfText(rtf)
      expect(txt).toContain('Hello 中文')
      expect(txt).toContain('World!')
      expect(txt).not.toContain('Arial')
    })

    it('extracts Jupyter notebook (.ipynb), LaTeX (.tex), MATLAB (.m), and SVG text', async () => {
      const ipynb = JSON.stringify({
        cells: [
          { cell_type: 'markdown', source: ['# RC 仿真'] },
          {
            cell_type: 'code',
            source: ['print(1 + 2)'],
            outputs: [{ output_type: 'stream', text: ['3\n'] }]
          }
        ]
      })
      const nbAtt = await parseFileBuffer('sim.ipynb', '', Buffer.from(ipynb, 'utf-8'))
      expect(nbAtt.extractedText).toContain('# RC 仿真')
      expect(nbAtt.extractedText).toContain('print(1 + 2)')
      expect(nbAtt.extractedText).toContain('3')

      const texAtt = await parseFileBuffer('paper.tex', '', Buffer.from('\\section{Intro}', 'utf-8'))
      expect(texAtt.extractedText).toContain('\\section{Intro}')
      const mAtt = await parseFileBuffer('filter.m', '', Buffer.from('fc = 1/(2*pi*R*C);', 'utf-8'))
      expect(mAtt.extractedText).toContain('fc = 1/(2*pi*R*C);')
      const svgAtt = await parseFileBuffer('pic.svg', '', Buffer.from('<svg></svg>', 'utf-8'))
      expect(svgAtt.extractedText).toContain('<svg></svg>')
    })
  })

  describe('Tray settings default', () => {
    it('defaults closeToTray to false for non-surprising first-run behavior', () => {
      expect(DEFAULT_SETTINGS.closeToTray).toBe(false)
    })
  })
})
