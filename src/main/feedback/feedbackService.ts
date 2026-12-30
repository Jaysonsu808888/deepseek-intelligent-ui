import { app, BrowserWindow, dialog } from 'electron'
import os from 'os'
import { writeFileSync } from 'fs'
import { APP_CONFIG, getGitHubNewIssueUrl } from '@shared/appConfig'
import type { FeedbackDraft, FeedbackPreview, FeedbackSubmitResult } from '@shared/types'
import { scrubSecrets } from '../security/secretStore'
import { getSettings } from '../storage/store'

const CATEGORY_LABELS: Record<FeedbackDraft['category'], string> = {
  bug: '缺陷 / 报错',
  'ui-layout': '排版重叠 / 渲染异常',
  feature: '功能建议',
  other: '其他反馈'
}

export function resolveFeedbackRelayUrl(): string {
  const settings = getSettings()
  return (settings.feedbackRelayUrl || APP_CONFIG.feedbackRelayUrl || '').trim()
}

export async function captureMainWindowPng(win: BrowserWindow): Promise<string> {
  const img = await win.webContents.capturePage()
  const size = img.getSize()
  const resized = size.width > 1280 ? img.resize({ width: 1280 }) : img
  return `data:image/png;base64,${resized.toPNG().toString('base64')}`
}

export function buildFeedbackPreview(draft: FeedbackDraft): FeedbackPreview {
  const settings = getSettings()
  const appVersion = app.getVersion()
  const osInfo = `${os.type()} ${os.release()}`
  const arch = os.arch()
  const electronVersion = process.versions.electron
  const model = draft.currentModel || settings.model
  const reasoningEffort = draft.currentEffort || settings.reasoningEffort
  const relayUrl = resolveFeedbackRelayUrl()

  const safeTitle = scrubSecrets(draft.title.trim() || '未命名反馈')
  const safeDescription = scrubSecrets(draft.description.trim())
  const safeContact = draft.contact ? scrubSecrets(draft.contact.trim()) : ''
  const screenshotBytes = draft.screenshotDataUrl
    ? Math.round((draft.screenshotDataUrl.length * 3) / 4)
    : 0
  const includedStructure = Boolean(
    draft.includeActiveMessageStructure && draft.activeMessageStructure?.trim()
  )
  const safeStructure = includedStructure
    ? scrubSecrets(draft.activeMessageStructure!.slice(0, 6000))
    : ''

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
    `- 更新通道：\`${settings.updateChannel}\``,
    `- 附带截图：${draft.screenshotDataUrl ? `是（约 ${Math.round(screenshotBytes / 1024)} KB）` : '否'}`,
    safeContact ? `- 联系方式：${safeContact}` : '',
    '',
    ...(includedStructure
      ? ['### 用户主动附带的脱敏回答结构', '```mdx', safeStructure, '```', '']
      : ['_未附带聊天原文；未包含任何 API Key 或本地路径。_'])
  ].filter((line) => line !== undefined)

  const markdownBody = scrubSecrets(lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n'))
  const fullTitle = `[${CATEGORY_LABELS[draft.category] || '反馈'}] ${safeTitle}`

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
      includedStructure
    },
    relayConfigured: Boolean(relayUrl),
    fallbackIssueUrl: getGitHubNewIssueUrl(fullTitle, markdownBody.slice(0, 3500))
  }
}

export async function submitFeedback(draft: FeedbackDraft): Promise<FeedbackSubmitResult> {
  const preview = buildFeedbackPreview(draft)
  const relayUrl = resolveFeedbackRelayUrl()

  if (!relayUrl) {
    return {
      ok: true,
      mode: 'fallback',
      issueUrl: preview.fallbackIssueUrl,
      message: '尚未配置反馈中转服务，已为你生成预填内容的 GitHub Issue 链接，也可导出本地反馈包。'
    }
  }

  try {
    const res = await fetch(relayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: preview.title,
        body: preview.markdownBody,
        labels: ['user-feedback', draft.category],
        metadata: preview.metadata,
        screenshotBase64: draft.screenshotDataUrl
          ? draft.screenshotDataUrl.replace(/^data:image\/png;base64,/, '')
          : undefined
      })
    })
    const json = (await res.json().catch(() => ({}))) as {
      issue_url?: string
      error?: string
    }
    if (!res.ok) {
      return {
        ok: false,
        mode: 'fallback',
        issueUrl: preview.fallbackIssueUrl,
        message: `中转提交失败（${res.status}）：${json.error || '请稍后重试或改用 GitHub Issue 链接提交。'}`
      }
    }
    return {
      ok: true,
      mode: 'relay',
      issueUrl: json.issue_url,
      message: '反馈已成功提交至 GitHub Issues，感谢支持！'
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '网络错误'
    return {
      ok: false,
      mode: 'fallback',
      issueUrl: preview.fallbackIssueUrl,
      message: `无法连接反馈中转服务（${msg}），请改用预填 GitHub Issue 链接或导出反馈包。`
    }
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
    title: preview.title,
    markdownBody: preview.markdownBody,
    metadata: preview.metadata,
    screenshotIncluded: Boolean(draft.screenshotDataUrl),
    screenshotDataUrl: draft.screenshotDataUrl
  }
  writeFileSync(filePath, JSON.stringify(bundle, null, 2), 'utf-8')
  return { saved: true, path: filePath }
}
