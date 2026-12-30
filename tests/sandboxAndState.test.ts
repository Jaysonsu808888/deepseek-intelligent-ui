import { describe, expect, it } from 'vitest'
import { mergeStreamingState } from '@renderer/engine/stateStore'
import { buildViewStateContext } from '@shared/ui-engine/prompts'
import { handleSandboxRequest } from '@renderer/engine/sandboxWorker'

describe('QuickJS WASM sandbox & state preservation', () => {
  it('computes RC low-pass cutoff frequency accurately inside QuickJS', async () => {
    const res = await handleSandboxRequest({
      id: 1,
      type: 'evalComputed',
      state: { R: 1000, C_nF: 100 },
      code: `
        const C = C_nF * 1e-9;
        const fc = 1 / (2 * Math.PI * R * C);
        return { fc };
      `
    })
    expect(res.ok).toBe(true)
    const data = res.data as { fc: number }
    expect(data.fc).toBeCloseTo(1591.549, 2)
  })

  it('samples log-scaled Bode waveform points cleanly', async () => {
    const res = await handleSandboxRequest({
      id: 2,
      type: 'evalWaveform',
      state: { R: 1000, C_nF: 100 },
      computed: { fc: 1591.549 },
      xDomain: [20, 100000],
      xScale: 'log',
      samples: 50,
      series: [{ expr: '20 * Math.log10(1 / Math.sqrt(1 + Math.pow(x / fc, 2)))' }],
      markers: [{ xExpr: 'fc' }]
    })
    expect(res.ok).toBe(true)
    const out = res.data as { xs: number[]; seriesYs: Array<Array<number | null>>; markerXs: Array<number | null> }
    expect(out.xs.length).toBe(50)
    expect(out.seriesYs[0][0]!).toBeGreaterThan(-0.1) // Low frequency near 0 dB
    expect(out.seriesYs[0][49]!).toBeLessThan(-35) // High frequency strongly attenuated
    expect(out.markerXs[0]!).toBeCloseTo(1591.549, 2)
  })

  it('terminates infinite loops via QuickJS interrupt handler', async () => {
    const res = await handleSandboxRequest({
      id: 3,
      type: 'evalComputed',
      state: {},
      code: 'while (true) {}'
    })
    expect(res.ok).toBe(false)
    expect(res.error).toBeTruthy()
  })

  it('preserves dirtyKeys during streaming state updates and serializes view_state', () => {
    const dirty = new Set(['R'])
    const merged = mergeStreamingState(
      { R: 4700, C_nF: 100 },
      { R: 1000, C_nF: 220, f_test: 500 },
      dirty
    )
    expect(merged).toEqual({ R: 4700, C_nF: 220, f_test: 500 })

    const summary = buildViewStateContext({ R: 4700, C_nF: 100 }, { fc: 338.6275 })
    expect(summary).toContain('R=4700')
    expect(summary).toContain('fc=338.6275')
    expect(summary).toContain('view_state')
  })
})
