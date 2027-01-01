import { APP_CONFIG, mapReasoningEffortToApi } from '@shared/appConfig'
import type {
  ApiMessageContent,
  BalanceInfo,
  ModelId,
  ReasoningEffortUI,
  UserBalanceResponse
} from '@shared/types'

/**
 * Pure helper exported for tests:
 * DeepSeek API supports native vision (`image_url`) on `deepseek-flash`, while `deepseek-v4-pro` is text-only.
 * Automatically routes multimodal image requests from `deepseek-v4-pro` to `deepseek-flash`.
 */
export function resolveEffectiveModel(
  requestedModel: ModelId,
  messages: Array<{ content: ApiMessageContent }>
): { model: ModelId; autoSwitched: boolean } {
  const hasImage = messages.some(
    (msg) => Array.isArray(msg.content) && msg.content.some((part) => part.type === 'image_url')
  )
  if (hasImage && requestedModel === 'deepseek-v4-pro') {
    return { model: 'deepseek-flash', autoSwitched: true }
  }
  return { model: requestedModel, autoSwitched: false }
}

export interface DeepSeekStreamParams {
  apiKey: string
  baseUrl?: string
  model: ModelId
  reasoningEffort: ReasoningEffortUI
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: ApiMessageContent }>
  maxEmptyRetries?: number
  fetchImpl?: typeof fetch
  signal?: AbortSignal
  onReasoningDelta?: (delta: string) => void
  onContentDelta?: (delta: string) => void
  onStatus?: (note: string) => void
  onEffectiveModel?: (effectiveModel: ModelId, autoSwitched: boolean) => void
}

export interface DeepSeekStreamResult {
  content: string
  reasoningContent: string
  elapsedMs: number
  firstTokenMs?: number
  attemptCount: number
}

export class DeepSeekApiError extends Error {
  code: string
  statusCode?: number

  constructor(code: string, message: string, statusCode?: number) {
    super(message)
    this.name = 'DeepSeekApiError'
    this.code = code
    this.statusCode = statusCode
  }
}

export function normalizeBaseUrl(baseUrl?: string): string {
  const raw = (baseUrl || APP_CONFIG.defaultBaseUrl).trim().replace(/\/+$/, '')
  return raw || APP_CONFIG.defaultBaseUrl
}

function classifyHttpError(status: number, rawBody: string): DeepSeekApiError {
  let detail = ''
  try {
    const parsed = JSON.parse(rawBody) as { error?: { message?: string }; message?: string }
    detail = parsed?.error?.message || parsed?.message || ''
  } catch {
    detail = rawBody.slice(0, 200)
  }

  if (status === 401) {
    return new DeepSeekApiError('INVALID_KEY', 'API Key 无效或已过期，请在设置中重新检查。', status)
  }
  if (status === 402) {
    return new DeepSeekApiError('INSUFFICIENT_BALANCE', 'DeepSeek 账户余额不足，请充值后再试。', status)
  }
  if (status === 429) {
    return new DeepSeekApiError('RATE_LIMITED', '请求过于频繁或触发限流，请稍后再试。', status)
  }
  if (status >= 500) {
    return new DeepSeekApiError('SERVER_ERROR', `DeepSeek 服务暂不可用 (${status})${detail ? `：${detail}` : ''}`, status)
  }
  return new DeepSeekApiError('HTTP_ERROR', `请求失败 (${status})${detail ? `：${detail}` : ''}`, status)
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DeepSeekApiError('ABORTED', '已停止生成'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DeepSeekApiError('ABORTED', '已停止生成'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export interface SseChunk {
  choices?: Array<{
    delta?: {
      content?: string | null
      reasoning_content?: string | null
    }
    finish_reason?: string | null
  }>
}

/**
 * Parses buffered SSE text into complete JSON payloads and remaining tail buffer.
 */
export function parseSseBuffer(buffer: string): {
  events: Array<{ done: boolean; chunk?: SseChunk }>
  remainder: string
} {
  const normalized = buffer.replace(/\r\n/g, '\n')
  const parts = normalized.split('\n\n')
  const remainder = parts.pop() ?? ''
  const events: Array<{ done: boolean; chunk?: SseChunk }> = []

  for (const block of parts) {
    const lines = block.split('\n')
    const dataLines: string[] = []
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith(':')) continue
      if (trimmed.startsWith('data:')) {
        dataLines.push(trimmed.slice(5).trim())
      }
    }
    if (dataLines.length === 0) continue
    const joined = dataLines.join('\n')
    if (joined === '[DONE]') {
      events.push({ done: true })
      continue
    }
    try {
      const chunk = JSON.parse(joined) as SseChunk
      events.push({ done: false, chunk })
    } catch {
      // Ignore malformed partial SSE frames
    }
  }

  return { events, remainder }
}

export async function streamDeepSeekChat(params: DeepSeekStreamParams): Promise<DeepSeekStreamResult> {
  const fetchFn = params.fetchImpl ?? fetch
  const baseUrl = normalizeBaseUrl(params.baseUrl)
  const maxEmptyRetries = params.maxEmptyRetries ?? 2
  const startedAt = Date.now()
  const url = `${baseUrl}/chat/completions`

  if (!params.apiKey.trim()) {
    throw new DeepSeekApiError('MISSING_KEY', '尚未配置 DeepSeek API Key，请在左下角「设置」中填入。')
  }

  const backoffSchedule = [600, 1500]
  let lastReasoning = ''
  let firstTokenMs: number | undefined

  const { model: effectiveModel, autoSwitched } = resolveEffectiveModel(
    params.model,
    params.messages
  )
  params.onEffectiveModel?.(effectiveModel, autoSwitched)
  if (autoSwitched) {
    params.onStatus?.('检测到图片附件，已自动切换至多模态模型 deepseek-flash')
  }

  for (let attempt = 1; attempt <= maxEmptyRetries + 1; attempt++) {
    if (params.signal?.aborted) {
      throw new DeepSeekApiError('ABORTED', '已停止生成')
    }

    const sendChat = async (omitThinkingForOff: boolean): Promise<Response> => {
      const requestBody: Record<string, unknown> = {
        model: effectiveModel,
        messages: params.messages,
        stream: true
      }
      if (params.reasoningEffort === 'off') {
        if (!omitThinkingForOff) {
          requestBody.thinking = { type: 'disabled' }
        }
      } else {
        requestBody.thinking = { type: 'enabled' }
        requestBody.reasoning_effort = mapReasoningEffortToApi(params.reasoningEffort)
      }
      return fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey.trim()}`
        },
        body: JSON.stringify(requestBody),
        signal: params.signal
      })
    }

    let response: Response
    try {
      response = await sendChat(false)
      if (!response.ok && response.status === 400 && params.reasoningEffort === 'off') {
        const probeBody = await response.text().catch(() => '')
        if (/thinking/i.test(probeBody)) {
          response = await sendChat(true)
        } else {
          throw classifyHttpError(response.status, probeBody)
        }
      }
    } catch (err) {
      if (err instanceof DeepSeekApiError) throw err
      if (params.signal?.aborted) {
        throw new DeepSeekApiError('ABORTED', '已停止生成')
      }
      const message = err instanceof Error ? err.message : '网络请求失败'
      throw new DeepSeekApiError('NETWORK_ERROR', `无法连接到 DeepSeek API：${message}`)
    }

    if (!response.ok) {
      const rawBody = await response.text().catch(() => '')
      throw classifyHttpError(response.status, rawBody)
    }

    if (!response.body) {
      throw new DeepSeekApiError('EMPTY_BODY', '服务器未返回流式响应体。')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let content = ''
    let reasoning = ''

    const recordDelta = (delta?: { content?: string | null; reasoning_content?: string | null }) => {
      if (delta?.reasoning_content) {
        if (firstTokenMs === undefined) firstTokenMs = Date.now() - startedAt
        reasoning += delta.reasoning_content
        params.onReasoningDelta?.(delta.reasoning_content)
      }
      if (delta?.content) {
        if (firstTokenMs === undefined) firstTokenMs = Date.now() - startedAt
        content += delta.content
        params.onContentDelta?.(delta.content)
      }
    }

    try {
      while (true) {
        if (params.signal?.aborted) {
          await reader.cancel().catch(() => undefined)
          throw new DeepSeekApiError('ABORTED', '已停止生成')
        }
        const { done, value } = await reader.read()
        if (done) {
          buffer += decoder.decode()
          if (buffer.trim()) {
            const flushed = parseSseBuffer(buffer + '\n\n')
            for (const ev of flushed.events) {
              recordDelta(ev.chunk?.choices?.[0]?.delta)
            }
          }
          break
        }

        buffer += decoder.decode(value, { stream: true })
        const parsed = parseSseBuffer(buffer)
        buffer = parsed.remainder

        for (const ev of parsed.events) {
          if (ev.done) continue
          recordDelta(ev.chunk?.choices?.[0]?.delta)
        }
      }
    } finally {
      reader.releaseLock()
    }

    lastReasoning = reasoning
    if (content.trim().length > 0) {
      return {
        content,
        reasoningContent: reasoning,
        elapsedMs: Date.now() - startedAt,
        firstTokenMs,
        attemptCount: attempt
      }
    }

    if (attempt <= maxEmptyRetries) {
      const delayMs = backoffSchedule[attempt - 1] ?? 1500
      params.onStatus?.(`模型返回空内容，正在自动重试 (${attempt}/${maxEmptyRetries})...`)
      await sleep(delayMs, params.signal)
    }
  }

  throw new DeepSeekApiError(
    'EMPTY_CONTENT',
    `连续 ${maxEmptyRetries + 1} 次收到空内容响应，请稍后重试或切换模型/思考强度。${lastReasoning ? '（模型仅输出了思考过程）' : ''}`
  )
}

export async function warmupDeepSeekConnection(
  baseUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; latencyMs: number }> {
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3000)
  try {
    await fetchImpl(`${normalizeBaseUrl(baseUrl)}/models`, {
      method: 'HEAD',
      signal: controller.signal
    })
    return { ok: true, latencyMs: Date.now() - startedAt }
  } catch {
    return { ok: false, latencyMs: Date.now() - startedAt }
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchDeepSeekBalance(
  apiKey: string,
  baseUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<UserBalanceResponse> {
  const checkedAt = Date.now()
  if (!apiKey.trim()) {
    return { ok: false, error: '尚未配置 API Key', checkedAt }
  }
  const url = `${normalizeBaseUrl(baseUrl)}/user/balance`
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        Accept: 'application/json'
      }
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      const classified = classifyHttpError(res.status, body)
      return { ok: false, error: classified.message, checkedAt }
    }
    const data = (await res.json()) as {
      is_available?: boolean
      balance_infos?: BalanceInfo[]
    }
    const infos = Array.isArray(data.balance_infos) ? data.balance_infos : []
    const primaryCny = infos.find((item) => item.currency === 'CNY') || infos[0]
    return {
      ok: true,
      isAvailable: Boolean(data.is_available),
      balanceInfos: infos,
      primaryCny,
      checkedAt
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `余额查询失败：${err.message}` : '余额查询失败',
      checkedAt
    }
  }
}

const GENERIC_TITLE_SET = new Set([
  '解决这道题',
  '解答这道题',
  '分析这张图',
  '分析图片',
  '看图解题',
  '解题',
  '这道题',
  '请解答',
  '新对话',
  '你好',
  '帮我看看',
  '问题解答'
])

export function sanitizeGeneratedTitle(raw: string): string {
  if (!raw || typeof raw !== 'string') return ''
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  let s = lines[0] || ''
  let prev = ''
  while (s !== prev) {
    prev = s
    s = s
      .replace(/^[#*`"'“”‘’「」『』《》〈〉【】\[\]()（）\s]+/, '')
      .replace(/^(?:对话标题|标题|总结|主题|Title)\s*[:：]\s*/i, '')
      .replace(/[。！？.!?，,；;：:、#*`"'“”‘’「」『』《》〈〉【】\[\]()（）\s]+$/g, '')
  }
  s = s.replace(/\s+/g, ' ').trim()

  if (s.length > 24) {
    s = s.slice(0, 24).replace(/[。！？.!?，,；;：:、\s]+$/g, '').trim()
  }
  if (s.length < 2) return ''
  if (GENERIC_TITLE_SET.has(s)) return ''
  return s
}

export interface GenerateConversationTitleParams {
  apiKey: string
  baseUrl?: string
  userText: string
  assistantContent: string
  attachmentNames?: string[]
  fetchImpl?: typeof fetch
}

export interface GenerateConversationTitleResult {
  ok: boolean
  title?: string
  error?: string
}

function stripRawMarkupForTitle(content: string): string {
  return (content || '')
    .replace(/<SvgView[\s\S]*?<\/SvgView>/gi, '[矢量图]')
    .replace(/<HtmlView[\s\S]*?<\/HtmlView>/gi, '[交互图]')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function generateConversationTitle(
  params: GenerateConversationTitleParams
): Promise<GenerateConversationTitleResult> {
  const apiKey = (params.apiKey || '').trim()
  if (!apiKey) {
    return { ok: false, error: '尚未配置 API Key' }
  }
  const fetchFn = params.fetchImpl ?? fetch
  const url = `${normalizeBaseUrl(params.baseUrl)}/chat/completions`

  const userSnippet = (params.userText || '').trim().slice(0, 300)
  const assistantSnippet = stripRawMarkupForTitle(params.assistantContent || '').slice(0, 1200)
  const attachHint =
    params.attachmentNames && params.attachmentNames.length > 0
      ? `\n附件：${params.attachmentNames.slice(0, 5).join('、')}`
      : ''

  if (!userSnippet && !assistantSnippet) {
    return { ok: false, error: '缺少用于总结的对话内容' }
  }

  const messages = [
    {
      role: 'system' as const,
      content:
        '请根据下面的首轮问答，生成一个简洁、准确的中文对话标题（6到14个字，最多20字）。直接输出标题本身，不要加引号、书名号、前缀或句末标点；禁止输出“解决这道题”“分析这张图”等泛化标题。'
    },
    {
      role: 'user' as const,
      content: `用户提问：${userSnippet || '（见附件）'}${attachHint}\n\n助手回答摘要：${assistantSnippet}`
    }
  ]

  const callApi = async (includeThinking: boolean): Promise<Response> => {
    const body: Record<string, unknown> = {
      model: 'deepseek-flash',
      messages,
      stream: false,
      max_tokens: 48,
      temperature: 0.3
    }
    if (includeThinking) {
      body.thinking = { type: 'disabled' }
    }
    return fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    })
  }

  try {
    let response = await callApi(true)
    if (response.status === 400) {
      response = await callApi(false)
    }
    if (!response.ok) {
      const rawBody = await response.text().catch(() => '')
      const classified = classifyHttpError(response.status, rawBody)
      return { ok: false, error: classified.message }
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>
    }
    const rawContent = data?.choices?.[0]?.message?.content || ''
    const title = sanitizeGeneratedTitle(rawContent)
    if (!title) {
      return { ok: false, error: '模型返回的标题无效或过于泛化' }
    }
    return { ok: true, title }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '标题总结请求失败'
    }
  }
}
