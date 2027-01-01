import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { newQuickJSWASMModuleFromVariant, type QuickJSWASMModule } from 'quickjs-emscripten-core'

let quickjsPromise: Promise<QuickJSWASMModule> | null = null

async function getQuickJs(): Promise<QuickJSWASMModule> {
  if (!quickjsPromise) {
    quickjsPromise = newQuickJSWASMModuleFromVariant(variant)
  }
  return quickjsPromise
}

export interface EvalComputedRequest {
  id: number
  type: 'evalComputed'
  code: string
  state: Record<string, unknown>
}

export interface EvalExpressionsRequest {
  id: number
  type: 'evalExpressions'
  expressions: string[]
  state: Record<string, unknown>
  computed: Record<string, unknown>
}

export interface WarmupRequest {
  id: number
  type: 'warmup'
}

export interface EvalWaveformRequest {
  id: number
  type: 'evalWaveform'
  series: Array<{ expr: string }>
  markers: Array<{ xExpr: string }>
  annotations?: Array<{ xExpr: string; yExpr?: string; seriesIndex?: number }>
  state: Record<string, unknown>
  computed: Record<string, unknown>
  xDomain: [number, number]
  xScale: 'linear' | 'log'
  samples: number
}

export type WorkerRequest =
  | WarmupRequest
  | EvalComputedRequest
  | EvalExpressionsRequest
  | EvalWaveformRequest

export interface WorkerResponse {
  id: number
  ok: boolean
  data?: unknown
  error?: string
}

const TIMEOUT_MS = 50
const MEMORY_LIMIT_BYTES = 16 * 1024 * 1024

function runInQuickJs(qjs: QuickJSWASMModule, script: string): unknown {
  const runtime = qjs.newRuntime()
  runtime.setMemoryLimit(MEMORY_LIMIT_BYTES)
  const startedAt = Date.now()
  runtime.setInterruptHandler(() => Date.now() - startedAt > TIMEOUT_MS)
  const ctx = runtime.newContext()
  try {
    const result = ctx.evalCode(script, 'dil-sandbox.js')
    if (result.error) {
      const errVal = ctx.dump(result.error)
      result.error.dispose()
      const msg =
        errVal && typeof errVal === 'object' && 'message' in errVal
          ? String((errVal as { message?: string }).message)
          : String(errVal)
      throw new Error(msg)
    }
    const dumped = ctx.dump(result.value)
    result.value.dispose()
    return dumped
  } finally {
    ctx.dispose()
    runtime.dispose()
  }
}

function buildBindingsPrelude(state: Record<string, unknown>, computed?: Record<string, unknown>): string {
  const stateJson = JSON.stringify(state ?? {})
  const computedJson = JSON.stringify(computed ?? {})
  const lines: string[] = [
    `const __state = ${stateJson};`,
    `const __computed = ${computedJson};`,
    `const state = __state;`,
    `const computed = __computed;`
  ]
  const seen = new Set(['state', 'computed', '__state', '__computed', 'Math', 'Number', 'String', 'Boolean', 'Array', 'Object', 'JSON', 'x', 'pi'])
  const bindKeys = (obj: Record<string, unknown>, ref: string) => {
    for (const key of Object.keys(obj)) {
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && !seen.has(key)) {
        seen.add(key)
        lines.push(`const ${key} = ${ref}[${JSON.stringify(key)}];`)
      }
    }
  }
  if (computed) bindKeys(computed, '__computed')
  bindKeys(state, '__state')
  return lines.join('\n')
}

export async function handleSandboxRequest(req: WorkerRequest): Promise<WorkerResponse> {
  try {
    const qjs = await getQuickJs()

    if (req.type === 'warmup') {
      return { id: req.id, ok: true, data: true }
    }

    if (req.type === 'evalComputed') {
      if (!req.code.trim()) {
        return { id: req.id, ok: true, data: {} }
      }
      const script = `(function() {
        ${buildBindingsPrelude(req.state)}
        const __out = (function() {
          ${req.code}
        })();
        return (__out && typeof __out === 'object') ? JSON.stringify(__out) : '{}';
      })();`
      const rawJson = runInQuickJs(qjs, script)
      const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : {}
      return { id: req.id, ok: true, data: parsed }
    }

    if (req.type === 'evalExpressions') {
      const exprsJson = JSON.stringify(req.expressions)
      const script = `(function() {
        ${buildBindingsPrelude(req.state, req.computed)}
        const __list = ${exprsJson};
        const __res = [];
        for (let i = 0; i < __list.length; i++) {
          try {
            __res.push(eval('(' + __list[i] + ')'));
          } catch (e) {
            __res.push(null);
          }
        }
        return JSON.stringify(__res);
      })();`
      const rawJson = runInQuickJs(qjs, script)
      return { id: req.id, ok: true, data: typeof rawJson === 'string' ? JSON.parse(rawJson) : [] }
    }

    if (req.type === 'evalWaveform') {
      const [xMin, xMax] = req.xDomain
      const samples = Math.max(40, Math.min(400, req.samples || 160))
      const xs: number[] = []
      if (req.xScale === 'log' && xMin > 0 && xMax > xMin) {
        const logMin = Math.log10(xMin)
        const logMax = Math.log10(xMax)
        for (let i = 0; i < samples; i++) {
          xs.push(Math.pow(10, logMin + ((logMax - logMin) * i) / (samples - 1)))
        }
      } else {
        for (let i = 0; i < samples; i++) {
          xs.push(xMin + ((xMax - xMin) * i) / (samples - 1))
        }
      }
      const script = `(function() {
        ${buildBindingsPrelude(req.state, req.computed)}
        const __xs = ${JSON.stringify(xs)};
        const __seriesExprs = ${JSON.stringify(req.series.map((s) => s.expr))};
        const __markerExprs = ${JSON.stringify(req.markers.map((m) => m.xExpr))};
        const __annotations = ${JSON.stringify(req.annotations || [])};
        const __points = __seriesExprs.map(function(expr) {
          const ys = [];
          for (let i = 0; i < __xs.length; i++) {
            const x = __xs[i];
            try {
              const y = eval('(' + expr + ')');
              ys.push(typeof y === 'number' && isFinite(y) ? y : null);
            } catch (e) {
              ys.push(null);
            }
          }
          return ys;
        });
        const __markers = __markerExprs.map(function(expr) {
          try {
            const v = eval('(' + expr + ')');
            return typeof v === 'number' && isFinite(v) ? v : null;
          } catch (e) {
            return null;
          }
        });
        const __annotationPoints = __annotations.map(function(ann) {
          try {
            const ax = eval('(' + ann.xExpr + ')');
            if (typeof ax !== 'number' || !isFinite(ax)) return null;
            const x = ax;
            const expr = ann.yExpr ? ann.yExpr : __seriesExprs[ann.seriesIndex || 0];
            if (!expr) return null;
            const ay = eval('(' + expr + ')');
            if (typeof ay !== 'number' || !isFinite(ay)) return null;
            return { x: ax, y: ay };
          } catch (e) {
            return null;
          }
        });
        return JSON.stringify({ xs: __xs, seriesYs: __points, markerXs: __markers, annotationPoints: __annotationPoints });
      })();`
      const rawJson = runInQuickJs(qjs, script)
      return { id: req.id, ok: true, data: typeof rawJson === 'string' ? JSON.parse(rawJson) : null }
    }

    return { id: (req as WorkerRequest).id, ok: false, error: 'Unknown worker request type' }
  } catch (err) {
    return {
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

// Worker message listener (only active inside Web Worker context)
if (typeof self !== 'undefined' && typeof (self as unknown as { document?: unknown }).document === 'undefined') {
  self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
    void handleSandboxRequest(event.data).then((response) => {
      ;(self as unknown as DedicatedWorkerGlobalScope).postMessage(response)
    })
  })
}
