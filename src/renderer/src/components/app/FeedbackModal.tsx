import React, { useEffect, useState } from 'react'
import {
  Camera,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  X
} from 'lucide-react'
import type {
  FeedbackDraft,
  FeedbackHistoryEntry,
  FeedbackPreview,
  ModelId,
  ReasoningEffortUI
} from '@shared/types'

interface FeedbackModalProps {
  open: boolean
  currentModel: ModelId
  currentEffort: ReasoningEffortUI
  activeMessageStructure?: string
  onClose: () => void
  onToast: (msg: string) => void
}

const STATUS_BADGES: Record<FeedbackHistoryEntry['status'], { label: string; className: string }> = {
  open: {
    label: '待处理',
    className: 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#172554] dark:text-[#93C5FD]'
  },
  triaged: {
    label: '已确认',
    className: 'bg-[#FEF9C3] text-[#854D0E] dark:bg-[#422006] dark:text-[#FDE047]'
  },
  'in-progress': {
    label: '修复中',
    className: 'bg-[#EDE9FE] text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]'
  },
  resolved: {
    label: '已解决',
    className: 'bg-[#ECFDF5] text-[#047857] dark:bg-[#064E3B] dark:text-[#6EE7B7]'
  },
  closed: {
    label: '已关闭',
    className: 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
  },
  local: {
    label: '本地导出',
    className: 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
  }
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  currentModel,
  currentEffort,
  activeMessageStructure,
  onClose,
  onToast
}) => {
  const [tab, setTab] = useState<'submit' | 'history'>('submit')
  const [step, setStep] = useState<'edit' | 'preview' | 'done'>('edit')
  const [category, setCategory] = useState<FeedbackDraft['category']>('bug')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [contact, setContact] = useState('')
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string>('')
  const [includeStructure, setIncludeStructure] = useState(false)
  const [includeRecentLogs, setIncludeRecentLogs] = useState(true)
  const [preview, setPreview] = useState<FeedbackPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [resultMsg, setResultMsg] = useState('')
  const [resultUrl, setResultUrl] = useState<string | undefined>()
  const [resultMode, setResultMode] = useState<'relay' | 'fallback'>('fallback')
  const [history, setHistory] = useState<FeedbackHistoryEntry[]>([])
  const [refreshingId, setRefreshingId] = useState<string | null>(null)

  const loadHistory = async () => {
    try {
      const list = await window.deepseekUI.getFeedbackHistory()
      setHistory(Array.isArray(list) ? list : [])
    } catch {
      setHistory([])
    }
  }

  useEffect(() => {
    if (open) {
      setTab('submit')
      setStep('edit')
      setTitle('')
      setDescription('')
      setContact('')
      setScreenshotDataUrl('')
      setIncludeStructure(false)
      setIncludeRecentLogs(true)
      setPreview(null)
      setResultMsg('')
      setResultUrl(undefined)
      void loadHistory()
    }
  }, [open])

  if (!open) return null

  const buildDraft = (): FeedbackDraft => ({
    category,
    title,
    description,
    contact: contact.trim() || undefined,
    screenshotDataUrl: screenshotDataUrl || undefined,
    includeActiveMessageStructure: includeStructure,
    activeMessageStructure: includeStructure ? activeMessageStructure : undefined,
    includeRecentLogs,
    currentModel,
    currentEffort
  })

  const handleCapture = async () => {
    setBusy(true)
    try {
      const png = await window.deepseekUI.captureWindow()
      if (png) setScreenshotDataUrl(png)
    } finally {
      setBusy(false)
    }
  }

  const handlePreview = async () => {
    if (!title.trim() && !description.trim()) {
      onToast('请先填写标题或问题说明')
      return
    }
    setBusy(true)
    try {
      const prev = await window.deepseekUI.previewFeedback(buildDraft())
      setPreview(prev)
      setStep('preview')
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = async () => {
    setBusy(true)
    try {
      const res = await window.deepseekUI.submitFeedback(buildDraft())
      setResultMsg(res.message)
      setResultUrl(res.issueUrl)
      setResultMode(res.mode)
      setStep('done')
      void loadHistory()
    } finally {
      setBusy(false)
    }
  }

  const handleExport = async () => {
    const res = await window.deepseekUI.exportFeedbackBundle(buildDraft())
    if (res.saved) {
      onToast(`已导出脱敏反馈包：${res.path}`)
      void loadHistory()
    }
  }

  const handleCopyMarkdown = async () => {
    const data = preview || (await window.deepseekUI.previewFeedback(buildDraft()))
    try {
      await navigator.clipboard.writeText(`${data.title}\n\n${data.markdownBody}`)
      onToast('已复制脱敏反馈内容，可直接粘贴发送给开发者')
    } catch {
      onToast('复制失败，请手动全选文本框内容复制')
    }
  }

  const handleRefreshEntry = async (entryId: string) => {
    setRefreshingId(entryId)
    try {
      const updated = await window.deepseekUI.refreshFeedbackStatus(entryId)
      if (updated) {
        setHistory((prev) => prev.map((item) => (item.id === entryId ? updated : item)))
        onToast('已刷新反馈处理进度')
      }
    } finally {
      setRefreshingId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3">
          <div className="flex items-center gap-3">
            <h2 className="text-[15px] font-semibold">意见反馈</h2>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setTab('submit')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  tab === 'submit'
                    ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                提交反馈
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('history')
                  void loadHistory()
                }}
                className={`rounded-md px-2.5 py-1 font-medium tabular-nums transition-colors ${
                  tab === 'history'
                    ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                我的记录 ({history.length})
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            aria-label="关闭反馈"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-[13px]">
          {tab === 'history' && (
            <div className="space-y-3">
              {history.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-8 text-center text-[12.5px] text-[var(--ink-secondary)]">
                  暂无历史反馈记录。通过中转网关提交或导出的反馈会自动记录在此，方便随时跟踪处理状态与回复。
                </div>
              ) : (
                history.map((entry) => {
                  const badge = STATUS_BADGES[entry.status] || STATUS_BADGES.open
                  return (
                    <div
                      key={entry.id}
                      className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-medium text-[var(--ink-primary)]">
                          {entry.issueNumber ? `#${entry.issueNumber} ` : ''}
                          {entry.title}
                        </div>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                        <span>
                          {new Date(entry.createdAt).toLocaleString('zh-CN', { hour12: false })} ·{' '}
                          {entry.mode === 'relay' ? '中转直提' : entry.mode === 'export' ? '本地反馈包' : '镜像提交'}
                        </span>
                        <div className="flex items-center gap-2">
                          {entry.issueNumber && entry.mode === 'relay' && (
                            <button
                              type="button"
                              onClick={() => void handleRefreshEntry(entry.id)}
                              disabled={refreshingId === entry.id}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${refreshingId === entry.id ? 'animate-spin' : ''}`}
                              />
                              刷新进度
                            </button>
                          )}
                          {entry.issueUrl && (
                            <button
                              type="button"
                              onClick={() => void window.deepseekUI.openExternal(entry.issueUrl!)}
                              className="inline-flex items-center gap-0.5 hover:text-[var(--ink-primary)]"
                            >
                              查看
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      {entry.replies && entry.replies.length > 0 && (
                        <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2">
                          {entry.replies.map((reply) => (
                            <div
                              key={reply.id}
                              className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-[12px]"
                            >
                              <div className="mb-0.5 flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                                <span className="font-medium text-[var(--ink-primary)]">{reply.author}</span>
                                <span className="tabular-nums">
                                  {new Date(reply.createdAt).toLocaleDateString('zh-CN')}
                                </span>
                              </div>
                              <div className="whitespace-pre-wrap text-[var(--ink-primary)]">{reply.body}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          )}

          {tab === 'submit' && step === 'edit' && (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--ink-secondary)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--ink-primary)]" />
                <span>
                  不会收集你的 API Key 与聊天原文（除非你主动勾选）。下一步展示完整脱敏内容供你确认。
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['bug', '缺陷报错'],
                    ['ui-layout', '排版异常'],
                    ['feature', '功能建议'],
                    ['other', '其他']
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCategory(id)}
                    className={`rounded-lg border py-1.5 text-[12px] font-medium transition-colors ${
                      category === id
                        ? 'border-[var(--accent-bg)] bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="font-medium text-[var(--ink-primary)]">简短标题</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：某题流程图分支标签靠近边框"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-2 text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-[var(--ink-primary)]">详细描述</label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="描述复现步骤、期望效果或建议..."
                  className="w-full resize-none rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-2 text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-[var(--ink-secondary)]">联系方式（可选）</label>
                <input
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="邮箱 / 微信 / GitHub ID（非敏感）"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-1.5 text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCapture}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {screenshotDataUrl ? '重新截取当前窗口' : '附加当前窗口截图'}
                </button>
                {screenshotDataUrl && (
                  <button
                    type="button"
                    onClick={() => setScreenshotDataUrl('')}
                    className="text-[12px] text-[var(--ink-secondary)] hover:text-[#EF4444]"
                  >
                    移除截图
                  </button>
                )}
              </div>

              {screenshotDataUrl && (
                <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)]">
                  <img
                    src={screenshotDataUrl}
                    alt="反馈截图预览"
                    className="max-h-40 w-full bg-[var(--bg-subtle)] object-contain"
                  />
                </div>
              )}

              <div className="space-y-2 pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    checked={includeRecentLogs}
                    onChange={(e) => setIncludeRecentLogs(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#111827] dark:accent-[#ececec]"
                  />
                  附带最近运行日志（已自动脱敏，不含聊天内容与 API Key）
                </label>
                {activeMessageStructure && (
                  <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
                    <input
                      type="checkbox"
                      checked={includeStructure}
                      onChange={(e) => setIncludeStructure(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#111827] dark:accent-[#ececec]"
                    />
                    主动附带当前最新一条回答的结构源码（默认不勾选，自动脱敏）
                  </label>
                )}
              </div>
            </>
          )}

          {tab === 'submit' && step === 'preview' && preview && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--ink-primary)]">
                <strong>标题：</strong>
                {preview.title}
              </div>
              <pre className="max-h-60 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-3 font-mono text-[11.5px] leading-relaxed text-[var(--ink-primary)] whitespace-pre-wrap">
                {preview.markdownBody}
              </pre>
              {!preview.relayConfigured && (
                <div className="space-y-1 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#2C2314] dark:text-[#FCD34D]">
                  <div>
                    {preview.domesticNotice ||
                      '当前尚未配置免登录反馈中转网关（Token 不会打包进客户端）。推荐导出本地反馈包 (.json) 或复制脱敏内容发送给维护者。'}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'submit' && step === 'done' && (
            <div className="space-y-3 py-1">
              <p className="text-[13.5px] leading-relaxed text-[var(--ink-primary)]">{resultMsg}</p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleExport()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-2 text-[12.5px] font-medium text-[var(--accent-fg)] hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出脱敏反馈包 (.json)
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyMarkdown()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-4 py-2 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  一键复制脱敏内容
                </button>
              </div>

              {resultMode === 'relay' && resultUrl && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void window.deepseekUI.openExternal(resultUrl)}
                    className="inline-flex items-center gap-1 text-[12px] text-[var(--accent-blue)] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    查看提交的反馈工单
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('history')}
                    className="text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
                  >
                    前往「我的记录」追踪进度
                  </button>
                </div>
              )}

              {resultMode === 'fallback' && preview?.mirrorIssueUrls && preview.mirrorIssueUrls.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                  <div className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                    也可通过以下页面预填提交（国内网络优先使用镜像站）：
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {preview.mirrorIssueUrls.map((m) => (
                      <button
                        key={m.url}
                        type="button"
                        onClick={() => void window.deepseekUI.openExternal(m.url)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-1 text-[11.5px] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <ExternalLink className="h-3 w-3 text-[var(--ink-secondary)]" />
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-3">
          {tab === 'history' ? (
            <div className="ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90"
              >
                关闭
              </button>
            </div>
          ) : step === 'edit' ? (
            <>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <Download className="h-3.5 w-3.5" />
                直接导出本地包
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-4 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handlePreview}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  预览将发送内容
                </button>
              </div>
            </>
          ) : step === 'preview' ? (
            <>
              <button
                type="button"
                onClick={() => setStep('edit')}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                返回修改
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyMarkdown()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  复制内容
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {preview?.relayConfigured ? '确认提交反馈' : '查看镜像与导出选项'}
                </button>
              </div>
            </>
          ) : (
            <div className="ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90"
              >
                完成
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
