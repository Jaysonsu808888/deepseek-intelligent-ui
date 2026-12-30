import React, { useEffect, useState } from 'react'
import { Camera, Download, ExternalLink, Loader2, Send, ShieldCheck, X } from 'lucide-react'
import type { FeedbackDraft, FeedbackPreview, ModelId, ReasoningEffortUI } from '@shared/types'

interface FeedbackModalProps {
  open: boolean
  currentModel: ModelId
  currentEffort: ReasoningEffortUI
  activeMessageStructure?: string
  onClose: () => void
  onToast: (msg: string) => void
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  currentModel,
  currentEffort,
  activeMessageStructure,
  onClose,
  onToast
}) => {
  const [step, setStep] = useState<'edit' | 'preview' | 'done'>('edit')
  const [category, setCategory] = useState<FeedbackDraft['category']>('bug')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [contact, setContact] = useState('')
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string>('')
  const [includeStructure, setIncludeStructure] = useState(false)
  const [preview, setPreview] = useState<FeedbackPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [resultMsg, setResultMsg] = useState('')
  const [resultUrl, setResultUrl] = useState<string | undefined>()

  useEffect(() => {
    if (open) {
      setStep('edit')
      setTitle('')
      setDescription('')
      setContact('')
      setScreenshotDataUrl('')
      setIncludeStructure(false)
      setPreview(null)
      setResultMsg('')
      setResultUrl(undefined)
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
      setStep('done')
    } finally {
      setBusy(false)
    }
  }

  const handleExport = async () => {
    const res = await window.deepseekUI.exportFeedbackBundle(buildDraft())
    if (res.saved) {
      onToast(`已导出脱敏反馈包：${res.path}`)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">
            {step === 'edit' ? '意见反馈' : step === 'preview' ? '发送前预览（已自动脱敏）' : '反馈处理结果'}
          </h2>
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
          {step === 'edit' && (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--ink-secondary)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--ink-primary)]" />
                <span>
                  不会收集你的 API Key 与聊天原文（除非你主动勾选）。下一步会展示完整发送内容供你预览确认。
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
                  placeholder="GitHub ID 或其他非敏感联系信息"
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
            </>
          )}

          {step === 'preview' && preview && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--ink-primary)]">
                <strong>标题：</strong>
                {preview.title}
              </div>
              <pre className="max-h-60 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-3 font-mono text-[11.5px] leading-relaxed text-[var(--ink-primary)] whitespace-pre-wrap">
                {preview.markdownBody}
              </pre>
              {!preview.relayConfigured && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#2C2314] dark:text-[#FCD34D]">
                  当前安装包尚未配置中转服务地址（Token 不会打包进客户端）。点击确认后将生成预填内容的 GitHub Issue 链接，你也可以导出本地反馈包。
                </div>
              )}
            </div>
          )}

          {step === 'done' && (
            <div className="space-y-3 py-2">
              <p className="text-[13.5px] leading-relaxed text-[var(--ink-primary)]">{resultMsg}</p>
              <div className="flex flex-wrap gap-2">
                {resultUrl && (
                  <button
                    type="button"
                    onClick={() => void window.deepseekUI.openExternal(resultUrl)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-2 text-[12.5px] font-medium text-[var(--accent-fg)] hover:opacity-90"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    打开 GitHub Issue
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-4 py-2 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出本地反馈包
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-3">
          {step === 'edit' ? (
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
              <button
                type="button"
                onClick={handleSubmit}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                {preview?.relayConfigured ? '确认提交反馈' : '生成预填 Issue 链接'}
              </button>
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
