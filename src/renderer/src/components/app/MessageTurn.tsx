import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Brain,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  FileText,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wrench,
  X
} from 'lucide-react'
import type { ChatMessage, MessageViewMode, ViewStateSnapshot } from '@shared/types'
import { compileMdxDil } from '@shared/ui-engine/streamingCompiler'
import { evaluateCompiledDocument } from '@shared/ui-engine/evaluator'
import { useMessageInteractiveState } from '@renderer/engine/stateStore'
import { RenderedCompiledDoc } from '@renderer/engine/rendererHost'

const LiveDurationText: React.FC<{ startedAt: number; active: boolean }> = ({
  startedAt,
  active
}) => {
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setTick(Date.now()), 100)
    return () => clearInterval(timer)
  }, [active])
  const sec = Math.max(0, tick - startedAt) / 1000
  return <>{sec.toFixed(1)}s</>
}

interface MessageTurnProps {
  message: ChatMessage
  isLatestInteractive?: boolean
  isDark?: boolean
  oriQuestion?: string
  imageSearchEnabled?: boolean
  onStateSnapshotChange?: (messageId: string, snapshot: ViewStateSnapshot) => void
  onRegenerate?: (messageId: string) => void
  onToast?: (msg: string) => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const MessageTurn: React.FC<MessageTurnProps> = ({
  message,
  isDark = false,
  oriQuestion,
  imageSearchEnabled = true,
  onStateSnapshotChange,
  onRegenerate,
  onToast
}) => {
  const [viewMode, setViewMode] = useState<MessageViewMode>('interactive')
  const [thinkingOpen, setThinkingOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [previewImage, setPreviewImage] = useState<{ name: string; dataUrl: string } | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)

  const isStreaming =
    message.status === 'streaming' ||
    message.status === 'retrying' ||
    message.status === 'repairing'

  const compiled = useMemo(
    () => compileMdxDil(message.content, { isStreaming }),
    [message.content, isStreaming]
  )
  const evaluation = useMemo(
    () => (isStreaming ? null : evaluateCompiledDocument(compiled)),
    [compiled, isStreaming]
  )

  const { state, computed, sandboxError, setValue, reset, dirtyCount } =
    useMessageInteractiveState(
      compiled.initialState,
      compiled.computedCode,
      message.viewState?.state,
      (s, c) => {
        if (Object.keys(s).length > 0 || Object.keys(c).length > 0) {
          onStateSnapshotChange?.(message.id, {
            state: s,
            computed: c,
            updatedAt: Date.now()
          })
        }
      }
    )

  if (message.role === 'user') {
    const attachments = message.attachments || []
    const images = attachments.filter((a) => a.kind === 'image' && a.dataUrl)
    const docs = attachments.filter((a) => a.kind === 'document')

    return (
      <div className="flex justify-end">
        <div className="max-w-[78%] space-y-1.5">
          {images.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setPreviewImage({ name: img.name, dataUrl: img.dataUrl! })}
                  title={`点击放大：${img.name}`}
                  className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] transition-opacity hover:opacity-90"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="max-h-40 max-w-[220px] object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {docs.length > 0 && (
            <div className="flex flex-wrap justify-end gap-1.5">
              {docs.map((doc) => (
                <div
                  key={doc.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11.5px] text-[var(--ink-primary)]"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
                  <span className="truncate font-medium">{doc.name}</span>
                  <span className="shrink-0 text-[10.5px] text-[var(--ink-secondary)]">
                    {doc.pageCount ? `${doc.pageCount} 页 · ` : ''}
                    {formatBytes(doc.sizeBytes)}
                    {doc.truncated ? ' · 已截断' : ''}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl bg-[var(--bg-bubble)] px-4 py-2.5 text-[14.5px] leading-relaxed text-[var(--ink-primary)] whitespace-pre-wrap">
            {message.content}
          </div>

          {message.attachedViewStateSummary && (
            <div className="flex justify-end">
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                已附带界面参数状态
              </span>
            </div>
          )}
        </div>

        {previewImage && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-xs"
          >
            <div
              className="relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-2 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="absolute right-3 top-3 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
                title="关闭预览"
              >
                <X className="h-4 w-4" />
              </button>
              <img
                src={previewImage.dataUrl}
                alt={previewImage.name}
                className="max-h-[82vh] max-w-[85vw] rounded-xl object-contain"
              />
              <div className="px-2 pt-2 text-center text-[12px] text-[var(--ink-secondary)]">
                {previewImage.name}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  const allDiagnostics = [
    ...(compiled.diagnostics || []),
    ...(message.diagnostics || []),
    ...(sandboxError
      ? [
          {
            code: 'SANDBOX_ERROR' as const,
            severity: 'error' as const,
            message: `QuickJS 沙箱错误：${sandboxError}`
          }
        ]
      : [])
  ]
  const warningCount = allDiagnostics.filter(
    (d) => d.severity === 'warning' || d.severity === 'error'
  ).length
  const hasInteractiveState = Object.keys(compiled.initialState).length > 0
  const displayedModel = message.effectiveModel || message.model
  const modelSwitched = Boolean(message.effectiveModel && message.model && message.effectiveModel !== message.model)

  const handleExportPng = async () => {
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    try {
      const res = await window.deepseekUI.captureRectPng(
        {
          x: Math.max(0, rect.left - 8),
          y: Math.max(0, rect.top - 8),
          width: rect.width + 16,
          height: rect.height + 16
        },
        `deepseek-intelligent-ui-${message.id.slice(-8)}.png`
      )
      if (res.saved) {
        onToast?.(`已导出截图：${res.path}`)
      }
    } catch {
      onToast?.('导出截图失败，请稍后重试')
    }
  }

  const handleCopyFull = async () => {
    const textToCopy = (compiled.fallbackMarkdown || message.content || '').trim()
    if (!textToCopy) return
    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopied(true)
      onToast?.('已复制回答全文')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      onToast?.('复制失败，请手动选中复制')
    }
  }

  return (
    <div className="group w-full">
      {/* Assistant top meta & view switcher */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--ink-secondary)]">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[10px] font-bold text-[var(--accent-fg)]">
            D
          </span>
          <span className="font-medium text-[var(--ink-primary)]">DeepSeek</span>
          {displayedModel && <span>{displayedModel}</span>}
          {modelSwitched && (
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              图片自动切换
            </span>
          )}
          {message.reasoningEffort && (
            <span className="rounded border border-[var(--border-hairline)] px-1.5 py-0.2 uppercase text-[10px]">
              {message.reasoningEffort}
            </span>
          )}
          {message.isDemo && (
            <span className="rounded-full bg-[var(--bg-bubble)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)]">
              离线演示样板
            </span>
          )}
          {message.repaired && (
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Wrench className="h-3 w-3" />
              已自动修复 1 轮
            </span>
          )}
          {isStreaming && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-bubble)] px-2 py-0.5 text-[10.5px] text-[var(--ink-primary)] tabular-nums">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent-bg)]" />
              {message.statusNote ||
                (message.status === 'repairing' ? (
                  '校验失败，正在自修复...'
                ) : message.reasoningContent && !message.content ? (
                  <>
                    深度思考中 ·{' '}
                    {message.thinkingMs !== undefined ? (
                      `${(message.thinkingMs / 1000).toFixed(1)}s`
                    ) : (
                      <LiveDurationText
                        startedAt={message.thinkingStartedAt ?? message.createdAt}
                        active={isStreaming}
                      />
                    )}
                  </>
                ) : (
                  <>
                    生成中 · <LiveDurationText startedAt={message.createdAt} active={isStreaming} />
                  </>
                ))}
            </span>
          )}
          {!isStreaming && message.elapsedMs ? (
            <span className="tabular-nums">{(message.elapsedMs / 1000).toFixed(1)}s</span>
          ) : null}
        </div>

        {/* View switcher + reset + PNG export */}
        <div className="flex items-center gap-1.5 opacity-90 transition-opacity group-hover:opacity-100">
          {hasInteractiveState && dirtyCount > 0 && (
            <button
              type="button"
              onClick={reset}
              title="重置滑杆到默认值"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              重置
            </button>
          )}
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('interactive')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                viewMode === 'interactive'
                  ? 'bg-[var(--bg-main)] font-medium text-[var(--ink-primary)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Eye className="h-3 w-3" />
              交互
            </button>
            <button
              type="button"
              onClick={() => setViewMode('source')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                viewMode === 'source'
                  ? 'bg-[var(--bg-main)] font-medium text-[var(--ink-primary)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Code2 className="h-3 w-3" />
              源码
            </button>
            <button
              type="button"
              onClick={() => setViewMode('diagnostics')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                viewMode === 'diagnostics'
                  ? 'bg-[var(--bg-main)] font-medium text-[var(--ink-primary)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              诊断{warningCount > 0 ? ` (${warningCount})` : ''}
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportPng}
            title="导出当前回答卡片 PNG 截图"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <Camera className="h-3 w-3" />
            导出
          </button>
        </div>
      </div>

      {/* Collapsible reasoning_content drawer */}
      {message.reasoningContent && (
        <div className="mb-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
          <button
            type="button"
            onClick={() => setThinkingOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3.5 py-2 text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Brain className={`h-3.5 w-3.5 ${isStreaming && !message.content ? 'animate-pulse' : ''}`} />
              {isStreaming && !message.content ? (
                <>
                  正在深度思考 ·{' '}
                  {message.thinkingMs !== undefined ? (
                    `${(message.thinkingMs / 1000).toFixed(1)}s`
                  ) : (
                    <LiveDurationText
                      startedAt={message.thinkingStartedAt ?? message.createdAt}
                      active={isStreaming}
                    />
                  )}
                </>
              ) : message.thinkingMs ? (
                `已深度思考 ${(message.thinkingMs / 1000).toFixed(1)}s · 查看思考过程`
              ) : (
                '查看思考过程'
              )}
            </span>
            {thinkingOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          {thinkingOpen && (
            <div className="max-h-64 overflow-y-auto border-t border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--ink-secondary)] whitespace-pre-wrap">
              {message.reasoningContent}
            </div>
          )}
        </div>
      )}

      {/* Downgrade alert banner */}
      {message.degraded && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>已降级为纯文字展示：</strong>
            模型输出的交互组件在校验及 1 轮自动修复后仍有结构错误，为确保内容完整可读，已切换为降级 Markdown 渲染（可切至「诊断」标签查看详情）。
          </div>
        </div>
      )}

      {/* Error banner */}
      {message.status === 'error' && message.errorMessage && (
        <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          {message.errorMessage}
        </div>
      )}

      {/* Content Area */}
      <div ref={cardRef} className="rounded-xl bg-[var(--bg-main)] py-0.5">
        {viewMode === 'interactive' && (
          <>
            {message.content ? (
              <RenderedCompiledDoc
                compiled={compiled}
                degraded={message.degraded}
                state={state}
                computed={computed}
                isDark={isDark}
                isStreaming={isStreaming}
                oriQuestion={oriQuestion}
                imageSearchEnabled={imageSearchEnabled}
                onSetState={setValue}
              />
            ) : isStreaming ? (
              <div className="py-3 text-[13.5px] text-[var(--ink-secondary)]">
                正在等待模型输出正文...
              </div>
            ) : null}
          </>
        )}

        {viewMode === 'source' && (
          <pre className="max-h-[520px] overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 font-mono text-[12px] leading-relaxed text-[var(--ink-primary)] whitespace-pre-wrap">
            {message.content || '（空）'}
          </pre>
        )}

        {viewMode === 'diagnostics' && (
          <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-[12.5px]">
            <div className="flex flex-wrap items-center gap-2">
              {evaluation && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-semibold tabular-nums ${
                    evaluation.score >= 90
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : evaluation.score >= 70
                        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
                  }`}
                >
                  可靠性评分 {evaluation.score}/100
                </span>
              )}
              {typeof message.firstTokenMs === 'number' && (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-0.5 tabular-nums text-[var(--ink-primary)]">
                  首字延迟 {(message.firstTokenMs / 1000).toFixed(2)}s
                </span>
              )}
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-0.5 text-[var(--ink-primary)]">
                已挂载组件：
                {compiled.usedComponents.length > 0 ? compiled.usedComponents.join(', ') : '纯 Markdown'}
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-0.5 text-[var(--ink-primary)]">
                状态变量：{Object.keys(state).length} 个
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-0.5 text-[var(--ink-primary)]">
                阻断错误：{compiled.hasBlockingErrors ? '是' : '否'}
              </span>
            </div>

            {evaluation && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {(
                  [
                    ['解析', evaluation.checks.parseOk],
                    ['渲染', evaluation.checks.rootRendered],
                    ['引用', evaluation.checks.referencesResolved],
                    ['布局', evaluation.checks.layoutCompliant],
                    ['视觉', evaluation.checks.visualSafety]
                  ] as const
                ).map(([label, ok]) => (
                  <span
                    key={label}
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      ok
                        ? 'border-emerald-200/80 bg-emerald-50/70 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                    }`}
                  >
                    {ok ? '✓' : '!' } {label}
                  </span>
                ))}
              </div>
            )}

            {hasInteractiveState && (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] p-3">
                <div className="mb-1 text-[11.5px] font-semibold text-[var(--ink-primary)]">
                  当前 view_state 快照（追问时会自动带给模型）
                </div>
                <pre className="overflow-x-auto font-mono text-[11.5px] text-[var(--ink-secondary)]">
                  {JSON.stringify({ state, computed }, null, 2)}
                </pre>
              </div>
            )}

            {allDiagnostics.length === 0 ? (
              <div className="text-[var(--ink-secondary)]">校验通过，无异常诊断记录。</div>
            ) : (
              <ul className="space-y-1.5">
                {allDiagnostics.map((d, i) => (
                  <li
                    key={i}
                    className={`rounded-lg border px-3 py-1.5 ${
                      d.severity === 'error'
                        ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200'
                        : d.severity === 'warning'
                          ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <span className="mr-2 font-mono text-[11px] font-semibold">[{d.code}]</span>
                    {d.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Completion status footer bar */}
      {message.status === 'done' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)]/60 pt-2 text-[11.5px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {message.isDemo ? (
              <span>离线演示已就绪</span>
            ) : message.elapsedMs ? (
              <span className="tabular-nums">
                回答已生成完毕 · 耗时 {(message.elapsedMs / 1000).toFixed(1)}s
              </span>
            ) : (
              <span>回答已生成完毕</span>
            )}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleCopyFull()}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              title="复制回答全文"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? '已复制' : '复制全文'}</span>
            </button>
            {!message.isDemo && onRegenerate && (
              <button
                type="button"
                onClick={() => onRegenerate(message.id)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                title="重新生成本条回答"
              >
                <RefreshCw className="h-3 w-3" />
                <span>重新生成</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
