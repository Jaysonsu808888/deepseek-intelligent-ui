import type { WorkerRequest, WorkerResponse } from './sandboxWorker'

interface PendingCall {
  resolve: (val: unknown) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

class QuickJsSandboxClient {
  private worker: Worker | null = null
  private nextId = 1
  private pending = new Map<number, PendingCall>()
  private warmedUp = false

  warmup(): void {
    if (this.warmedUp) return
    this.warmedUp = true
    try {
      void this.call({ type: 'warmup' } as Omit<WorkerRequest, 'id'>, 5000).catch(() => undefined)
    } catch {
      // Non-fatal in environments without Worker support
    }
  }

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./sandboxWorker.ts', import.meta.url), {
        type: 'module'
      })
      this.worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
        const res = event.data
        const call = this.pending.get(res.id)
        if (!call) return
        clearTimeout(call.timer)
        this.pending.delete(res.id)
        if (res.ok) call.resolve(res.data)
        else call.reject(new Error(res.error || '沙箱执行失败'))
      })
      this.worker.addEventListener('error', (err) => {
        const error = new Error(err.message || 'QuickJS Worker 异常')
        for (const call of this.pending.values()) {
          clearTimeout(call.timer)
          call.reject(error)
        }
        this.pending.clear()
        this.worker?.terminate()
        this.worker = null
      })
    }
    return this.worker
  }

  private call(payload: Omit<WorkerRequest, 'id'>, timeoutMs = 2000): Promise<unknown> {
    const id = this.nextId++
    const worker = this.ensureWorker()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        // Terminate wedged worker if timeout occurs
        this.worker?.terminate()
        this.worker = null
        reject(new Error('沙箱计算超时'))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      worker.postMessage({ ...payload, id } as WorkerRequest)
    })
  }

  async evalComputed(code: string, state: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!code.trim()) return {}
    const res = await this.call({ type: 'evalComputed', code, state } as Omit<WorkerRequest, 'id'>)
    return (res && typeof res === 'object' ? res : {}) as Record<string, unknown>
  }

  async evalExpressions(
    expressions: string[],
    state: Record<string, unknown>,
    computed: Record<string, unknown>
  ): Promise<unknown[]> {
    if (expressions.length === 0) return []
    const res = await this.call({
      type: 'evalExpressions',
      expressions,
      state,
      computed
    } as Omit<WorkerRequest, 'id'>)
    return Array.isArray(res) ? res : []
  }

  async evalWaveform(params: {
    series: Array<{ expr: string }>
    markers: Array<{ xExpr: string }>
    annotations?: Array<{ xExpr: string; yExpr?: string; seriesIndex?: number }>
    state: Record<string, unknown>
    computed: Record<string, unknown>
    xDomain: [number, number]
    xScale: 'linear' | 'log'
    samples: number
  }): Promise<{
    xs: number[]
    seriesYs: Array<Array<number | null>>
    markerXs: Array<number | null>
    annotationPoints?: Array<{ x: number; y: number } | null>
  }> {
    const res = await this.call({
      type: 'evalWaveform',
      ...params
    } as Omit<WorkerRequest, 'id'>)
    return (
      (res as {
        xs: number[]
        seriesYs: Array<Array<number | null>>
        markerXs: Array<number | null>
        annotationPoints?: Array<{ x: number; y: number } | null>
      }) ?? {
        xs: [],
        seriesYs: [],
        markerXs: [],
        annotationPoints: []
      }
    )
  }
}

export const sandboxClient = new QuickJsSandboxClient()
