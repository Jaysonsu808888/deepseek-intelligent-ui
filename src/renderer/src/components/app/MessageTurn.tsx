import React, { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Brain,
  Camera,
  ChevronDown,
  ChevronRight,
  Code2,
  Eye,
  RotateCcw,
  Sparkles,
  Wrench
} from 'lucide-react'
import type { ChatMessage, MessageViewMode, ViewStateSnapshot } from '@shared/types'
import { compileMdxDil } from '@shared/ui-engine/streamingCompiler'
import { useMessageInteractiveState } from '@renderer/engine/stateStore'
import { RenderedCompiledDoc } from '@renderer/engine/rendererHost'

interface MessageTurnProps {
  message: ChatMessage
  isLatestInteractive?: boolean
  onStateSnapshotChange?: (messageId: string, snapshot: ViewStateSnapshot) => void
  onToast?: (msg: string) => void
}

export const MessageTurn: React.FC<MessageTurnProps> = ({
  message,
  onStateSnapshotChange,
  onToast
}) => {
  const [viewMode, setViewMode] = useState<MessageViewMode>('interactive')
  const [thinkingOpen, setThinkingOpen] = useState(false)
  const cardRef = useRef<HTMLDivElement | null>(null)

  const isStreaming =
    message.status === 'streaming' ||
    message.status === 'retrying' ||
    message.status === 'repairing'

  const compiled = useMemo(
    () => compileMdxDil(message.content, { isStreaming }),
    [message.content, isStreaming]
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
    return (
      <div className="flex justify-end">
        <div className="max-w-[78%]">
          <div className="rounded-2xl bg-[#F4F4F4] px-4 py-2.5 text-[14.5px] leading-relaxed text-[#111827] whitespace-pre-wrap">
            {message.content}
          </div>
          {message.attachedViewStateSummary && (
            <div className="mt-1 flex justify-end">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] text-[#6B7280]">
                已附带界面参数状态
              </span>
            </div>
          )}
        </div>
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
  const warningCount = allDiagnostics.filter((d) => d.severity === 'warning' || d.severity === 'error').length
  const hasInteractiveState = Object.keys(compiled.initialState).length > 0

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

  return (
    <div className="group w-full">
      {/* Assistant top meta & view switcher */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#6B7280]">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#111827] text-[10px] font-bold text-white">
            D
          </span>
          <span className="font-medium text-[#111827]">DeepSeek</span>
          {message.model && <span>{message.model}</span>}
          {message.reasoningEffort && (
            <span className="rounded border border-[#E5E7EB] px-1.5 py-0.2 uppercase text-[10px]">
              {message.reasoningEffort}
            </span>
          )}
          {message.isDemo && (
            <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[10.5px] font-medium text-[#4B5563]">
              离线演示样板
            </span>
          )}
          {message.repaired && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2 py-0.5 text-[10.5px] text-[#1D4ED8]">
              <Wrench className="h-3 w-3" />
              已自动修复 1 轮
            </span>
          )}
          {isStreaming && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10.5px] text-[#374151]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#111827]" />
              {message.statusNote || (message.status === 'repairing' ? '校验失败，正在自修复...' : '生成中...')}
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
              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]"
            >
              <RotateCcw className="h-3 w-3" />
              重置
            </button>
          )}
          <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('interactive')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                viewMode === 'interactive'
                  ? 'bg-white font-medium text-[#111827] shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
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
                  ? 'bg-white font-medium text-[#111827] shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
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
                  ? 'bg-white font-medium text-[#111827] shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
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
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]"
          >
            <Camera className="h-3 w-3" />
            导出
          </button>
        </div>
      </div>

      {/* Collapsible reasoning_content drawer */}
      {message.reasoningContent && (
        <div className="mb-3 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FAFAFA]">
          <button
            type="button"
            onClick={() => setThinkingOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3.5 py-2 text-[12px] font-medium text-[#4B5563] hover:text-[#111827]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5" />
              {isStreaming && !message.content ? '正在深度思考...' : '查看思考过程'}
            </span>
            {thinkingOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          {thinkingOpen && (
            <div className="max-h-64 overflow-y-auto border-t border-[#E5E7EB] bg-white px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#4B5563] whitespace-pre-wrap">
              {message.reasoningContent}
            </div>
          )}
        </div>
      )}

      {/* Downgrade alert banner */}
      {message.degraded && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] text-[#92400E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>已降级为纯文字展示：</strong>
            模型输出的交互组件在校验及 1 轮自动修复后仍有结构错误，为确保内容完整可读，已切换为降级 Markdown 渲染（可切至「诊断」标签查看详情）。
          </div>
        </div>
      )}

      {/* Error banner */}
      {message.status === 'error' && message.errorMessage && (
        <div className="mb-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B]">
          {message.errorMessage}
        </div>
      )}

      {/* Content Area */}
      <div ref={cardRef} className="rounded-xl bg-white py-0.5">
        {viewMode === 'interactive' && (
          <>
            {message.content ? (
              <RenderedCompiledDoc
                compiled={compiled}
                degraded={message.degraded}
                state={state}
                computed={computed}
                onSetState={setValue}
              />
            ) : isStreaming ? (
              <div className="py-3 text-[13.5px] text-[#6B7280]">正在等待模型输出正文...</div>
            ) : null}
          </>
        )}

        {viewMode === 'source' && (
          <pre className="max-h-[520px] overflow-auto rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 font-mono text-[12px] leading-relaxed text-[#111827] whitespace-pre-wrap">
            {message.content || '（空）'}
          </pre>
        )}

        {viewMode === 'diagnostics' && (
          <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 text-[12.5px]">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#374151]">
                已挂载组件：{compiled.usedComponents.length > 0 ? compiled.usedComponents.join(', ') : '纯 Markdown'}
              </span>
              <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#374151]">
                状态变量：{Object.keys(state).length} 个
              </span>
              <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#374151]">
                阻断错误：{compiled.hasBlockingErrors ? '是' : '否'}
              </span>
            </div>

            {hasInteractiveState && (
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
                <div className="mb-1 text-[11.5px] font-semibold text-[#374151]">
                  当前 view_state 快照（追问时会自动带给模型）
                </div>
                <pre className="overflow-x-auto font-mono text-[11.5px] text-[#1F2937]">
                  {JSON.stringify({ state, computed }, null, 2)}
                </pre>
              </div>
            )}

            {allDiagnostics.length === 0 ? (
              <div className="text-[#4B5563]">校验通过，无异常诊断记录。</div>
            ) : (
              <ul className="space-y-1.5">
                {allDiagnostics.map((d, i) => (
                  <li
                    key={i}
                    className={`rounded-lg border px-3 py-1.5 ${
                      d.severity === 'error'
                        ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                        : d.severity === 'warning'
                          ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                          : 'border-[#E5E7EB] bg-white text-[#4B5563]'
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
    </div>
  )
}
