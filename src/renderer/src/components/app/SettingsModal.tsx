import React, { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Minus,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  X,
  ZoomIn
} from 'lucide-react'
import type {
  ApiKeyStatus,
  AppRuntimeInfo,
  AppSettings,
  CloseBehavior,
  ImageSearchProvider,
  SerperKeyStatus,
  ThemeMode,
  UpdateChannel,
  UpdateSourceMode,
  UpdateSourceProbeResult,
  UserBalanceResponse
} from '@shared/types'

interface SettingsModalProps {
  open: boolean
  settings: AppSettings
  keyStatus: ApiKeyStatus
  serperKeyStatus: SerperKeyStatus
  runtimeInfo: AppRuntimeInfo | null
  balance: UserBalanceResponse | null
  onClose: () => void
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>
  onKeyChanged: (status: ApiKeyStatus) => void
  onSerperKeyChanged: (status: SerperKeyStatus) => void
  onRefreshBalance: () => Promise<void>
  onCheckUpdates: () => Promise<void>
  onToast: (msg: string) => void
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  keyStatus,
  serperKeyStatus,
  runtimeInfo,
  balance,
  onClose,
  onSaveSettings,
  onKeyChanged,
  onSerperKeyChanged,
  onRefreshBalance,
  onCheckUpdates,
  onToast
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [serperKeyInput, setSerperKeyInput] = useState('')
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl)
  const [relayUrl, setRelayUrl] = useState(settings.feedbackRelayUrl)
  const [relaySecret, setRelaySecret] = useState(settings.feedbackAppSecret || '')
  const [updateChannel, setUpdateChannel] = useState<UpdateChannel>(settings.updateChannel)
  const [updateSourceMode, setUpdateSourceMode] = useState<UpdateSourceMode>(
    settings.updateSourceMode || 'china-auto'
  )
  const [updateFeedUrl, setUpdateFeedUrl] = useState(settings.updateFeedUrl || '')
  const [probing, setProbing] = useState(false)
  const [probeResults, setProbeResults] = useState<UpdateSourceProbeResult[]>([])
  const [theme, setTheme] = useState<ThemeMode>(settings.theme || 'light')
  const [pageZoom, setPageZoom] = useState<number>(settings.pageZoom ?? 100)
  const [imageSearchEnabled, setImageSearchEnabled] = useState<boolean>(
    settings.imageSearchEnabled ?? true
  )
  const [imageSearchProvider, setImageSearchProvider] = useState<ImageSearchProvider>(
    settings.imageSearchProvider || 'auto'
  )
  const [closeBehavior, setCloseBehavior] = useState<CloseBehavior>(
    settings.closeBehavior || (settings.closeToTray ? 'tray' : 'ask')
  )
  const [telemetryEnabled, setTelemetryEnabled] = useState(settings.telemetryEnabled)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setBaseUrl(settings.baseUrl)
      setRelayUrl(settings.feedbackRelayUrl)
      setRelaySecret(settings.feedbackAppSecret || '')
      setUpdateChannel(settings.updateChannel)
      setUpdateSourceMode(settings.updateSourceMode || 'china-auto')
      setUpdateFeedUrl(settings.updateFeedUrl || '')
      setProbeResults([])
      setTheme(settings.theme || 'light')
      setPageZoom(settings.pageZoom ?? 100)
      setImageSearchEnabled(settings.imageSearchEnabled ?? true)
      setImageSearchProvider(settings.imageSearchProvider || 'auto')
      setCloseBehavior(settings.closeBehavior || (settings.closeToTray ? 'tray' : 'ask'))
      setTelemetryEnabled(settings.telemetryEnabled)
      setApiKeyInput('')
      setSerperKeyInput('')
      setTestResult(null)
    }
  }, [open, settings])

  if (!open) return null

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return
    const next = await window.deepseekUI.saveApiKey(apiKeyInput.trim())
    onKeyChanged(next)
    setApiKeyInput('')
    setTestResult({ ok: true, msg: `API Key 已本机加密保存（${next.masked}）` })
    void onRefreshBalance()
  }

  const handleClearKey = async () => {
    const next = await window.deepseekUI.clearApiKey()
    onKeyChanged(next)
    setTestResult({ ok: true, msg: '已清除本机保存的 API Key' })
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await window.deepseekUI.testConnection(apiKeyInput.trim() || undefined, baseUrl)
      if (res.ok) {
        const bal = res.primaryCny ? `CNY 余额 ¥${res.primaryCny.total_balance}` : '连通正常'
        setTestResult({ ok: true, msg: `连接成功！${bal}` })
      } else {
        setTestResult({ ok: false, msg: res.error || '连接失败' })
      }
    } finally {
      setTesting(false)
    }
  }

  const handleSelectTheme = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme)
    await onSaveSettings({ theme: nextTheme })
  }

  const handleChangeZoom = async (rawZoom: number) => {
    const clamped = Math.min(150, Math.max(75, Math.round(rawZoom / 5) * 5))
    setPageZoom(clamped)
    await onSaveSettings({ pageZoom: clamped })
  }

  const handleSaveSerperKey = async () => {
    if (!serperKeyInput.trim()) return
    const next = await window.deepseekUI.saveSerperKey(serperKeyInput.trim())
    onSerperKeyChanged(next)
    setSerperKeyInput('')
    onToast(`Serper Key 已本机加密保存（${next.masked}）`)
  }

  const handleClearSerperKey = async () => {
    const next = await window.deepseekUI.clearSerperKey()
    onSerperKeyChanged(next)
    onToast('已清除 Serper Key')
  }

  const handleClearImageCache = async () => {
    const res = await window.deepseekUI.clearImageCache()
    onToast(`已清理 ${res.removed} 个配图缓存文件`)
  }

  const handleSaveAll = async () => {
    setSaving(true)
    try {
      if (apiKeyInput.trim()) {
        const nextKey = await window.deepseekUI.saveApiKey(apiKeyInput.trim())
        onKeyChanged(nextKey)
        setApiKeyInput('')
      }
      if (serperKeyInput.trim()) {
        const nextSerper = await window.deepseekUI.saveSerperKey(serperKeyInput.trim())
        onSerperKeyChanged(nextSerper)
        setSerperKeyInput('')
      }
      await onSaveSettings({
        baseUrl: baseUrl.trim() || 'https://api.deepseek.com',
        feedbackRelayUrl: relayUrl.trim(),
        feedbackAppSecret: relaySecret.trim(),
        updateChannel,
        updateSourceMode,
        updateFeedUrl: updateFeedUrl.trim(),
        theme,
        pageZoom,
        imageSearchEnabled,
        imageSearchProvider,
        closeBehavior,
        closeToTray: closeBehavior === 'tray',
        telemetryEnabled
      })
      onToast('设置已保存')
      void onRefreshBalance()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            aria-label="关闭设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4 text-[13px]">
          {/* Appearance / Theme */}
          <section className="space-y-2.5">
            <div className="font-semibold text-[var(--ink-primary)]">外观主题</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-hairline)]">
              {(
                [
                  ['light', '浅色', Sun],
                  ['dark', '深色', Moon],
                  ['system', '跟随系统', Monitor]
                ] as const
              ).map(([id, label, Icon]) => {
                const active = theme === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => void handleSelectTheme(id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                )
              })}
            </div>
            <p className="text-[11.5px] text-[var(--ink-secondary)]">
              切换即时生效；深色模式采用 ChatGPT 灰黑配色（#212121 / #171717）。
            </p>
          </section>

          <hr className="border-[var(--border-hairline)]" />

          {/* Page Zoom */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                <ZoomIn className="h-4 w-4" />
                页面缩放
              </div>
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-[12.5px] font-semibold text-[var(--ink-primary)]">
                  {pageZoom}%
                </span>
                <button
                  type="button"
                  disabled={pageZoom === 100}
                  onClick={() => void handleChangeZoom(100)}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] disabled:opacity-45"
                >
                  重置
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={pageZoom <= 75}
                onClick={() => void handleChangeZoom(pageZoom - 5)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
                aria-label="缩小页面"
                title="缩小 5%"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={75}
                max={150}
                step={5}
                value={pageZoom}
                onChange={(e) => void handleChangeZoom(Number(e.target.value))}
                aria-label="页面缩放比例"
                className="h-1.5 flex-1 cursor-pointer accent-[var(--ink-primary)]"
              />
              <button
                type="button"
                disabled={pageZoom >= 150}
                onClick={() => void handleChangeZoom(pageZoom + 5)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
                aria-label="放大页面"
                title="放大 5%"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
              {[85, 100, 110, 125, 140].map((preset) => {
                const active = pageZoom === preset
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => void handleChangeZoom(preset)}
                    className={`rounded-lg py-1 text-[11.5px] font-medium tabular-nums transition-colors ${
                      active
                        ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {preset}%
                  </button>
                )
              })}
            </div>

            <p className="text-[11.5px] text-[var(--ink-secondary)]">
              调整即时生效并自动保存；快捷键 Ctrl + + 放大、Ctrl + - 缩小、Ctrl + 0 重置为 100%。
            </p>
          </section>

          <hr className="border-[var(--border-hairline)]" />

          {/* DeepSeek API Key */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                <KeyRound className="h-4 w-4" />
                DeepSeek API Key
              </div>
              <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--ink-secondary)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {keyStatus.encryptionAvailable ? 'Windows DPAPI 加密存储' : '仅存本机'}
              </span>
            </div>

            {keyStatus.configured && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[12.5px]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[var(--ink-primary)]" />
                  <span className="font-mono">{keyStatus.masked}</span>
                  <span className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                    {keyStatus.source === 'env' ? '环境变量' : '本机加密'}
                  </span>
                </div>
                {keyStatus.source === 'stored' && (
                  <button
                    type="button"
                    onClick={handleClearKey}
                    className="inline-flex items-center gap-1 text-[11.5px] text-[var(--ink-secondary)] hover:text-[#EF4444]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    清除
                  </button>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  keyStatus.configured ? '输入新 Key 以覆盖保存（sk-...）' : '在此粘贴你的 DeepSeek API Key（sk-...）'
                }
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-2 text-[13px] text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
              />
              {apiKeyInput.trim() && (
                <button
                  type="button"
                  onClick={handleSaveKey}
                  className="shrink-0 rounded-xl bg-[var(--accent-bg)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--accent-fg)] hover:opacity-90"
                >
                  保存 Key
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                测试连接并查余额
              </button>
              {balance?.ok && balance.primaryCny && (
                <span className="text-[12px] text-[var(--ink-secondary)] tabular-nums">
                  当前余额：{balance.primaryCny.currency} ¥{balance.primaryCny.total_balance}
                </span>
              )}
            </div>

            {testResult && (
              <div
                className={`rounded-lg px-3 py-2 text-[12px] ${
                  testResult.ok
                    ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)]'
                    : 'bg-[#FEF2F2] text-[#991B1B] dark:bg-[#2F1A1A] dark:text-[#FCA5A5]'
                }`}
              >
                {testResult.msg}
              </div>
            )}

            <p className="text-[11.5px] text-[var(--ink-secondary)]">
              API Key 仅保存在你的电脑本地，绝不上传至任何第三方服务器，也不会写入日志或崩溃报告。
            </p>
          </section>

          <hr className="border-[var(--border-hairline)]" />

          {/* Base URL */}
          <section className="space-y-1.5">
            <label className="font-semibold text-[var(--ink-primary)]">API Base URL</label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-2 font-mono text-[12.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
            />
            <p className="text-[11.5px] text-[var(--ink-secondary)]">默认官方地址：https://api.deepseek.com（OpenAI 兼容）</p>
          </section>

          <hr className="border-[var(--border-hairline)]" />

          {/* Auto Image Search */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                <ImageIcon className="h-4 w-4" />
                回答自动配图
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
                <input
                  type="checkbox"
                  checked={imageSearchEnabled}
                  onChange={(e) => setImageSearchEnabled(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--ink-primary)]"
                />
                <span>{imageSearchEnabled ? '已开启' : '已关闭'}</span>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
              {(
                [
                  ['auto', '自动（优先 DeepSeek）'],
                  ['deepseek', '仅 DeepSeek Search'],
                  ['serper', '仅 Serper']
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setImageSearchProvider(id)}
                  className={`rounded-lg py-1.5 text-[11.5px] font-medium transition-colors ${
                    imageSearchProvider === id
                      ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {serperKeyStatus.configured && (
                <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5">
                  <span className="font-mono text-[12px] text-[var(--ink-primary)]">
                    Serper: {serperKeyStatus.masked}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleClearSerperKey()}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-red-500"
                  >
                    <Trash2 className="h-3 w-3" />
                    清除
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="password"
                  value={serperKeyInput}
                  onChange={(e) => setSerperKeyInput(e.target.value)}
                  placeholder="可选：Serper API Key（Google Images 兜底，DPAPI 加密）"
                  className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-2 text-[12px] text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
                />
                {serperKeyInput.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleSaveSerperKey()}
                    className="shrink-0 rounded-xl bg-[var(--accent-bg)] px-3 py-2 text-[12px] font-medium text-[var(--accent-fg)] hover:opacity-90"
                  >
                    保存
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
                <span>自动优先调用 DeepSeek Search，失败或无图时降级 Serper；缓存 6 天。</span>
                <button
                  type="button"
                  onClick={() => void handleClearImageCache()}
                  className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  清理配图缓存
                </button>
              </div>
            </div>
          </section>

          <hr className="border-[var(--border-hairline)]" />

          {/* Window & Background Tray */}
          <section className="space-y-2.5">
            <div className="font-semibold text-[var(--ink-primary)]">窗口与后台</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
              {(
                [
                  ['ask', '每次询问'],
                  ['tray', '最小化到托盘'],
                  ['exit', '直接退出']
                ] as const
              ).map(([id, label]) => {
                const active = closeBehavior === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setCloseBehavior(id)
                      void onSaveSettings({
                        closeBehavior: id,
                        closeToTray: id === 'tray'
                      })
                    }}
                    className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <p className="text-[11.5px] text-[var(--ink-secondary)]">
              {closeBehavior === 'ask'
                ? '点击右上角 × 时弹出选择框，可勾选「记住我的选择」；随时可在此改回。'
                : closeBehavior === 'tray'
                  ? '点击右上角 × 将隐藏至任务栏右下角托盘继续后台运行；双击托盘恢复，右键菜单可退出。'
                  : '点击右上角 × 将直接退出并结束所有后台进程。'}
            </p>
          </section>

          <hr className="border-[var(--border-hairline)]" />

          {/* Auto Update Channel & China Acceleration */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-[var(--ink-primary)]">软件更新（中国大陆可用）</div>
              <span className="text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                当前版本 v{runtimeInfo?.appVersion || '1.8.0'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
                {(['stable', 'beta'] as UpdateChannel[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setUpdateChannel(ch)}
                    className={`rounded-md px-3 py-1 text-[12px] font-medium transition-colors ${
                      updateChannel === ch
                        ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {ch === 'stable' ? '稳定版 (Stable)' : '测试版 (Beta)'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onCheckUpdates}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                立即检查更新
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
              {(
                [
                  ['china-auto', '中国大陆自动优选'],
                  ['custom-only', '仅自定义更新源'],
                  ['github-direct', 'GitHub 直连']
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setUpdateSourceMode(id)}
                  className={`rounded-lg py-1.5 text-[11.5px] font-medium transition-colors ${
                    updateSourceMode === id
                      ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--ink-secondary)]">
                自定义更新源地址（可选：国内 OSS/COS/CDN）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={updateFeedUrl}
                  onChange={(e) => setUpdateFeedUrl(e.target.value)}
                  placeholder="留空默认自动优选 jsDelivr CDN + 多国内加速节点"
                  className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-1.5 font-mono text-[12px] text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
                />
                <button
                  type="button"
                  disabled={probing}
                  onClick={async () => {
                    setProbing(true)
                    try {
                      const res = await window.deepseekUI.probeUpdateSources()
                      setProbeResults(res)
                    } finally {
                      setProbing(false)
                    }
                  }}
                  className="shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  {probing ? '检测中...' : '测速体检'}
                </button>
              </div>
            </div>

            {probeResults.length > 0 && (
              <div className="space-y-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5 text-[11.5px]">
                {probeResults.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[var(--ink-primary)]">{item.label}</span>
                    <span
                      className={`shrink-0 font-mono tabular-nums ${
                        item.ok
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-[#F87171]'
                      }`}
                    >
                      {item.ok ? `✓ ${item.latencyMs}ms` : `✗ ${item.error || '超时'}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <hr className="border-[var(--border-hairline)]" />

          {/* Privacy & Advanced Relay */}
          <section className="space-y-3">
            <label className="flex cursor-pointer items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-[var(--ink-primary)]">匿名崩溃上报（Sentry）</div>
                <div className="text-[11.5px] text-[var(--ink-secondary)]">
                  上报前自动脱敏 API Key、本机路径与聊天内容；未配置 DSN 时自动关闭。
                </div>
              </div>
              <input
                type="checkbox"
                checked={telemetryEnabled}
                onChange={(e) => setTelemetryEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#111827] dark:accent-[#ececec]"
              />
            </label>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[var(--ink-secondary)]">
                反馈中转服务地址（可选，支持国内网关/自定义域名）
              </label>
              <input
                type="text"
                value={relayUrl}
                onChange={(e) => setRelayUrl(e.target.value)}
                placeholder="https://feedback.your-domain.com（留空自动读取在线配置或降级）"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-1.5 font-mono text-[12px] text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
              />
              <input
                type="password"
                value={relaySecret}
                onChange={(e) => setRelaySecret(e.target.value)}
                placeholder="可选：中转访问密钥（X-App-Secret，仅在网关启用校验时填写）"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-3 py-1.5 font-mono text-[12px] text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
              />
              <p className="text-[11px] text-[var(--ink-secondary)]">
                留空时优先读取线上 `updates/config.json` 配置；未配置网关则自动降级为「导出脱敏反馈包 / 复制内容 / 国内镜像 Issue」。
              </p>
            </div>
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-4 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="rounded-xl bg-[var(--accent-bg)] px-4 py-1.5 text-[13px] font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
          >
            {saving ? '保存中...' : '保存设置'}
          </button>
        </div>
      </div>
    </div>
  )
}
