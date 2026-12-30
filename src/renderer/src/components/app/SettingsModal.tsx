import React, { useEffect, useState } from 'react'
import { CheckCircle2, KeyRound, Loader2, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react'
import type { ApiKeyStatus, AppRuntimeInfo, AppSettings, UpdateChannel, UserBalanceResponse } from '@shared/types'

interface SettingsModalProps {
  open: boolean
  settings: AppSettings
  keyStatus: ApiKeyStatus
  runtimeInfo: AppRuntimeInfo | null
  balance: UserBalanceResponse | null
  onClose: () => void
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>
  onKeyChanged: (status: ApiKeyStatus) => void
  onRefreshBalance: () => Promise<void>
  onCheckUpdates: () => Promise<void>
  onToast: (msg: string) => void
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  keyStatus,
  runtimeInfo,
  balance,
  onClose,
  onSaveSettings,
  onKeyChanged,
  onRefreshBalance,
  onCheckUpdates,
  onToast
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl)
  const [relayUrl, setRelayUrl] = useState(settings.feedbackRelayUrl)
  const [updateChannel, setUpdateChannel] = useState<UpdateChannel>(settings.updateChannel)
  const [telemetryEnabled, setTelemetryEnabled] = useState(settings.telemetryEnabled)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setBaseUrl(settings.baseUrl)
      setRelayUrl(settings.feedbackRelayUrl)
      setUpdateChannel(settings.updateChannel)
      setTelemetryEnabled(settings.telemetryEnabled)
      setApiKeyInput('')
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
        const bal = res.primaryCny
          ? `CNY 余额 ¥${res.primaryCny.total_balance}`
          : '连通正常'
        setTestResult({ ok: true, msg: `连接成功！${bal}` })
      } else {
        setTestResult({ ok: false, msg: res.error || '连接失败' })
      }
    } finally {
      setTesting(false)
    }
  }

  const handleSaveAll = async () => {
    setSaving(true)
    try {
      if (apiKeyInput.trim()) {
        const nextKey = await window.deepseekUI.saveApiKey(apiKeyInput.trim())
        onKeyChanged(nextKey)
        setApiKeyInput('')
      }
      await onSaveSettings({
        baseUrl: baseUrl.trim() || 'https://api.deepseek.com',
        feedbackRelayUrl: relayUrl.trim(),
        updateChannel,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-[#111827]">设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            aria-label="关闭设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4 text-[13px]">
          {/* DeepSeek API Key */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-[#111827]">
                <KeyRound className="h-4 w-4" />
                DeepSeek API Key
              </div>
              <span className="inline-flex items-center gap-1 text-[11.5px] text-[#6B7280]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {keyStatus.encryptionAvailable ? 'Windows DPAPI 加密存储' : '仅存本机'}
              </span>
            </div>

            {keyStatus.configured && (
              <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[12.5px]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#111827]" />
                  <span className="font-mono">{keyStatus.masked}</span>
                  <span className="rounded bg-[#ECECEC] px-1.5 py-0.5 text-[10.5px] text-[#4B5563]">
                    {keyStatus.source === 'env' ? '环境变量' : '本机加密'}
                  </span>
                </div>
                {keyStatus.source === 'stored' && (
                  <button
                    type="button"
                    onClick={handleClearKey}
                    className="inline-flex items-center gap-1 text-[11.5px] text-[#6B7280] hover:text-[#DC2626]"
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
                placeholder={keyStatus.configured ? '输入新 Key 以覆盖保存（sk-...）' : '在此粘贴你的 DeepSeek API Key（sk-...）'}
                className="flex-1 rounded-xl border border-[#D1D5DB] px-3 py-2 text-[13px] outline-none focus:border-[#111827]"
              />
              {apiKeyInput.trim() && (
                <button
                  type="button"
                  onClick={handleSaveKey}
                  className="shrink-0 rounded-xl bg-[#111827] px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-[#1F2937]"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-50"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                测试连接并查余额
              </button>
              {balance?.ok && balance.primaryCny && (
                <span className="text-[12px] text-[#4B5563] tabular-nums">
                  当前余额：{balance.primaryCny.currency} ¥{balance.primaryCny.total_balance}
                </span>
              )}
            </div>

            {testResult && (
              <div
                className={`rounded-lg px-3 py-2 text-[12px] ${
                  testResult.ok ? 'bg-[#F3F4F6] text-[#111827]' : 'bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {testResult.msg}
              </div>
            )}

            <p className="text-[11.5px] text-[#6B7280]">
              API Key 仅保存在你的电脑本地，绝不上传至任何第三方服务器，也不会写入日志或崩溃报告。
            </p>
          </section>

          <hr className="border-[#E5E7EB]" />

          {/* Base URL */}
          <section className="space-y-1.5">
            <label className="font-semibold text-[#111827]">API Base URL</label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="w-full rounded-xl border border-[#D1D5DB] px-3 py-2 font-mono text-[12.5px] outline-none focus:border-[#111827]"
            />
            <p className="text-[11.5px] text-[#6B7280]">默认官方地址：https://api.deepseek.com（OpenAI 兼容）</p>
          </section>

          <hr className="border-[#E5E7EB]" />

          {/* Auto Update Channel */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-[#111827]">软件更新</div>
              <span className="text-[11.5px] text-[#6B7280] tabular-nums">
                当前版本 v{runtimeInfo?.appVersion || '1.0.0'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-[#F4F4F5] p-1">
                {(['stable', 'beta'] as UpdateChannel[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setUpdateChannel(ch)}
                    className={`rounded-md px-3 py-1 text-[12px] font-medium transition-colors ${
                      updateChannel === ch ? 'bg-[#111827] text-white' : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {ch === 'stable' ? '稳定版 (Stable)' : '测试版 (Beta)'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onCheckUpdates}
                className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
              >
                立即检查更新
              </button>
            </div>
          </section>

          <hr className="border-[#E5E7EB]" />

          {/* Privacy & Advanced Relay */}
          <section className="space-y-3">
            <label className="flex cursor-pointer items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-[#111827]">匿名崩溃上报（Sentry）</div>
                <div className="text-[11.5px] text-[#6B7280]">
                  上报前自动脱敏 API Key、本机路径与聊天内容；未配置 DSN 时自动关闭。
                </div>
              </div>
              <input
                type="checkbox"
                checked={telemetryEnabled}
                onChange={(e) => setTelemetryEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#111827]"
              />
            </label>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-[#4B5563]">
                反馈中转服务地址（可选，高级）
              </label>
              <input
                type="text"
                value={relayUrl}
                onChange={(e) => setRelayUrl(e.target.value)}
                placeholder="https://your-feedback-relay.workers.dev"
                className="w-full rounded-xl border border-[#D1D5DB] px-3 py-1.5 font-mono text-[12px] outline-none focus:border-[#111827]"
              />
              <p className="text-[11px] text-[#6B7280]">
                留空时，意见反馈会自动降级为「预填 GitHub Issue 跳转 / 导出本地反馈包」。
              </p>
            </div>
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] bg-[#FAFAFA] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-1.5 text-[13px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="rounded-xl bg-[#111827] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-50"
          >
            {saving ? '保存中...' : '保存设置'}
          </button>
        </div>
      </div>
    </div>
  )
}
