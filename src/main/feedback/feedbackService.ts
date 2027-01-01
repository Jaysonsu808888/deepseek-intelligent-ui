import { app, BrowserWindow, dialog } from 'electron'
import log from 'electron-log'
import os from 'os'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { APP_CONFIG, getGitHubNewIssueUrl } from '@shared/appConfig'
import { buildMirrorIssueUrls, normalizeBaseUrl } from '@shared/chinaDistribution'
import type {
  FeedbackDraft,
  FeedbackHistoryEntry,
  FeedbackPreview,
  FeedbackReply,
  FeedbackSubmitResult
} from '@shared/types'
import { scrubSecrets } from '../security/secretStore'
import {
  addFeedbackHistoryEntry,
  getFeedbackHistory,
  getSettings,
  updateFeedbackHistoryEntry
} from '../storage/store'
import { fetchRemoteConfig, getCachedRemoteConfig } from '../updater/updateSources'

const CATEGORY_LABELS: Record<FeedbackDraft['category'], string> = {
  bug: '缺陷 / 报错',
  'ui-layout': '排版重叠 / 渲染异常',
  feature: '功能建议',
  other: '其他反馈'
}

const MAX_PNG_BASE64_LEN = 480_000

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15_000
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export function resolveFeedbackRelayUrl(): string {
  return resolveFeedbackRelayCandidates()[0] || ''
}

export function resolveFeedbackRelayCandidates(): string[] {
  const settings = getSettings()
  const remote = getCachedRemoteConfig()
  const raw = [
    settings.feedbackRelayUrl,
    APP_CONFIG.feedbackRelayUrl,
    ...(remote.feedback.relayUrls || [])
  ]
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const norm = normalizeBaseUrl(String(item || ''))
    if (!norm || (!norm.startsWith('https://') && !norm.startsWith('http://')) || seen.has(norm)) {
      continue
    }
    seen.add(norm)
    out.push(norm)
  }
  return out
}

function resolveFeedbackAppSecret(): string {
  const settings = getSettings()
  const remote = getCachedRemoteConfig()
  return (
    settings.feedbackAppSecret ||
    APP_CONFIG.feedbackAppSecret ||
    remote.feedback.appSecretHeader ||
    ''
  ).trim()
}

export function readScrubbedRecentLogs(maxLines = 40): string {
  try {
    const filePath = log.transports.file.getFile()?.path
    if (!filePath || !existsSync(filePath)) return ''
    const raw = readFileSync(filePath, 'utf-8')
    const lines = raw.split(/\r?\n/).filter(Boolean)
    const slice = lines.slice(-maxLines).join('\n')
    return scrubSecrets(slice).slice(0, 4000)
  } catch {
    return ''
  }
}

export async function captureMainWindowPng(win: BrowserWindow): Promise<string> {
  const img = await win.webContents.capturePage()
  const size = img.getSize()
  const resized = size.width > 1280 ? img.resize({ width: 1280 }) : img
  const pngUrl = `data:image/png;base64,${resized.toPNG().toString('base64')}`
  if (pngUrl.length > MAX_PNG_BASE64_LEN) {
    return `data:image/jpeg;base64,${resized.toJPEG(82).toString('base64')}`
  }
  return pngUrl
}

function estimateDataUrlBytes(dataUrl?: string): number {
  if (!dataUrl) return 0
  const idx = dataUrl.indexOf(',')
  const b64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl
  return Math.round((b64.length * 3) / 4)
}

function parseDataUrlParts(dataUrl?: string): { base64?: string; mimeType?: string } {
  if (!dataUrl) return {}
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i)
  if (match) {
    return { mimeType: match[1].toLowerCase(), base64: match[2] }
  }
  return { mimeType: 'image/png', base64: dataUrl.replace(/^data:image\/[^;]+;base64,/, '') }
}

export function buildFeedbackPreview(draft: FeedbackDraft): FeedbackPreview {
  const settings = getSettings()
  const remote = getCachedRemoteConfig()
  const appVersion = app.getVersion()
  const osInfo = `${os.type()} ${os.release()}`
  const arch = os.arch()
  const electronVersion = process.versions.electron
  const model = draft.currentModel || settings.model
  const reasoningEffort = draft.currentEffort || settings.reasoningEffort
  const relayCandidates = resolveFeedbackRelayCandidates()

  const safeTitle = scrubSecrets(draft.title.trim() || '未命名反馈')
  const safeDescription = scrubSecrets(draft.description.trim())
  const safeContact = draft.contact ? scrubSecrets(draft.contact.trim()) : ''
  const screenshotBytes = estimateDataUrlBytes(draft.screenshotDataUrl)
  const includedStructure = Boolean(
    draft.includeActiveMessageStructure && draft.activeMessageStructure?.trim()
  )
  const safeStructure = includedStructure
    ? scrubSecrets(draft.activeMessageStructure!.slice(0, 6000))
    : ''
  const rawLogs = draft.includeRecentLogs ? readScrubbedRecentLogs(40) : ''
  const includedLogs = Boolean(rawLogs)

  const lines = [
    `### 反馈类型`,
    CATEGORY_LABELS[draft.category] || draft.category,
    '',
    `### 详细描述`,
    safeDescription || '（未填写）',
    '',
    `### 环境信息`,
    `- 应用版本：\`v${appVersion}\``,
    `- 操作系统：\`${osInfo} (${arch})\``,
    `- Electron：\`${electronVersion}\``,
    `- 当前模型：\`${model}\` / 思考强度：\`${reasoningEffort}\``,
    `- 更新通道：\`${settings.updateChannel}\` / 更新模式：\`${settings.updateSourceMode}\``,
    `- 附带截图：${draft.screenshotDataUrl ? `是（约 ${Math.round(screenshotBytes / 1024)} KB）` : '否'}`,
    `- 附带脱敏日志：${includedLogs ? '是' : '否'}`,
    safeContact ? `- 联系方式：${safeContact}` : '',
    '',
    ...(includedStructure
      ? ['### 用户主动附带的脱敏回答结构', '```mdx', safeStructure, '```', '']
      : ['_未附带聊天原文；未包含任何 API Key 或本地路径。_']),
    ...(includedLogs ? ['', '### 最近运行日志（已自动脱敏）', '```log', rawLogs, '```'] : [])
  ].filter((line) => line !== undefined)

  const markdownBody = scrubSecrets(
    lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n')
  )
  const fullTitle = `[${CATEGORY_LABELS[draft.category] || '反馈'}] ${safeTitle}`
  const mirrorIssueUrls = buildMirrorIssueUrls(
    APP_CONFIG.githubOwner,
    APP_CONFIG.githubRepo,
    fullTitle,
    markdownBody,
    remote.feedback.mirrorIssueHosts
  )

  return {
    title: fullTitle,
    markdownBody,
    metadata: {
      appVersion,
      os: osInfo,
      arch,
      electronVersion,
      model,
      reasoningEffort,
      hasScreenshot: Boolean(draft.screenshotDataUrl),
      screenshotBytes,
      includedStructure,
      includedLogs
    },
    relayConfigured: relayCandidates.length > 0,
    fallbackIssueUrl: mirrorIssueUrls[0]?.url || getGitHubNewIssueUrl(fullTitle, markdownBody.slice(0, 3500)),
    includedLogs,
    mirrorIssueUrls,
    domesticNotice: remote.feedback.domesticNotice,
    contactHint: remote.feedback.contactHint
  }
}

export async function submitFeedback(draft: FeedbackDraft): Promise<FeedbackSubmitResult> {
  const settings = getSettings()
  if (!settings.feedbackRelayUrl && !APP_CONFIG.feedbackRelayUrl) {
    await fetchRemoteConfig({
      customBaseUrl: settings.updateFeedUrl || undefined,
      timeoutMs: 4000
    }).catch(() => undefined)
  }

  const preview = buildFeedbackPreview(draft)
  const relayCandidates = resolveFeedbackRelayCandidates()
  const appSecret = resolveFeedbackAppSecret()
  const screenshotParts = parseDataUrlParts(draft.screenshotDataUrl)

  if (relayCandidates.length === 0) {
    return {
      ok: true,
      mode: 'fallback',
      issueUrl: preview.fallbackIssueUrl,
      message:
        '当前尚未配置免登录反馈中转网关。你可以直接「导出脱敏反馈包 (.json)」或「一键复制脱敏内容」发送给维护者，也可尝试下方国内镜像链接打开 GitHub Issue。'
    }
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (appSecret) {
    headers['X-App-Secret'] = appSecret
  }

  let lastError = ''
  for (const base of relayCandidates) {
    const endpoint = base.endsWith('/api/feedback') ? base : `${base}/api/feedback`
    const relayBase = base.replace(/\/api\/feedback$/i, '')
    try {
      const res = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: preview.title,
          body: preview.markdownBody,
          labels: ['user-feedback', draft.category],
          metadata: preview.metadata,
          screenshotBase64: screenshotParts.base64,
          screenshotMimeType: screenshotParts.mimeType
        })
      })
      const json = (await res.json().catch(() => ({}))) as {
        issue_url?: string
        issue_number?: number
        error?: string
      }
      if (!res.ok) {
        lastError = `${res.status}: ${json.error || '服务拒绝请求'}`
        continue
      }

      const historyEntry: FeedbackHistoryEntry = {
        id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: Date.now(),
        category: draft.category,
        title: draft.title.trim() || preview.title,
        mode: 'relay',
        issueNumber: json.issue_number,
        issueUrl: json.issue_url,
        status: 'open',
        relayUrlUsed: relayBase
      }
      addFeedbackHistoryEntry(historyEntry)

      return {
        ok: true,
        mode: 'relay',
        issueNumber: json.issue_number,
        issueUrl: json.issue_url,
        relayUrlUsed: relayBase,
        historyEntry,
        message: json.issue_number
          ? `反馈已提交（编号 #${json.issue_number}），后续可在「我的记录」中刷新处理进度与开发者回复！`
          : '反馈已成功提交至中转网关，感谢支持！'
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : '网络错误'
    }
  }

  return {
    ok: false,
    mode: 'fallback',
    issueUrl: preview.fallbackIssueUrl,
    message: `无法连接反馈中转网关（${lastError}）。请点击「导出脱敏反馈包 (.json)」或「一键复制脱敏内容」，也可尝试下方国内镜像链接提交。`
  }
}

export async function refreshFeedbackEntryStatus(
  entryId: string
): Promise<FeedbackHistoryEntry | null> {
  const entry = getFeedbackHistory().find((item) => item.id === entryId)
  if (!entry || !entry.issueNumber) return null
  const relayBase = normalizeBaseUrl(entry.relayUrlUsed || resolveFeedbackRelayUrl())
  if (!relayBase) return null

  const headers: Record<string, string> = { Accept: 'application/json' }
  const appSecret = resolveFeedbackAppSecret()
  if (appSecret) headers['X-App-Secret'] = appSecret

  try {
    const res = await fetchWithTimeout(`${relayBase}/api/feedback/${entry.issueNumber}`, {
      method: 'GET',
      headers
    })
    if (!res.ok) return entry
    const data = (await res.json()) as {
      status?: FeedbackHistoryEntry['status']
      issue_url?: string
      replies?: FeedbackReply[]
    }
    return updateFeedbackHistoryEntry(entryId, {
      status: data.status || entry.status,
      issueUrl: data.issue_url || entry.issueUrl,
      replies: Array.isArray(data.replies) ? data.replies : entry.replies,
      lastCheckedAt: Date.now()
    })
  } catch {
    return entry
  }
}

export async function exportFeedbackBundle(
  win: BrowserWindow,
  draft: FeedbackDraft
): Promise<{ saved: boolean; path?: string }> {
  const preview = buildFeedbackPreview(draft)
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: '导出脱敏反馈包',
    defaultPath: `deepseek-intelligent-ui-feedback-${Date.now()}.json`,
    filters: [{ name: 'JSON 反馈包', extensions: ['json'] }]
  })
  if (canceled || !filePath) {
    return { saved: false }
  }
  const bundle = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    category: draft.category,
    title: preview.title,
    markdownBody: preview.markdownBody,
    metadata: preview.metadata,
    screenshotIncluded: Boolean(draft.screenshotDataUrl),
    screenshotDataUrl: draft.screenshotDataUrl
  }
  writeFileSync(filePath, JSON.stringify(bundle, null, 2), 'utf-8')
  addFeedbackHistoryEntry({
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
    category: draft.category,
    title: draft.title.trim() || preview.title,
    mode: 'export',
    status: 'local'
  })
  return { saved: true, path: filePath }
}
