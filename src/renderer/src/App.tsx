import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  Bell,
  KeyRound,
  MessageSquare,
  MessageSquarePlus,
  PanelLeft,
  Play,
  RefreshCw,
  Settings,
  Square,
  Trash2,
  Wallet
} from 'lucide-react'
import {
  APP_CONFIG,
  MODEL_OPTIONS,
  REASONING_EFFORT_OPTIONS,
  STARTER_PROMPTS
} from '@shared/appConfig'
import type {
  ApiKeyStatus,
  AppRuntimeInfo,
  AppSettings,
  ChatMessage,
  Conversation,
  ModelId,
  ReasoningEffortUI,
  StreamChatEvent,
  UpdateState,
  UserBalanceResponse,
  ViewStateSnapshot
} from '@shared/types'
import { compileMdxDil } from '@shared/ui-engine/streamingCompiler'
import {
  buildRepairPrompt,
  buildViewStateContext,
  INTELLIGENT_UI_SYSTEM_PROMPT
} from '@shared/ui-engine/prompts'
import { createDemoConversation, DEMO_SCENARIOS } from '@shared/ui-engine/demoFixtures'
import { MessageTurn } from './components/app/MessageTurn'
import { SettingsModal } from './components/app/SettingsModal'
import { FeedbackModal } from './components/app/FeedbackModal'
import { UpdateModal } from './components/app/UpdateModal'
import { initRendererSentry } from './sentry'

const DEFAULT_SETTINGS: AppSettings = {
  baseUrl: APP_CONFIG.defaultBaseUrl,
  model: 'deepseek-flash',
  reasoningEffort: 'high',
  updateChannel: 'stable',
  telemetryEnabled: false,
  feedbackRelayUrl: APP_CONFIG.feedbackRelayUrl
}

interface ActiveStreamMeta {
  conversationId: string
  assistantMessageId: string
  isRepair: boolean
  rawContent: string
  rawReasoning: string
}

export default function App() {
  const [loaded, setLoaded] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [keyStatus, setKeyStatus] = useState<ApiKeyStatus>({
    configured: false,
    masked: '',
    source: 'none',
    encryptionAvailable: true
  })
  const [runtimeInfo, setRuntimeInfo] = useState<AppRuntimeInfo | null>(null)
  const [balance, setBalance] = useState<UserBalanceResponse | null>(null)
  const [balanceLoading, setBalanceLoading] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    channel: 'stable',
    currentVersion: APP_CONFIG.version,
    manualDownloadUrl: `https://github.com/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}/releases`
  })

  const [input, setInput] = useState('')
  const [streamingReqId, setStreamingReqId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [updateOpen, setUpdateOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const streamMetaRef = useRef<Map<string, ActiveStreamMeta>>(new Map())
  const conversationsRef = useRef<Conversation[]>(conversations)
  const activeConvIdRef = useRef<string | null>(activeConvId)
  const settingsRef = useRef<AppSettings>(settings)
  const scrollEndRef = useRef<HTMLDivElement | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const viewStateMapRef = useRef<Map<string, ViewStateSnapshot>>(new Map())

  conversationsRef.current = conversations
  activeConvIdRef.current = activeConvId
  settingsRef.current = settings

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev))
    }, 3200)
  }, [])

  const schedulePersistConversations = useCallback(
    (nextConvs: Conversation[], nextActiveId: string | null) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      saveTimerRef.current = setTimeout(() => {
        void window.deepseekUI.saveConversations(nextConvs, nextActiveId)
      }, 300)
    },
    []
  )

  const refreshBalance = useCallback(async () => {
    setBalanceLoading(true)
    try {
      const res = await window.deepseekUI.getBalance(settingsRef.current.baseUrl)
      setBalance(res)
    } finally {
      setBalanceLoading(false)
    }
  }, [])

  const mutateAssistantMessage = useCallback(
    (
      conversationId: string,
      messageId: string,
      updater: (msg: ChatMessage) => ChatMessage
    ) => {
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== conversationId) return c
          return {
            ...c,
            updatedAt: Date.now(),
            messages: c.messages.map((m) => (m.id === messageId ? updater(m) : m))
          }
        })
        schedulePersistConversations(next, activeConvIdRef.current ?? conversationId)
        return next
      })
    },
    [schedulePersistConversations]
  )

  const triggerRepairRound = useCallback(
    async (
      convId: string,
      assistantId: string,
      brokenOutput: string,
      diagnostics: ReturnType<typeof compileMdxDil>['diagnostics']
    ) => {
      const reqId = `repair-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      streamMetaRef.current.set(reqId, {
        conversationId: convId,
        assistantMessageId: assistantId,
        isRepair: true,
        rawContent: '',
        rawReasoning: ''
      })
      setStreamingReqId(reqId)
      mutateAssistantMessage(convId, assistantId, (m) => ({
        ...m,
        status: 'repairing',
        statusNote: '检测到组件校验错误，正在自动修复 (1/1)...',
        diagnostics: [
          ...diagnostics,
          {
            code: 'REPAIR_TRIGGERED',
            severity: 'info',
            message: '已自动将校验错误回喂模型执行 1 轮自修复'
          }
        ]
      }))

      await window.deepseekUI.startStream({
        requestId: reqId,
        model: settingsRef.current.model,
        reasoningEffort: settingsRef.current.reasoningEffort,
        baseUrl: settingsRef.current.baseUrl,
        isRepair: true,
        messages: [
          { role: 'system', content: INTELLIGENT_UI_SYSTEM_PROMPT },
          { role: 'user', content: buildRepairPrompt(brokenOutput, diagnostics) }
        ]
      })
    },
    [mutateAssistantMessage]
  )

  // Initial load from Electron main process
  useEffect(() => {
    let mounted = true
    void (async () => {
      const [persisted, kStatus, rInfo, uState] = await Promise.all([
        window.deepseekUI.loadState(),
        window.deepseekUI.getApiKeyStatus(),
        window.deepseekUI.getRuntimeInfo(),
        window.deepseekUI.getUpdateState()
      ])
      if (!mounted) return
      setSettings(persisted.settings)
      setConversations(persisted.conversations)
      setActiveConvId(persisted.activeConversationId)
      setKeyStatus(kStatus)
      setRuntimeInfo(rInfo)
      setUpdateState(uState)
      initRendererSentry(persisted.settings.telemetryEnabled)
      setLoaded(true)
      if (kStatus.configured) {
        void window.deepseekUI.getBalance(persisted.settings.baseUrl).then((b) => {
          if (mounted) setBalance(b)
        })
      }
    })()

    const offUpdate = window.deepseekUI.onUpdateState((next) => {
      setUpdateState(next)
      if (next.status === 'available' || next.status === 'downloaded') {
        setUpdateOpen(true)
      }
    })

    const offStream = window.deepseekUI.onStreamEvent((ev: StreamChatEvent) => {
      const meta = streamMetaRef.current.get(ev.requestId)
      if (!meta) return

      if (ev.type === 'reasoning') {
        meta.rawReasoning += ev.delta
        mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
          ...m,
          reasoningContent: meta.rawReasoning
        }))
        return
      }

      if (ev.type === 'content') {
        meta.rawContent += ev.delta
        if (!meta.isRepair) {
          mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
            ...m,
            content: meta.rawContent,
            status: 'streaming',
            statusNote: undefined
          }))
        } else {
          mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
            ...m,
            status: 'repairing',
            statusNote: '正在接收修复结果...'
          }))
        }
        return
      }

      if (ev.type === 'status') {
        mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
          ...m,
          status: 'retrying',
          statusNote: ev.note
        }))
        return
      }

      if (ev.type === 'error') {
        streamMetaRef.current.delete(ev.requestId)
        setStreamingReqId((curr) => (curr === ev.requestId ? null : curr))
        if (meta.isRepair) {
          // Repair call failed -> keep original output and gracefully degrade to markdown
          mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
            ...m,
            status: 'done',
            statusNote: undefined,
            degraded: true,
            diagnostics: [
              ...(m.diagnostics || []),
              {
                code: 'REPAIR_FAILED',
                severity: 'warning',
                message: `自修复请求未成功：${ev.message}，已降级为纯文本展示`
              }
            ]
          }))
          return
        }
        mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
          ...m,
          status: ev.code === 'ABORTED' ? 'aborted' : 'error',
          statusNote: undefined,
          errorMessage: ev.code === 'ABORTED' ? undefined : ev.message
        }))
        return
      }

      if (ev.type === 'done') {
        streamMetaRef.current.delete(ev.requestId)
        setStreamingReqId((curr) => (curr === ev.requestId ? null : curr))

        const compiled = compileMdxDil(meta.rawContent, { isStreaming: false })

        if (!meta.isRepair && compiled.hasBlockingErrors) {
          // Trigger exactly 1 automatic self-repair round
          void triggerRepairRound(
            meta.conversationId,
            meta.assistantMessageId,
            meta.rawContent,
            compiled.diagnostics
          )
          return
        }

        if (meta.isRepair) {
          const stillBroken = compiled.hasBlockingErrors
          mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
            ...m,
            content: stillBroken ? m.content : meta.rawContent,
            elapsedMs: (m.elapsedMs || 0) + ev.elapsedMs,
            status: 'done',
            statusNote: undefined,
            repaired: !stillBroken,
            degraded: stillBroken,
            diagnostics: [
              ...(m.diagnostics || []),
              ...compiled.diagnostics,
              ...(stillBroken
                ? [
                    {
                      code: 'REPAIR_FAILED' as const,
                      severity: 'error' as const,
                      message: '1 轮自修复后仍存在校验错误，已自动降级为纯文字 Markdown'
                    }
                  ]
                : [])
            ]
          }))
          return
        }

        mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
          ...m,
          content: meta.rawContent,
          reasoningContent: meta.rawReasoning || m.reasoningContent,
          elapsedMs: ev.elapsedMs,
          status: 'done',
          statusNote: undefined,
          diagnostics: compiled.diagnostics
        }))
      }
    })

    return () => {
      mounted = false
      offUpdate()
      offStream()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  )

  const latestAssistantMsg = useMemo(() => {
    if (!activeConversation) return null
    for (let i = activeConversation.messages.length - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === 'assistant') {
        return activeConversation.messages[i]
      }
    }
    return null
  }, [activeConversation])

  const latestViewStateSummary = useMemo(() => {
    if (!latestAssistantMsg) return ''
    const live = viewStateMapRef.current.get(latestAssistantMsg.id) ?? latestAssistantMsg.viewState
    if (!live) return ''
    return buildViewStateContext(live.state, live.computed)
  }, [latestAssistantMsg, conversations])

  const handleStateSnapshotChange = useCallback(
    (messageId: string, snapshot: ViewStateSnapshot) => {
      viewStateMapRef.current.set(messageId, snapshot)
    },
    []
  )

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    const next = await window.deepseekUI.saveSettings(patch)
    setSettings(next)
    if (patch.telemetryEnabled) {
      initRendererSentry(true)
    }
  }

  const handleNewChat = () => {
    setActiveConvId(null)
    setInput('')
    schedulePersistConversations(conversationsRef.current, null)
  }

  const handleDeleteConversation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id)
      const nextActive = activeConvId === id ? (next[0]?.id ?? null) : activeConvId
      setActiveConvId(nextActive)
      schedulePersistConversations(next, nextActive)
      return next
    })
  }

  const handleOpenDemoScenario = (scenarioId: string) => {
    const found = DEMO_SCENARIOS.find((s) => s.id === scenarioId) ?? DEMO_SCENARIOS[0]
    const conv = createDemoConversation(found)
    setConversations((prev) => {
      const next = [conv, ...prev]
      schedulePersistConversations(next, conv.id)
      return next
    })
    setActiveConvId(conv.id)
  }

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim()
    if (!text || streamingReqId) return

    if (!keyStatus.configured) {
      showToast('请先在设置中填写 DeepSeek API Key，或点击「离线演示」体验')
      setSettingsOpen(true)
      return
    }

    const now = Date.now()
    const userMsgId = `u-${now}`
    const assistantMsgId = `a-${now + 1}`

    // Capture live view_state loop-back from latest assistant message
    const latestLiveSnapshot = latestAssistantMsg
      ? (viewStateMapRef.current.get(latestAssistantMsg.id) ?? latestAssistantMsg.viewState)
      : undefined
    const stateLoopbackText = latestLiveSnapshot
      ? buildViewStateContext(latestLiveSnapshot.state, latestLiveSnapshot.computed)
      : ''

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: text,
      createdAt: now,
      attachedViewStateSummary: stateLoopbackText || undefined
    }

    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: now + 1,
      model: settings.model,
      reasoningEffort: settings.reasoningEffort,
      status: 'streaming'
    }

    let targetConvId = activeConvId
    let historyBefore: ChatMessage[] = []

    if (!targetConvId) {
      const newConv: Conversation = {
        id: `conv-${now}`,
        title: text.slice(0, 26),
        createdAt: now,
        updatedAt: now,
        messages: [userMsg, assistantMsg]
      }
      targetConvId = newConv.id
      setConversations((prev) => {
        const next = [newConv, ...prev]
        schedulePersistConversations(next, newConv.id)
        return next
      })
      setActiveConvId(newConv.id)
    } else {
      const existing = conversationsRef.current.find((c) => c.id === targetConvId)
      historyBefore = existing ? existing.messages : []
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: now,
                messages: [...c.messages, userMsg, assistantMsg]
              }
            : c
        )
        schedulePersistConversations(next, targetConvId)
        return next
      })
    }

    setInput('')
    setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60)

    const reqMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: INTELLIGENT_UI_SYSTEM_PROMPT }
    ]

    for (const msg of historyBefore) {
      if (msg.role === 'user') {
        reqMessages.push({
          role: 'user',
          content: msg.attachedViewStateSummary
            ? `${msg.content}\n\n${msg.attachedViewStateSummary}`
            : msg.content
        })
      } else if (msg.role === 'assistant' && msg.content.trim()) {
        reqMessages.push({ role: 'assistant', content: msg.content })
      }
    }

    reqMessages.push({
      role: 'user',
      content: stateLoopbackText ? `${text}\n\n${stateLoopbackText}` : text
    })

    const reqId = `req-${now}-${Math.random().toString(36).slice(2, 6)}`
    streamMetaRef.current.set(reqId, {
      conversationId: targetConvId,
      assistantMessageId: assistantMsgId,
      isRepair: false,
      rawContent: '',
      rawReasoning: ''
    })
    setStreamingReqId(reqId)

    await window.deepseekUI.startStream({
      requestId: reqId,
      model: settings.model,
      reasoningEffort: settings.reasoningEffort,
      baseUrl: settings.baseUrl,
      messages: reqMessages
    })
  }

  const handleStop = () => {
    if (!streamingReqId) return
    void window.deepseekUI.abortStream(streamingReqId)
  }

  const handleCheckUpdates = async () => {
    setUpdateOpen(true)
    await window.deepseekUI.checkForUpdates(true)
  }

  if (!loaded) {
    return (
      <div className="flex h-full items-center justify-center bg-white text-[13px] text-[#6B7280]">
        正在启动 {APP_CONFIG.appName}...
      </div>
    )
  }

  return (
    <div className="flex h-full overflow-hidden bg-white text-[#111827]">
      {/* Collapsible Left Sidebar */}
      {sidebarOpen && (
        <aside className="flex w-[258px] shrink-0 flex-col border-r border-[#E5E7EB] bg-[#F9F9F9]">
          <div className="flex items-center justify-between px-3 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#111827] text-[11px] font-bold text-white">
                D
              </span>
              <span className="truncate text-[13px] font-semibold tracking-tight text-[#111827]">
                Deepseek Intelligent UI
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#ECECEC] hover:text-[#111827]"
              title="收起侧边栏"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="px-2.5 pb-2">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex w-full items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] font-medium text-[#111827] shadow-2xs transition-colors hover:bg-[#F3F4F6]"
            >
              <MessageSquarePlus className="h-4 w-4" />
              新建对话
            </button>
          </div>

          <div className="flex-1 select-none overflow-y-auto px-2 py-1">
            {conversations.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12px] text-[#9CA3AF]">
                暂无历史对话
              </div>
            ) : (
              <ul className="space-y-0.5">
                {conversations.map((conv) => {
                  const active = conv.id === activeConvId
                  return (
                    <li key={conv.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveConvId(conv.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') setActiveConvId(conv.id)
                        }}
                        className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] transition-colors ${
                          active
                            ? 'bg-[#ECECEC] font-medium text-[#111827]'
                            : 'text-[#374151] hover:bg-[#F0F0F0]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                          <span className="truncate">{conv.title}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteConversation(conv.id, e)}
                          className="ml-1 hidden rounded p-1 text-[#9CA3AF] hover:bg-white hover:text-[#DC2626] group-hover:block"
                          title="删除对话"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Sidebar footer: balance + ops actions */}
          <div className="space-y-1.5 border-t border-[#E5E7EB] p-2.5 text-[12px]">
            {keyStatus.configured ? (
              <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-[#E5E7EB]">
                <span className="flex items-center gap-1.5 text-[#4B5563]">
                  <Wallet className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    {balance?.ok && balance.primaryCny
                      ? `¥${balance.primaryCny.total_balance}`
                      : balance?.error
                        ? '余额异常'
                        : '点击查余额'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void refreshBalance()}
                  className="rounded p-0.5 text-[#6B7280] hover:text-[#111827]"
                  title="刷新余额"
                >
                  <RefreshCw className={`h-3 w-3 ${balanceLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex w-full items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[#111827] hover:bg-[#F3F4F6]"
              >
                <KeyRound className="h-3.5 w-3.5" />
                填入 DeepSeek API Key
              </button>
            )}

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[#4B5563] hover:bg-[#ECECEC] hover:text-[#111827]"
              >
                <Settings className="h-3.5 w-3.5" />
                设置
              </button>
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                className="flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[#4B5563] hover:bg-[#ECECEC] hover:text-[#111827]"
              >
                <Bell className="h-3.5 w-3.5" />
                反馈
              </button>
              <button
                type="button"
                onClick={() => void handleCheckUpdates()}
                className="flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[#4B5563] hover:bg-[#ECECEC] hover:text-[#111827]"
                title="检查更新"
              >
                <span className="tabular-nums">v{runtimeInfo?.appVersion || APP_CONFIG.version}</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <main className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Top Bar: model + reasoning effort switchers */}
        <header className="flex h-[54px] shrink-0 items-center justify-between border-b border-[#F0F1F3] px-4">
          <div className="flex items-center gap-2">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                title="展开侧边栏"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
            )}

            {/* Model selector */}
            <div className="inline-flex rounded-xl bg-[#F4F4F5] p-0.5 text-[12px]">
              {MODEL_OPTIONS.map((m) => {
                const active = settings.model === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={m.description}
                    onClick={() => void handleSaveSettings({ model: m.id as ModelId })}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      active ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    <span>{m.label}</span>
                    <span
                      className={`rounded px-1 text-[10px] ${
                        active ? 'bg-[#111827] text-white' : 'bg-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {m.badge}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Reasoning Effort selector */}
          <div className="flex items-center gap-2">
            <span className="hidden text-[11.5px] text-[#6B7280] sm:inline">思考强度</span>
            <div className="inline-flex rounded-xl bg-[#F4F4F5] p-0.5 text-[11.5px]">
              {REASONING_EFFORT_OPTIONS.map((opt) => {
                const active = settings.reasoningEffort === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.description}
                    onClick={() =>
                      void handleSaveSettings({ reasoningEffort: opt.id as ReasoningEffortUI })
                    }
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      active ? 'bg-[#111827] text-white' : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>
        </header>

        {/* Scrollable chat body */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {!activeConversation ? (
            <div className="mx-auto flex max-w-[780px] flex-col items-center pt-6 pb-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#111827] text-[18px] font-bold text-white shadow-xs">
                D
              </div>
              <h1 className="mt-4 text-[24px] font-semibold tracking-tight text-[#111827]">
                Deepseek Intelligent UI
              </h1>
              <p className="mt-1.5 text-center text-[14px] text-[#6B7280]">
                回答不只是文字，而是为每个问题定制的白底黑字交互界面。
              </p>

              {/* First-run onboarding card when no API key is configured */}
              {!keyStatus.configured && (
                <div className="mt-6 w-full rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#111827]">
                        首次使用 · 3 步开始
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#4B5563]">
                        1. 在 DeepSeek 开放平台创建 API Key → 2. 点击右侧填入（本机 DPAPI 加密）→ 3. 直接提问。没有 Key 也可先点击下方「离线演示」。
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenDemoScenario('demo-rc-lowpass')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                      >
                        <Play className="h-3.5 w-3.5" />
                        无 Key 离线试玩
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-[#1F2937]"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        填写 API Key
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 4 Starter Prompts + Quick Offline Demo buttons */}
              <div className="mt-6 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {STARTER_PROMPTS.map((item, idx) => {
                  const demoScenario = DEMO_SCENARIOS[idx]
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-colors hover:border-[#111827]/40 hover:bg-[#FAFAFA]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (keyStatus.configured) {
                            void handleSend(item.prompt)
                          } else if (demoScenario) {
                            handleOpenDemoScenario(demoScenario.id)
                          }
                        }}
                        className="text-left"
                      >
                        <span className="inline-block rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                          {item.category}
                        </span>
                        <div className="mt-2 text-[14px] font-semibold text-[#111827]">
                          {item.title}
                        </div>
                        <div className="mt-1 text-[12px] text-[#6B7280]">{item.hint}</div>
                      </button>
                      <div className="mt-3 flex items-center justify-between border-t border-[#F3F4F6] pt-2 text-[11.5px]">
                        <button
                          type="button"
                          onClick={() => handleOpenDemoScenario(demoScenario.id)}
                          className="text-[#4B5563] hover:text-[#111827]"
                        >
                          查看离线演示
                        </button>
                        {keyStatus.configured && (
                          <button
                            type="button"
                            onClick={() => void handleSend(item.prompt)}
                            className="font-medium text-[#111827] hover:underline"
                          >
                            真实提问 →
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-[820px] space-y-6 pb-8">
              {activeConversation.messages.map((msg) => (
                <MessageTurn
                  key={msg.id}
                  message={msg}
                  onStateSnapshotChange={handleStateSnapshotChange}
                  onToast={showToast}
                />
              ))}
              <div ref={scrollEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Composer */}
        <div className="shrink-0 bg-white px-4 pb-4 pt-2 sm:px-6">
          <div className="mx-auto max-w-[820px]">
            {latestViewStateSummary && (
              <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] text-[#6B7280]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#111827]" />
                <span className="truncate">
                  追问将自动携带当前滑杆状态（view_state 回环）
                </span>
              </div>
            )}
            <div className="flex items-end gap-2 rounded-3xl border border-[#D1D5DB] bg-white px-4 py-2.5 shadow-xs focus-within:border-[#111827]">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  e.target.style.height = 'auto'
                  e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void handleSend()
                  }
                }}
                placeholder="输入问题，例如：RC 低通滤波为什么衰减高频（Shift+Enter 换行）"
                className="max-h-40 flex-1 resize-none bg-transparent py-1 text-[14.5px] leading-relaxed text-[#111827] placeholder-[#9CA3AF] outline-none"
              />
              {streamingReqId ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#111827] text-white transition-colors hover:bg-[#374151]"
                  title="停止生成"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!input.trim()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#111827] text-white transition-colors hover:bg-[#374151] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF]"
                  title="发送"
                >
                  <ArrowUp className="h-4.5 w-4.5" />
                </button>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between px-2 text-[11px] text-[#9CA3AF]">
              <span>白底黑字声明式 UI + QuickJS WASM 本地沙箱 · 拖动滑杆零 API 调用</span>
              <span>V{APP_CONFIG.version}</span>
            </div>
          </div>
        </div>
      </main>

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        keyStatus={keyStatus}
        runtimeInfo={runtimeInfo}
        balance={balance}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onKeyChanged={setKeyStatus}
        onRefreshBalance={refreshBalance}
        onCheckUpdates={handleCheckUpdates}
        onToast={showToast}
      />

      <FeedbackModal
        open={feedbackOpen}
        currentModel={settings.model}
        currentEffort={settings.reasoningEffort}
        activeMessageStructure={latestAssistantMsg?.content}
        onClose={() => setFeedbackOpen(false)}
        onToast={showToast}
      />

      <UpdateModal
        open={updateOpen}
        updateState={updateState}
        onClose={() => setUpdateOpen(false)}
        onCheckAgain={() => void window.deepseekUI.checkForUpdates(true)}
        onInstall={() => void window.deepseekUI.installUpdate()}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#111827] px-4 py-2 text-[12.5px] font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  )
}
