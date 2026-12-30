import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { compileMdxDil, parseSafeLiteral } from '../src/shared/ui-engine/streamingCompiler'
import { normalizeDisplayMath, normalizeLatex } from '../src/renderer/src/components/catalog/RichBlocks'
import { buildSandboxSrcDoc, repairIncompleteSvgMarkup } from '../src/renderer/src/components/catalog/SandboxView'
import {
  buildDeepSeekSearchUrl,
  parseDeepSeekSearchResponse,
  parseSerperImagesResponse,
  rankAndFilterImageCandidates,
  searchImagesForQuery
} from '../src/main/imageSearch/imageSearchService'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ds-img-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  }
})

describe('V1.2.0 features', () => {
  describe('LaTeX backslash preservation & normalization', () => {
    it('preserves LaTeX commands inside FormulaBlock quoted attributes', () => {
      const doc = [
        '<FormulaBlock title="电压放大倍数" latex="\\dot A_u=\\frac{\\dot U_o}{\\dot U_i}=\\frac{\\beta R_8}{r_{be}}\\,g_m\\left(R_4 \\parallel R_6\\right)" />',
        '<FormulaBlock title="输出电阻" latex="R_o = R_8 \\quad (\\text{忽略 } r_{ce})" />'
      ].join('\n')

      const compiled = compileMdxDil(doc, { isStreaming: false })
      expect(compiled.hasBlockingErrors).toBe(false)
      const formulas = compiled.nodes.filter((n) => n.kind === 'component' && n.name === 'FormulaBlock')
      expect(formulas).toHaveLength(2)
      if (formulas[0].kind === 'component') {
        expect(formulas[0].props.latex).toBe(
          '\\dot A_u=\\frac{\\dot U_o}{\\dot U_i}=\\frac{\\beta R_8}{r_{be}}\\,g_m\\left(R_4 \\parallel R_6\\right)'
        )
      }
      if (formulas[1].kind === 'component') {
        expect(formulas[1].props.latex).toBe('R_o = R_8 \\quad (\\text{忽略 } r_{ce})')
      }
    })

    it('collapses double-escaped LaTeX commands while keeping matrix row breaks', () => {
      const doc = `<FormulaBlock latex="\\\\frac{1}{2} \\\\ \\\\beta" />`
      const compiled = compileMdxDil(doc, { isStreaming: false })
      const f = compiled.nodes.find((n) => n.kind === 'component' && n.name === 'FormulaBlock')
      expect(f).toBeDefined()
      if (f && f.kind === 'component') {
        expect(f.props.latex).toBe('\\frac{1}{2} \\\\ \\beta')
      }
    })

    it('preserves LaTeX backslashes inside parseSafeLiteral objects', () => {
      const parsed = parseSafeLiteral('{ formula: "\\frac{1}{F} \\neq \\theta \\text{ ok}" }')
      expect(parsed.ok).toBe(true)
      if (parsed.ok) {
        expect((parsed.value as { formula: string }).formula).toBe('\\frac{1}{F} \\neq \\theta \\text{ ok}')
      }
    })

    it('normalizes outer delimiters and double escapes in normalizeLatex', () => {
      expect(normalizeLatex('$$\\frac{a}{b}$$')).toBe('\\frac{a}{b}')
      expect(normalizeLatex('\\[R_o = R_8\\]')).toBe('R_o = R_8')
      expect(normalizeLatex('\\\\dot U_o = \\\\beta I_b')).toBe('\\dot U_o = \\beta I_b')
    })

    it('converts \\[...\\] and \\(...\\) in markdown while skipping fenced code blocks', () => {
      const md = [
        '公式 \\[A_f = \\frac{A}{1+AF}\\] 与行内 \\(R_i\\)',
        '```tex',
        '\\[keep_me\\]',
        '```'
      ].join('\n')
      const out = normalizeDisplayMath(md)
      expect(out).toContain('$$\nA_f = \\frac{A}{1+AF}\n$$')
      expect(out).toContain('$R_i$')
      expect(out).toContain('\\[keep_me\\]')
    })

    it('escapes raw pipes inside inline math on GFM table rows', () => {
      const row = '| $f \\ll f_c$ | 电容开路 | $|H| \\approx 1$ | $0^\\circ$ |'
      const out = normalizeDisplayMath(row)
      expect(out).toContain('$\\vert H\\vert  \\approx 1$')
      expect(out.startsWith('| ')).toBe(true)
      expect(out.endsWith(' |')).toBe(true)
    })
  })

  describe('SVG truncation detection & repair', () => {
    it('flags truncated SvgView as blocking error when stream finished', () => {
      const broken = '<SvgView title="未闭合" height={240}><svg viewBox="0 0 400 200"><rect x="10" y="10" width="40" height="20"'
      const compiled = compileMdxDil(broken, { isStreaming: false })
      expect(compiled.hasBlockingErrors).toBe(true)
      expect(compiled.diagnostics.some((d) => d.code === 'PARSE_ERROR' && d.severity === 'error')).toBe(true)
    })

    it('repairs dangling tag and missing </svg> cleanly', () => {
      const half = '<svg viewBox="0 0 400 200"><line x1="0" y1="0" x2="100" y2="100"/><rect x="10" y="20'
      const fixed = repairIncompleteSvgMarkup(half)
      expect(fixed).toBe('<svg viewBox="0 0 400 200"><line x1="0" y1="0" x2="100" y2="100"/>\n</svg>')
    })

    it('generates syntactically valid inline scripts inside buildSandboxSrcDoc', () => {
      const html = buildSandboxSrcDoc('svg', '<svg viewBox="0 0 100 100"><text x="10" y="20" fill="#111827">R</text></svg>', true)
      const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/gi)).map((m) => m[1])
      expect(scripts.length).toBeGreaterThanOrEqual(2)
      expect(html).toContain('data-dark-adapted')
      for (const s of scripts) {
        expect(() => new Function(s)).not.toThrow()
      }
    })
  })

  describe('SearchImage schema & imageSearchService', () => {
    it('validates SearchImage intent without accepting model-supplied URLs', () => {
      const doc = '<SearchImage query="运放 四种负反馈组态 电路图" caption="重点对比电压并联与电流并联" url="https://evil.example/fake.png" />'
      const compiled = compileMdxDil(doc, { isStreaming: false })
      expect(compiled.hasBlockingErrors).toBe(false)
      expect(compiled.usedComponents).toContain('SearchImage')
      const node = compiled.nodes.find((n) => n.kind === 'component' && n.name === 'SearchImage')
      expect(node).toBeDefined()
      if (node && node.kind === 'component') {
        expect(node.props.query).toBe('运放 四种负反馈组态 电路图')
        expect(node.props.url).toBeUndefined()
      }
    })

    it('builds DeepSeek search URL cleanly whether baseUrl ends with /v1 or not', () => {
      expect(buildDeepSeekSearchUrl('https://api.deepseek.com')).toBe('https://api.deepseek.com/v1/tools/search')
      expect(buildDeepSeekSearchUrl('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1/tools/search')
    })

    it('parses, filters <400px/svg, and prioritizes Chinese tech domains', () => {
      const dsCandidates = parseDeepSeekSearchResponse({
        results: [
          {
            title: '小图',
            url: 'https://random.example/a',
            site_name: 'Random',
            rerank_score: 2.5,
            image: { url: 'https://cdn.example/small.png', width: 200, height: 150 }
          },
          {
            title: 'SVG图标',
            url: 'https://random.example/b',
            site_name: 'Random',
            rerank_score: 2.9,
            image: { url: 'https://cdn.example/icon.svg' }
          },
          {
            title: '一般来源电路图',
            url: 'https://other.example/c',
            site_name: 'Other',
            rerank_score: 1.6,
            image: { url: 'https://other.example/c.png', width: 800, height: 600 }
          },
          {
            title: '四种负反馈组态经典图',
            url: 'https://blog.csdn.net/demo/article/1',
            site_name: 'CSDN博客',
            rerank_score: 1.5,
            image: { url: 'https://img.csdn.net/fb.png', width: 720, height: 480 }
          }
        ]
      })
      const ranked = rankAndFilterImageCandidates(dsCandidates)
      expect(ranked).toHaveLength(2)
      expect(ranked[0].siteName).toBe('CSDN博客')
      expect(ranked[1].siteName).toBe('Other')
    })

    it('parses Serper images response cleanly', () => {
      const parsed = parseSerperImagesResponse({
        images: [
          {
            title: '运放负反馈',
            link: 'https://zhuanlan.zhihu.com/p/123',
            source: '知乎',
            thumbnailUrl: 'https://thumb.example/t.jpg',
            imageUrl: 'https://img.example/full.jpg',
            imageWidth: 900,
            imageHeight: 500
          }
        ]
      })
      expect(parsed).toHaveLength(1)
      expect(parsed[0].siteName).toBe('知乎')
      expect(parsed[0].proxyUrl).toBe('https://thumb.example/t.jpg')
    })

    it('falls back from DeepSeek Search to Serper and serves subsequent hits from cache', async () => {
      const cacheDir = makeTempDir()
      const mockFetch = vi.fn(async (url: string) => {
        if (url.includes('/tools/search')) {
          return new Response('err', { status: 500 })
        }
        if (url.includes('serper.dev')) {
          return new Response(
            JSON.stringify({
              images: [
                {
                  title: '四种负反馈电路图',
                  link: 'https://blog.csdn.net/a/1',
                  source: 'CSDN博客',
                  imageUrl: 'https://img.example/fb4.png',
                  imageWidth: 800,
                  imageHeight: 600
                }
              ]
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        // Thumbnail download returns tiny valid PNG payload (>1024 bytes)
        const fakePng = Buffer.alloc(1500, 0x42)
        return new Response(fakePng, { status: 200, headers: { 'Content-Type': 'image/png' } })
      })

      const first = await searchImagesForQuery({
        query: '运放 四种负反馈组态',
        enabled: true,
        provider: 'auto',
        deepSeekApiKey: 'sk-dummy',
        serperApiKey: 'sp-dummy',
        cacheDir,
        fetchImpl: mockFetch as unknown as typeof fetch
      })
      expect(first.providerUsed).toBe('serper')
      expect(first.candidates).toHaveLength(1)
      expect(first.candidates[0].cachedUrl).toMatch(/^app-cache:\/\/image\/[a-f0-9]{16}\.png$/)

      const second = await searchImagesForQuery({
        query: '运放 四种负反馈组态',
        enabled: true,
        provider: 'auto',
        deepSeekApiKey: 'sk-dummy',
        serperApiKey: 'sp-dummy',
        cacheDir,
        fetchImpl: mockFetch as unknown as typeof fetch
      })
      expect(second.providerUsed).toBe('cache')
      expect(second.candidates[0].cachedUrl).toBe(first.candidates[0].cachedUrl)
      // No additional network calls on cache hit (1 DS + 1 Serper + 1 download = 3)
      expect(mockFetch).toHaveBeenCalledTimes(3)
    })

    it('gracefully returns empty candidates when offline', async () => {
      const cacheDir = makeTempDir()
      const mockFetch = vi.fn(async () => {
        throw new Error('ENETUNREACH')
      })
      const res = await searchImagesForQuery({
        query: '测试离线',
        enabled: true,
        provider: 'auto',
        deepSeekApiKey: 'sk-dummy',
        cacheDir,
        fetchImpl: mockFetch as unknown as typeof fetch
      })
      expect(res.ok).toBe(true)
      expect(res.candidates).toEqual([])
    })
  })
})
