import React, { useEffect, useState } from 'react'
import { LogOut, Minimize2, X } from 'lucide-react'

interface CloseConfirmModalProps {
  open: boolean
  onCancel: () => void
  onConfirm: (payload: { action: 'tray' | 'exit'; remember: boolean }) => void
}

export const CloseConfirmModal: React.FC<CloseConfirmModalProps> = ({
  open,
  onCancel,
  onConfirm
}) => {
  const [action, setAction] = useState<'tray' | 'exit'>('tray')
  const [remember, setRemember] = useState(false)

  useEffect(() => {
    if (open) {
      setAction('tray')
      setRemember(false)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCancel()
      } else if (e.key === 'Enter') {
        e.preventDefault()
        onConfirm({ action, remember })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, action, remember, onCancel, onConfirm])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-confirm-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 id="close-confirm-title" className="text-[15px] font-semibold">
            关闭 Deepseek Intelligent UI
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            aria-label="取消关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <p className="text-[12.5px] text-[var(--ink-secondary)]">
            请选择点击窗口右上角 × 时的操作：
          </p>

          <div className="space-y-2">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                action === 'tray'
                  ? 'border-[var(--ink-primary)] bg-[var(--bg-subtle)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-main)] hover:bg-[var(--bg-subtle)]/60'
              }`}
            >
              <input
                type="radio"
                name="close-action"
                checked={action === 'tray'}
                onChange={() => setAction('tray')}
                className="mt-1 h-4 w-4 accent-[var(--ink-primary)]"
              />
              <Minimize2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-primary)]" />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">
                  最小化到系统托盘
                </div>
                <div className="mt-0.5 text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                  隐藏至任务栏右下角继续后台运行，点击托盘图标随时恢复
                </div>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                action === 'exit'
                  ? 'border-[var(--ink-primary)] bg-[var(--bg-subtle)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-main)] hover:bg-[var(--bg-subtle)]/60'
              }`}
            >
              <input
                type="radio"
                name="close-action"
                checked={action === 'exit'}
                onChange={() => setAction('exit')}
                className="mt-1 h-4 w-4 accent-[var(--ink-primary)]"
              />
              <LogOut className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-primary)]" />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">
                  直接退出程序
                </div>
                <div className="mt-0.5 text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                  彻底关闭应用与后台进程
                </div>
              </div>
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 pt-1 text-[12px] text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--ink-primary)]"
            />
            <span>记住我的选择（可在「设置 → 窗口与后台」随时修改）</span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-4 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => onConfirm({ action, remember })}
            className="rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90"
          >
            确定
          </button>
        </div>
      </div>
    </div>
  )
}
