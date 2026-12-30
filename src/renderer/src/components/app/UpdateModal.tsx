import React from 'react'
import { Download, ExternalLink, RefreshCw, X } from 'lucide-react'
import type { UpdateState } from '@shared/types'
import { MarkdownBlock } from '@renderer/components/catalog/RichBlocks'

interface UpdateModalProps {
  open: boolean
  updateState: UpdateState
  onClose: () => void
  onCheckAgain: () => void
  onInstall: () => void
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  updateState,
  onClose,
  onCheckAgain,
  onInstall
}) => {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-[480px] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-[#111827]">软件更新</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F3F4F6]"
            aria-label="关闭更新弹窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4 text-[13px]">
          <div className="flex items-center justify-between rounded-xl bg-[#FAFAFA] px-3.5 py-2.5 text-[12.5px]">
            <span className="text-[#4B5563]">
              当前版本 <strong className="text-[#111827]">v{updateState.currentVersion}</strong>
            </span>
            <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#374151]">
              {updateState.channel === 'beta' ? 'Beta 通道' : 'Stable 通道'}
            </span>
          </div>

          {updateState.status === 'checking' && (
            <div className="flex items-center gap-2 text-[#4B5563]">
              <RefreshCw className="h-4 w-4 animate-spin" />
              正在检查 GitHub Releases 最新版本...
            </div>
          )}

          {updateState.status === 'not-available' && (
            <p className="text-[#111827]">当前已是最新版本，无需更新。</p>
          )}

          {updateState.status === 'dev-mode' && (
            <p className="text-[#4B5563]">
              {updateState.error || '当前处于开发模式，安装打包版本后可自动连接 GitHub Releases。'}
            </p>
          )}

          {(updateState.status === 'available' ||
            updateState.status === 'downloading' ||
            updateState.status === 'downloaded') && (
            <div className="space-y-3">
              <div className="text-[14px] font-semibold text-[#111827]">
                发现新版本 v{updateState.version}
              </div>

              {updateState.releaseNotes && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-[12.5px]">
                  <MarkdownBlock text={updateState.releaseNotes} />
                </div>
              )}

              {updateState.status === 'downloading' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[12px] text-[#4B5563] tabular-nums">
                    <span>后台下载中...</span>
                    <span>{updateState.percent ?? 0}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#F3F4F6]">
                    <div
                      className="h-full bg-[#111827] transition-all"
                      style={{ width: `${updateState.percent ?? 0}%` }}
                    />
                  </div>
                </div>
              )}

              {updateState.status === 'downloaded' && (
                <div className="rounded-xl bg-[#F3F4F6] px-3 py-2 text-[12.5px] text-[#111827]">
                  安装包已下载完成，点击「立即重启并更新」即可完成升级。
                </div>
              )}
            </div>
          )}

          {updateState.status === 'error' && (
            <div className="space-y-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] text-[#991B1B]">
              <div>{updateState.error}</div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-[#FAFAFA] px-5 py-3">
          <button
            type="button"
            onClick={() => void window.deepseekUI.openExternal(updateState.manualDownloadUrl)}
            className="inline-flex items-center gap-1 text-[12px] text-[#4B5563] hover:text-[#111827]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            手动下载页面
          </button>

          <div className="flex gap-2">
            {updateState.status === 'downloaded' ? (
              <button
                type="button"
                onClick={onInstall}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#1F2937]"
              >
                <Download className="h-3.5 w-3.5" />
                立即重启并更新
              </button>
            ) : (
              <button
                type="button"
                onClick={onCheckAgain}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
              >
                重新检查
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#111827] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#1F2937]"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
