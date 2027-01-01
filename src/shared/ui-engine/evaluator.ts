import type { ValidationDiagnostic } from '@shared/types'
import type { AstNode, CompiledDocument } from './streamingCompiler'

export interface EvaluationResult {
  score: number
  checks: {
    parseOk: boolean
    rootRendered: boolean
    referencesResolved: boolean
    layoutCompliant: boolean
    visualSafety: boolean
  }
  summary: string
}

const TSPAN_X_SUBSCRIPT_RE = /<tspan\b[^>]*\bx\s*=\s*["'][^"']*["'][^>]*>[\s\S]{1,6}<\/tspan>/i

/**
 * Static semantic checker inspired by open-intelligent-ui's `checkMarkup`:
 * inspects compiled AST references without executing model JS or mounting DOM.
 */
export function checkCompiledSemantics(
  compiled: Pick<CompiledDocument, 'nodes' | 'initialState' | 'computedCode' | 'isStreaming'>
): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const declaredStateKeys = new Set(Object.keys(compiled.initialState || {}))

  const walk = (nodes: AstNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'html-sandbox' || node.kind === 'svg-sandbox') {
        if (TSPAN_X_SUBSCRIPT_RE.test(node.code)) {
          diagnostics.push({
            code: 'SEMANTIC_REF_ERROR',
            severity: 'warning',
            component: node.kind === 'svg-sandbox' ? 'SvgView' : 'HtmlView',
            message: '检测到下标 <tspan> 含绝对 x 属性，可能导致文字重叠（渲染器已自动清理）'
          })
        }
        continue
      }

      if (node.kind !== 'component') continue
      const p = node.props

      if (
        (node.name === 'Slider' || node.name === 'Toggle' || node.name === 'SegmentedControl') &&
        typeof p.stateKey === 'string' &&
        !declaredStateKeys.has(p.stateKey)
      ) {
        diagnostics.push({
          code: 'SEMANTIC_REF_ERROR',
          severity: 'warning',
          component: node.name,
          prop: 'stateKey',
          message: `<${node.name}> 引用的状态键 "${p.stateKey}" 未在 {@state} 中声明`
        })
      }

      if (node.name === 'Flowchart' || node.name === 'BlockDiagram') {
        const nodeList = Array.isArray(p.nodes) ? (p.nodes as Array<{ id?: string }>) : []
        const edgeList = Array.isArray(p.edges)
          ? (p.edges as Array<{ from?: string; to?: string }>)
          : []
        const ids = new Set(nodeList.map((n) => n.id).filter((id): id is string => Boolean(id)))
        for (const edge of edgeList) {
          if (edge.from && !ids.has(edge.from)) {
            diagnostics.push({
              code: 'SEMANTIC_REF_ERROR',
              severity: 'error',
              component: node.name,
              prop: 'edges',
              message: `<${node.name}> 连线起点 "${edge.from}" 不在 nodes 列表中`
            })
          }
          if (edge.to && !ids.has(edge.to)) {
            diagnostics.push({
              code: 'SEMANTIC_REF_ERROR',
              severity: 'error',
              component: node.name,
              prop: 'edges',
              message: `<${node.name}> 连线终点 "${edge.to}" 不在 nodes 列表中`
            })
          }
        }
      }

      if (node.name === 'Quiz') {
        const options = Array.isArray(p.options) ? p.options : []
        const answerIndex = Number(p.answerIndex)
        if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) {
          diagnostics.push({
            code: 'SEMANTIC_REF_ERROR',
            severity: 'error',
            component: 'Quiz',
            prop: 'answerIndex',
            message: `<Quiz> answerIndex (${String(p.answerIndex)}) 超出 options 范围 (0..${Math.max(0, options.length - 1)})`
          })
        }
      }

      if (node.name === 'WaveformChart') {
        const domain = Array.isArray(p.xDomain) ? (p.xDomain as number[]) : []
        const xScale = p.xScale === 'log' ? 'log' : 'linear'
        if (domain.length === 2 && Number.isFinite(domain[0]) && Number.isFinite(domain[1])) {
          if (domain[1] <= domain[0]) {
            diagnostics.push({
              code: 'SEMANTIC_REF_ERROR',
              severity: 'error',
              component: 'WaveformChart',
              prop: 'xDomain',
              message: `<WaveformChart> xDomain [${domain[0]}, ${domain[1]}] 必须满足最大值大于最小值`
            })
          } else if (xScale === 'log' && domain[0] <= 0) {
            diagnostics.push({
              code: 'SEMANTIC_REF_ERROR',
              severity: 'error',
              component: 'WaveformChart',
              prop: 'xDomain',
              message: `<WaveformChart> 对数坐标 (xScale="log") 的 xDomain 下界 (${domain[0]}) 必须大于 0`
            })
          }
        }
      }

      if (node.children && node.children.length > 0) {
        walk(node.children)
      }
    }
  }

  walk(compiled.nodes)
  return diagnostics
}

/**
 * 5-dimension reliability score inspired by `thesysdev/generative-ui-bench`
 * (parseOk, rootRendered, referencesResolved, layoutCompliant, visualSafety).
 */
export function evaluateCompiledDocument(compiled: CompiledDocument): EvaluationResult {
  const diags = compiled.diagnostics || []
  const parseErrors = diags.filter((d) => d.code === 'PARSE_ERROR' && d.severity === 'error').length
  const schemaErrors = diags.filter((d) => d.code === 'INVALID_PROP' && d.severity === 'error').length
  const unknownComponents = diags.filter((d) => d.code === 'UNKNOWN_COMPONENT').length
  const refErrors = diags.filter((d) => d.code === 'SEMANTIC_REF_ERROR' && d.severity === 'error').length
  const refWarnings = diags.filter((d) => d.code === 'SEMANTIC_REF_ERROR' && d.severity === 'warning').length
  const strippedLayout = diags.filter((d) => d.code === 'STRIPPED_FORBIDDEN_PROP').length
  const autoClosedWarn = diags.filter((d) => d.code === 'AUTO_CLOSED_TAG' && d.severity !== 'info').length

  const parseOk = parseErrors === 0 && schemaErrors === 0 && unknownComponents === 0
  const rootRendered = compiled.nodes.some((n) => n.kind !== 'streaming-skeleton')
  const referencesResolved = refErrors === 0
  const layoutCompliant = strippedLayout === 0
  const visualSafety = autoClosedWarn === 0 && refWarnings === 0

  let score = 0
  if (parseOk) score += 20
  else score += Math.max(0, 20 - (parseErrors + schemaErrors + unknownComponents) * 8)

  if (rootRendered) score += 20

  if (referencesResolved) score += 20
  else score += Math.max(0, 20 - refErrors * 10)

  if (layoutCompliant) score += 20
  else score += Math.max(0, 20 - strippedLayout * 5)

  if (visualSafety) score += 20
  else score += Math.max(4, 20 - (autoClosedWarn + refWarnings) * 4)

  score = Math.max(0, Math.min(100, Math.round(score)))

  const failed: string[] = []
  if (!parseOk) failed.push('解析')
  if (!rootRendered) failed.push('渲染')
  if (!referencesResolved) failed.push('引用')
  if (!layoutCompliant) failed.push('布局')
  if (!visualSafety) failed.push('视觉安全')

  const summary =
    failed.length === 0 ? '5 项可靠性检查全部通过' : `需关注：${failed.join('、')}`

  return {
    score,
    checks: { parseOk, rootRendered, referencesResolved, layoutCompliant, visualSafety },
    summary
  }
}
