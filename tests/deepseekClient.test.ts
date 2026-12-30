import { describe, expect, it, vi } from 'vitest'
import { fetchDeepSeekBalance, parseSseBuffer, streamDeepSeekChat } from '../src/main/deepseek/client'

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

describe('DeepSeek API client', () => {
  it('splits SSE reasoning_content and content cleanly across chunks', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(
      makeSseResponse([
        'data: {"choices":[{"delta":{"reasoning_content":"先分析"}}]}\n\n',
        'data: {"choices":[{"delta":{"reasoning_content":"拓扑。"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"答案"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"正文"}}]}\n\n',
        'data: [DONE]\n\n'
      ])
    )
    let reasoning = ''
    let content = ''
    const res = await streamDeepSeekChat({
      apiKey: 'sk-test-key-1234',
      model: 'deepseek-flash',
      reasoningEffort: 'high',
      messages: [{ role: 'user', content: 'hi' }],
      fetchImpl: mockFetch as unknown as typeof fetch,
      onReasoningDelta: (d) => (reasoning += d),
      onContentDelta: (d) => (content += d)
    })
    expect(reasoning).toBe('先分析拓扑。')
    expect(content).toBe('答案正文')
    expect(res.attemptCount).toBe(1)

    const sentBody = JSON.parse((mockFetch.mock.calls[0][1] as RequestInit).body as string)
    expect(sentBody.thinking).toEqual({ type: 'enabled' })
    expect(sentBody.reasoning_effort).toBe('high')
  })

  it('auto-retries when DeepSeek returns empty content and succeeds on retry', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        makeSseResponse([
          'data: {"choices":[{"delta":{"content":""}}]}\n\n',
          'data: [DONE]\n\n'
        ])
      )
      .mockResolvedValueOnce(
        makeSseResponse([
          'data: {"choices":[{"delta":{"content":"重试成功"}}]}\n\n',
          'data: [DONE]\n\n'
        ])
      )

    const statuses: string[] = []
    const res = await streamDeepSeekChat({
      apiKey: 'sk-test-key-1234',
      model: 'deepseek-v4-pro',
      reasoningEffort: 'extra',
      messages: [{ role: 'user', content: 'test' }],
      fetchImpl: mockFetch as unknown as typeof fetch,
      onStatus: (s) => statuses.push(s)
    })
    expect(res.attemptCount).toBe(2)
    expect(res.content).toBe('重试成功')
    expect(statuses.length).toBe(1)
    const sentBody = JSON.parse((mockFetch.mock.calls[1][1] as RequestInit).body as string)
    expect(sentBody.reasoning_effort).toBe('max')
  })

  it('parses partial SSE frames safely', () => {
    const { events, remainder } = parseSseBuffer(
      'data: {"choices":[{"delta":{"content":"hi"}}]}\n\ndata: {"cho'
    )
    expect(events.length).toBe(1)
    expect(remainder).toBe('data: {"cho')
  })

  it('parses GET /user/balance response preferring CNY', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          is_available: true,
          balance_infos: [
            { currency: 'USD', total_balance: '1.00', granted_balance: '0.00', topped_up_balance: '1.00' },
            { currency: 'CNY', total_balance: '42.50', granted_balance: '10.00', topped_up_balance: '32.50' }
          ]
        }),
        { status: 200 }
      )
    )
    const bal = await fetchDeepSeekBalance('sk-test', 'https://api.deepseek.com', mockFetch as unknown as typeof fetch)
    expect(bal.ok).toBe(true)
    expect(bal.primaryCny?.currency).toBe('CNY')
    expect(bal.primaryCny?.total_balance).toBe('42.50')
  })
})
