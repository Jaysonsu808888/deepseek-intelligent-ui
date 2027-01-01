import React from 'react'
import { Download, ExternalLink, RefreshCw, ShieldCheck, X } from 'lucide-react'
import type { UpdateState } from '@shared/types'
import { MarkdownBlock } from '@renderer/components/catalog/RichBlocks'

interface UpdateModalProps {
  open: boolean
  updateState: UpdateState
  onClose: () => void
  onCheckAgain: () => void
  onDownload: () => void
  onInstall: () => void
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatSpeed(bps?: number): string {
  if (!bps || bps <= 0) return ''
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(0)} KB/s`
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  updateState,
  onClose,
  onCheckAgain,
  onDownload,
  onInstall
}) => {
  if (!open) return null

  const links = updateState.downloadLinks || []
  const mirrorLinks = links.filter((l) => l.kind !== 'page' && l.mirror)
  const directLinks = links.filter((l) => l.kind !== 'page' && !l.mirror)
  const pageLinks = links.filter((l) => l.kind === 'page')
  const showManualSection =
    links.length > 0 &&
    (updateState.status === 'available' ||
      updateState.status === 'error' ||
      updateState.isPortable ||
      updateState.status === 'not-available')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">软件更新</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
            aria-label="关闭更新弹窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[12.5px]">
            <span className="text-[var(--ink-secondary)] tabular-nums">
              当前版本 <strong className="text-[var(--ink-primary)]">v{updateState.currentVersion}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              {updateState.isPortable && (
                <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E] dark:border-[#78350F] dark:bg-[#2C2314] dark:text-[#FCD34D]">
                  便携版（免安装）
                </span>
              )}
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                {updateState.channel === 'beta' ? 'Beta 通道' : 'Stable 通道'}
              </span>
            </div>
          </div>

          {updateState.announcement && (
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-[12px] text-[#1E3A8A] dark:border-[#1E3A8A] dark:bg-[#172554] dark:text-[#BFDBFE]">
              {updateState.announcement}
            </div>
          )}

          {(updateState.activeSourceLabel || updateState.checkedAt) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#059669] dark:text-[#34D399]" />
                {updateState.activeSourceLabel
                  ? `来源：${updateState.activeSourceLabel}`
                  : '中国大陆多节点自动优选'}
              </span>
              {updateState.checkedAt && (
                <span className="tabular-nums">
                  检测于 {new Date(updateState.checkedAt).toLocaleTimeString('zh-CN', { hour12: false })}
                </span>
              )}
            </div>
          )}

          {updateState.status === 'checking' && (
            <div className="flex items-center gap-2 text-[var(--ink-secondary)]">
              <RefreshCw className="h-4 w-4 animate-spin" />
              正在通过国内加速 CDN 检查最新版本...
            </div>
          )}

          {updateState.status === 'not-available' && (
            <p className="text-[var(--ink-primary)]">当前已是最新版本，无需更新。</p>
          )}

          {updateState.status === 'dev-mode' && (
            <p className="text-[var(--ink-secondary)]">
              {updateState.error || '当前处于开发模式，打包安装后自动连接国内 CDN 与多镜像源检查更新。'}
            </p>
          )}

          {(updateState.status === 'available' ||
            updateState.status === 'downloading' ||
            updateState.status === 'downloaded') && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-[14px] font-semibold text-[var(--ink-primary)] tabular-nums">
                  发现新版本 v{updateState.version}
                </div>
                {updateState.fileSize ? (
                  <span className="text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                    体积约 {formatSize(updateState.fileSize)}
                  </span>
                ) : null}
              </div>

              {updateState.releaseNotes && (
                <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[12.5px]">
                  <MarkdownBlock text={updateState.releaseNotes} />
                </div>
              )}

              {updateState.sha512 && (
                <div className="truncate rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[10.5px] text-[var(--ink-secondary)]">
                  SHA-512 校验：{updateState.sha512.slice(0, 36)}...
                </div>
              )}

              {updateState.isPortable && updateState.status === 'available' && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#2C2314] dark:text-[#FCD34D]">
                  便携版暂不支持原地自动覆盖，请点击下方「国内加速手动下载通道」获取新版 Portable 或 NSIS 安装版。
                </div>
              )}

              {updateState.status === 'downloading' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[12px] text-[var(--ink-secondary)] tabular-nums">
                    <span>
                      正在高速下载...{' '}
                      {updateState.bytesPerSecond ? formatSpeed(updateState.bytesPerSecond) : ''}
                    </span>
                    <span>
                      {updateState.total
                        ? `${formatSize(updateState.transferred)} / ${formatSize(updateState.total)} · `
                        : ''}
                      {updateState.percent ?? 0}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full bg-[var(--accent-bg)] transition-all"
                      style={{ width: `${updateState.percent ?? 0}%` }}
                    />
                  </div>
                </div>
              )}

              {updateState.status === 'downloaded' && (
                <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-[12.5px] text-[var(--ink-primary)]">
                  安装包已下载并校验完成，点击「立即重启并更新」即可完成升级。
                </div>
              )}
            </div>
          )}

          {updateState.error && updateState.status !== 'dev-mode' && (
            <div className="space-y-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2F1A1A] dark:text-[#FCA5A5]">
              <div>{updateState.error}</div>
            </div>
          )}

          {showManualSection && (
            <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[12px] font-semibold text-[var(--ink-primary)]">
                国内加速手动下载通道（免登录）
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {mirrorLinks.slice(0, 4).map((link) => (
                  <button
                    key={link.url}
                    type="button"
                    onClick={() => void window.deepseekUI.openExternal(link.url)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-1.5 text-left text-[11.5px] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="truncate">{link.label}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-[var(--ink-secondary)]" />
                  </button>
                ))}
              </div>
              {(directLinks.length > 0 || pageLinks.length > 0) && (
                <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px] text-[var(--ink-secondary)]">
                  {directLinks.slice(0, 2).map((link) => (
                    <button
                      key={link.url}
                      type="button"
                      onClick={() => void window.deepseekUI.openExternal(link.url)}
                      className="inline-flex items-center gap-0.5 hover:text-[var(--ink-primary)] hover:underline"
                    >
                      {link.label}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  ))}
                  {pageLinks.slice(0, 2).map((link) => (
                    <button
                      key={link.url}
                      type="button"
                      onClick={() => void window.deepseekUI.openExternal(link.url)}
                      className="inline-flex items-center gap-0.5 hover:text-[var(--ink-primary)] hover:underline"
                    >
                      {link.label}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={() => void window.deepseekUI.openExternal(updateState.manualDownloadUrl)}
            className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            打开发布页
          </button>

          <div className="flex gap-2">
            {updateState.status === 'downloaded' ? (
              <button
                type="button"
                onClick={onInstall}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                立即重启并更新
              </button>
            ) : updateState.status === 'available' &&
              !updateState.isPortable &&
              updateState.activeSourceUrl &&
              !updateState.error ? (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                立即下载更新
              </button>
            ) : (
              <button
                type="button"
                onClick={onCheckAgain}
                disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                重新检查
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
