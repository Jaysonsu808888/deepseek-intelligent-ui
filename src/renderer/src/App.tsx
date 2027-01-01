import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, MotionConfig } from 'motion/react'
import { DropdownMenu, Tooltip } from 'radix-ui'
import {
  ArrowUp,
  Bell,
  Code2,
  FileText,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Loader2,
  MessageSquare,
  PanelLeft,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wallet,
  X
} from 'lucide-react'
import {
  APP_CONFIG,
  MODEL_OPTIONS,
  REASONING_EFFORT_OPTIONS,
  STARTER_PROMPTS
} from '@shared/appConfig'
import type {
  ApiContentPart,
  ApiKeyStatus,
  ApiMessageContent,
  AppRuntimeInfo,
  AppSettings,
  ChatAttachment,
  ChatMessage,
  Conversation,
  ModelId,
  ReasoningEffortUI,
  SerperKeyStatus,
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
import { SymbolLibraryModal } from './components/app/SymbolLibraryModal'
import { CloseConfirmModal } from './components/app/CloseConfirmModal'
import { CommandPalette } from './components/app/CommandPalette'
import {
  AppTooltip,
  ChromeIconButton,
  CommandTriggerButton,
  ShimmerNewChatButton,
  SpringSegmentedControl
} from './components/ui/ChromeControls'
import { sandboxClient } from './engine/sandboxClient'
import { initRendererSentry } from './sentry'

const DEFAULT_SETTINGS: AppSettings = {
  baseUrl: APP_CONFIG.defaultBaseUrl,
  model: 'deepseek-flash',
  reasoningEffort: 'high',
  updateChannel: 'stable',
  updateSourceMode: 'china-auto',
  updateFeedUrl: APP_CONFIG.updateFeedUrl,
  telemetryEnabled: false,
  feedbackRelayUrl: APP_CONFIG.feedbackRelayUrl,
  feedbackAppSecret: APP_CONFIG.feedbackAppSecret,
  theme: 'light',
  pageZoom: 100,
  imageSearchEnabled: true,
  imageSearchProvider: 'auto',
  closeToTray: false,
  closeBehavior: 'ask'
}

interface ActiveStreamMeta {
  conversationId: string
  assistantMessageId: string
  isRepair: boolean
  rawContent: string
  rawReasoning: string
  thinkingStartedAt?: number
  thinkingMs?: number
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function buildApiMessageContent(
  text: string,
  attachments?: ChatAttachment[],
  stateLoopback?: string
): ApiMessageContent {
  const docBlocks = (attachments || [])
    .filter((a) => a.kind === 'document' && a.extractedText)
    .map((a) => {
      const metaParts: string[] = []
      if (a.pageCount) metaParts.push(`共 ${a.pageCount} 页`)
      if (a.truncated) metaParts.push('已截断至前 30,000 字符')
      const meta = metaParts.length > 0 ? `（${metaParts.join('，')}）` : ''
      return `[附件文档：${a.name}${meta}]\n\`\`\`\n${a.extractedText}\n\`\`\``
    })

  const textParts = [text, ...docBlocks]
  if (stateLoopback) textParts.push(stateLoopback)
  const combinedText = textParts.filter(Boolean).join('\n\n')

  const images = (attachments || []).filter((a) => a.kind === 'image' && a.dataUrl)
  if (images.length === 0) {
    return combinedText
  }

  const contentParts: ApiContentPart[] = [{ type: 'text', text: combinedText }]
  for (const img of images) {
    contentParts.push({
      type: 'image_url',
      image_url: { url: img.dataUrl!, detail: 'auto' }
    })
  }
  return contentParts
}

export default function App() {
  const [loaded, setLoaded] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  )
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [keyStatus, setKeyStatus] = useState<ApiKeyStatus>({
    configured: false,
    masked: '',
    source: 'none',
    encryptionAvailable: true
  })
  const [serperKeyStatus, setSerperKeyStatus] = useState<SerperKeyStatus>({
    configured: false,
    masked: '',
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
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([])
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [editingConvId, setEditingConvId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [summarizingConvIds, setSummarizingConvIds] = useState<Set<string>>(() => new Set())

  const [streamingReqId, setStreamingReqId] = useState<string | null>(null)
  const [commandOpen, setCommandOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [symbolLibOpen, setSymbolLibOpen] = useState(false)
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false)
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
  const dragDepthRef = useRef(0)
  const skipBlurSaveRef = useRef(false)
  const summarizingInFlightRef = useRef<Set<string>>(new Set())
  const summarizeTitleRef = useRef<
    (convId: string, force?: boolean, assistantContentOverride?: string) => Promise<void>
  >(async () => undefined)
  const saveSettingsRef = useRef<(patch: Partial<AppSettings>) => Promise<void>>(async () => undefined)

  conversationsRef.current = conversations
  activeConvIdRef.current = activeConvId
  settingsRef.current = settings

  // Sync system dark preference and apply `html.dark`
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const isDark =
    settings.theme === 'dark' || (settings.theme === 'system' && systemDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  // Pre-warm QuickJS WASM sandbox worker during idle time
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => sandboxClient.warmup(), { timeout: 2500 })
      return () => win.cancelIdleCallback?.(id)
    }
    const timer = setTimeout(() => sandboxClient.warmup(), 1200)
    return () => clearTimeout(timer)
  }, [])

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

  const handleSaveSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = await window.deepseekUI.saveSettings(patch)
    setSettings({ ...DEFAULT_SETTINGS, ...next })
    if (patch.telemetryEnabled) {
      initRendererSentry(true)
    }
  }, [])
  saveSettingsRef.current = handleSaveSettings

  const summarizeConversationTitleAsync = useCallback(
    async (convId: string, force = false, assistantContentOverride?: string) => {
      if (summarizingInFlightRef.current.has(convId)) return
      const conv = conversationsRef.current.find((c) => c.id === convId)
      if (!conv || conv.isDemo) return
      if (conv.titleSource === 'user') {
        if (force) showToast('该对话已手动重命名，不自动覆盖标题')
        return
      }
      if (!force && conv.titleSource === 'ai') return

      const firstUser = conv.messages.find((m) => m.role === 'user')
      const firstAssistant = conv.messages.find(
        (m) => m.role === 'assistant' && (assistantContentOverride || (m.status === 'done' && m.content.trim()))
      )
      const assistantContent = (assistantContentOverride ?? firstAssistant?.content ?? '').trim()
      if (!firstUser && !assistantContent) {
        if (force) showToast('暂无可用于总结的已完成回答')
        return
      }
      if (!assistantContent) {
        if (force) showToast('请等待回答完成后再总结标题')
        return
      }

      summarizingInFlightRef.current.add(convId)
      setSummarizingConvIds((prev) => {
        const next = new Set(prev)
        next.add(convId)
        return next
      })

      try {
        const res = await window.deepseekUI.summarizeConversationTitle({
          userText: firstUser?.content || '',
          assistantContent,
          attachmentNames: firstUser?.attachments?.map((a) => a.name)
        })
        if (!res.ok || !res.title) {
          if (force) showToast(res.error || 'AI 总结标题失败')
          return
        }
        setConversations((prev) => {
          const target = prev.find((c) => c.id === convId)
          if (!target || target.titleSource === 'user') return prev
          const next = prev.map((c) =>
            c.id === convId
              ? { ...c, title: res.title!, titleSource: 'ai' as const, updatedAt: Date.now() }
              : c
          )
          schedulePersistConversations(next, activeConvIdRef.current)
          return next
        })
        if (force) showToast(`已更新标题：${res.title}`)
      } catch {
        if (force) showToast('AI 总结标题失败，请稍后重试')
      } finally {
        summarizingInFlightRef.current.delete(convId)
        setSummarizingConvIds((prev) => {
          const next = new Set(prev)
          next.delete(convId)
          return next
        })
      }
    },
    [schedulePersistConversations, showToast]
  )
  summarizeTitleRef.current = summarizeConversationTitleAsync

  // Global keyboard shortcuts (Ctrl+N new chat, Ctrl+B sidebar, Ctrl+=/- /0 zoom)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const lower = e.key.toLowerCase()
      if (lower === 'n') {
        e.preventDefault()
        setActiveConvId(null)
        setInput('')
        setPendingAttachments([])
        schedulePersistConversations(conversationsRef.current, null)
        return
      }
      if (lower === 'b') {
        e.preventDefault()
        setSidebarOpen((v) => !v)
        return
      }
      const curr = settingsRef.current.pageZoom ?? 100
      let next: number | null = null
      if (e.key === '=' || e.key === '+' || e.code === 'Equal' || e.code === 'NumpadAdd') {
        next = Math.min(150, Math.round((curr + 5) / 5) * 5)
      } else if (e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
        next = Math.max(75, Math.round((curr - 5) / 5) * 5)
      } else if (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0') {
        next = 100
      }
      if (next !== null) {
        e.preventDefault()
        if (next !== curr || e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0') {
          void saveSettingsRef.current({ pageZoom: next })
          showToast(`页面缩放：${next}%`)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [schedulePersistConversations, showToast])

  const mutateAssistantMessage = useCallback(
    (
      conversationId: string,
      messageId: string,
      updater: (msg: ChatMessage) => ChatMessage,
      persist = true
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
        if (persist) {
          schedulePersistConversations(next, activeConvIdRef.current ?? conversationId)
        }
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
      const [persisted, kStatus, sStatus, rInfo, uState] = await Promise.all([
        window.deepseekUI.loadState(),
        window.deepseekUI.getApiKeyStatus(),
        window.deepseekUI.getSerperKeyStatus(),
        window.deepseekUI.getRuntimeInfo(),
        window.deepseekUI.getUpdateState()
      ])
      if (!mounted) return
      setSettings({ ...DEFAULT_SETTINGS, ...persisted.settings })
      const normalizedConvs = persisted.conversations.map((conv) => ({
        ...conv,
        messages: conv.messages.map((m) =>
          m.role === 'assistant' &&
          (m.status === 'streaming' || m.status === 'retrying' || m.status === 'repairing')
            ? {
                ...m,
                status: 'aborted' as const,
                statusNote: undefined,
                thinkingMs:
                  m.thinkingMs ??
                  (m.thinkingStartedAt ? Math.max(0, Date.now() - m.thinkingStartedAt) : undefined)
              }
            : m
        )
      }))
      setConversations(normalizedConvs)
      setActiveConvId(persisted.activeConversationId)
      setKeyStatus(kStatus)
      setSerperKeyStatus(sStatus)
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

    const offSettings = window.deepseekUI.onSettingsChanged((next) => {
      setSettings({ ...DEFAULT_SETTINGS, ...next })
    })

    const offNewChat = window.deepseekUI.onNewChatRequested(() => {
      setActiveConvId(null)
      setInput('')
      setPendingAttachments([])
      schedulePersistConversations(conversationsRef.current, null)
    })

    const offCloseDialog = window.deepseekUI.onCloseDialogRequested(() => {
      setCloseConfirmOpen(true)
    })

    const offStream = window.deepseekUI.onStreamEvent((ev: StreamChatEvent) => {
      const meta = streamMetaRef.current.get(ev.requestId)
      if (!meta) return

      if (ev.type === 'model') {
        mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
          ...m,
          effectiveModel: ev.effectiveModel
        }))
        if (ev.autoSwitched) {
          showToast('检测到图片附件，已自动切换至多模态模型 deepseek-flash')
        }
        return
      }

      if (ev.type === 'reasoning') {
        const ts = Date.now()
        if (!meta.isRepair && !meta.thinkingStartedAt) {
          meta.thinkingStartedAt = ts
        }
        meta.rawReasoning += ev.delta
        mutateAssistantMessage(
          meta.conversationId,
          meta.assistantMessageId,
          (m) => ({
            ...m,
            reasoningContent: meta.rawReasoning,
            thinkingStartedAt: m.thinkingStartedAt ?? meta.thinkingStartedAt
          }),
          false
        )
        return
      }

      if (ev.type === 'content') {
        meta.rawContent += ev.delta
        if (!meta.isRepair) {
          if (meta.thinkingStartedAt && meta.thinkingMs === undefined) {
            meta.thinkingMs = Math.max(0, Date.now() - meta.thinkingStartedAt)
          }
          mutateAssistantMessage(
            meta.conversationId,
            meta.assistantMessageId,
            (m) => ({
              ...m,
              content: meta.rawContent,
              thinkingMs: m.thinkingMs ?? meta.thinkingMs,
              status: 'streaming',
              statusNote: undefined
            }),
            false
          )
        } else {
          mutateAssistantMessage(
            meta.conversationId,
            meta.assistantMessageId,
            (m) => ({
              ...m,
              status: 'repairing',
              statusNote: '正在接收修复结果...'
            }),
            false
          )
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
          let fallbackContent = ''
          mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => {
            fallbackContent = m.content
            return {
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
            }
          })
          const targetConv = conversationsRef.current.find((c) => c.id === meta.conversationId)
          if (
            targetConv &&
            !targetConv.isDemo &&
            targetConv.titleSource !== 'user' &&
            targetConv.titleSource !== 'ai' &&
            targetConv.messages.filter((m) => m.role === 'assistant').length <= 1
          ) {
            void summarizeTitleRef.current(meta.conversationId, false, fallbackContent)
          }
          return
        }
        mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
          ...m,
          status: ev.code === 'ABORTED' ? 'aborted' : 'error',
          statusNote: undefined,
          thinkingMs:
            m.thinkingMs ??
            (meta.thinkingStartedAt ? Math.max(0, Date.now() - meta.thinkingStartedAt) : undefined),
          errorMessage: ev.code === 'ABORTED' ? undefined : ev.message
        }))
        return
      }

      if (ev.type === 'done') {
        streamMetaRef.current.delete(ev.requestId)
        setStreamingReqId((curr) => (curr === ev.requestId ? null : curr))

        if (!meta.isRepair && meta.thinkingStartedAt && meta.thinkingMs === undefined) {
          meta.thinkingMs = Math.max(0, Date.now() - meta.thinkingStartedAt)
        }

        const compiled = compileMdxDil(meta.rawContent, { isStreaming: false })

        if (!meta.isRepair && compiled.hasBlockingErrors) {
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
          let finalContent = meta.rawContent
          mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => {
            finalContent = stillBroken ? m.content : meta.rawContent
            return {
              ...m,
              content: finalContent,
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
            }
          })
          const targetConv = conversationsRef.current.find((c) => c.id === meta.conversationId)
          if (
            targetConv &&
            !targetConv.isDemo &&
            targetConv.titleSource !== 'user' &&
            targetConv.titleSource !== 'ai' &&
            targetConv.messages.filter((m) => m.role === 'assistant').length <= 1
          ) {
            void summarizeTitleRef.current(meta.conversationId, false, finalContent)
          }
          return
        }

        mutateAssistantMessage(meta.conversationId, meta.assistantMessageId, (m) => ({
          ...m,
          content: meta.rawContent,
          reasoningContent: meta.rawReasoning || m.reasoningContent,
          elapsedMs: ev.elapsedMs,
          firstTokenMs: ev.firstTokenMs ?? m.firstTokenMs,
          thinkingMs: m.thinkingMs ?? meta.thinkingMs,
          status: 'done',
          statusNote: undefined,
          diagnostics: compiled.diagnostics
        }))
        const targetConv = conversationsRef.current.find((c) => c.id === meta.conversationId)
        if (
          targetConv &&
          !targetConv.isDemo &&
          targetConv.titleSource !== 'user' &&
          targetConv.titleSource !== 'ai' &&
          targetConv.messages.filter((m) => m.role === 'assistant').length <= 1
        ) {
          void summarizeTitleRef.current(meta.conversationId, false, meta.rawContent)
        }
      }
    })

    return () => {
      mounted = false
      offUpdate()
      offSettings()
      offNewChat()
      offCloseDialog()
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

  const hasPendingImage = useMemo(
    () => pendingAttachments.some((a) => a.kind === 'image'),
    [pendingAttachments]
  )

  const handleStateSnapshotChange = useCallback(
    (messageId: string, snapshot: ViewStateSnapshot) => {
      viewStateMapRef.current.set(messageId, snapshot)
    },
    []
  )

  const handleNewChat = () => {
    setActiveConvId(null)
    setInput('')
    setPendingAttachments([])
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

  const startRename = (conv: Conversation, e?: React.MouseEvent) => {
    e?.stopPropagation()
    skipBlurSaveRef.current = false
    setEditingConvId(conv.id)
    setEditingTitle(conv.title)
  }

  const cancelRename = () => {
    skipBlurSaveRef.current = true
    setEditingConvId(null)
    setEditingTitle('')
  }

  const commitRename = (convId: string) => {
    if (skipBlurSaveRef.current) {
      skipBlurSaveRef.current = false
      return
    }
    const trimmed = editingTitle.trim()
    setEditingConvId(null)
    setEditingTitle('')
    if (!trimmed) return
    setConversations((prev) => {
      const existing = prev.find((c) => c.id === convId)
      if (!existing || existing.title === trimmed) return prev
      const next = prev.map((c) =>
        c.id === convId
          ? { ...c, title: trimmed.slice(0, 60), titleSource: 'user' as const, updatedAt: Date.now() }
          : c
      )
      schedulePersistConversations(next, activeConvIdRef.current)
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

  const handlePickAttachments = async (mode: 'image' | 'document' | 'code') => {
    try {
      const { attachments, errors } = await window.deepseekUI.pickAttachments(mode)
      if (attachments.length > 0) {
        setPendingAttachments((prev) => [...prev, ...attachments])
      }
      if (errors.length > 0) {
        showToast(errors[0])
      }
    } catch {
      showToast('打开文件选择器失败，请重试')
    }
  }

  const appendParsedFiles = async (files: File[]) => {
    if (files.length === 0) return
    const added: ChatAttachment[] = []
    let firstErr: string | null = null
    for (const file of files) {
      try {
        const buf = await file.arrayBuffer()
        const att = await window.deepseekUI.parseAttachmentBytes({
          name: file.name || `粘贴图片-${Date.now()}.png`,
          mimeType: file.type || '',
          bytes: new Uint8Array(buf)
        })
        added.push(att)
      } catch (err) {
        if (!firstErr) {
          firstErr = err instanceof Error ? err.message : `读取文件失败：${file.name}`
        }
      }
    }
    if (added.length > 0) {
      setPendingAttachments((prev) => [...prev, ...added])
    }
    if (firstErr) {
      showToast(firstErr)
    }
  }

  const handleTextareaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || [])
    const imageFiles: File[] = []
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile()
        if (f) imageFiles.push(f)
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault()
      void appendParsedFiles(imageFiles)
    }
  }

  const handleDragEnter = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types || []).includes('Files')) return
    e.preventDefault()
    dragDepthRef.current += 1
    setIsDraggingFile(true)
  }

  const handleDragOver = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types || []).includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types || []).includes('Files')) return
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setIsDraggingFile(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types || []).includes('Files')) return
    e.preventDefault()
    dragDepthRef.current = 0
    setIsDraggingFile(false)
    const files = Array.from(e.dataTransfer.files || [])
    void appendParsedFiles(files)
  }

  const removePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
  }

  const handleSend = async (overrideText?: string) => {
    const attachmentsToSend = overrideText !== undefined ? [] : pendingAttachments
    const rawText = (overrideText ?? input).trim()
    const text = rawText || (attachmentsToSend.length > 0 ? '请分析我上传的内容' : '')
    if (!text || streamingReqId) return

    if (!keyStatus.configured) {
      showToast('请先在设置中填写 DeepSeek API Key，或点击「离线演示」体验')
      setSettingsOpen(true)
      return
    }

    const now = Date.now()
    const userMsgId = `u-${now}`
    const assistantMsgId = `a-${now + 1}`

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
      attachedViewStateSummary: stateLoopbackText || undefined,
      attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined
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
      const titleSeed =
        rawText || (attachmentsToSend[0] ? `分析 ${attachmentsToSend[0].name}` : text)
      const newConv: Conversation = {
        id: `conv-${now}`,
        title: titleSeed.slice(0, 26),
        titleSource: 'seed',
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
    if (overrideText === undefined) {
      setPendingAttachments([])
    }
    setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60)

    const reqMessages: Array<{
      role: 'system' | 'user' | 'assistant'
      content: ApiMessageContent
    }> = [{ role: 'system', content: INTELLIGENT_UI_SYSTEM_PROMPT }]

    for (const msg of historyBefore) {
      if (msg.role === 'user') {
        reqMessages.push({
          role: 'user',
          content: buildApiMessageContent(
            msg.content,
            msg.attachments,
            msg.attachedViewStateSummary
          )
        })
      } else if (msg.role === 'assistant' && msg.content.trim()) {
        reqMessages.push({ role: 'assistant', content: msg.content })
      }
    }

    reqMessages.push({
      role: 'user',
      content: buildApiMessageContent(text, attachmentsToSend, stateLoopbackText || undefined)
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

  const handleRegenerate = async (assistantMessageId: string) => {
    if (streamingReqId || !activeConversation) return
    if (!keyStatus.configured) {
      showToast('请先在设置中填写 DeepSeek API Key')
      setSettingsOpen(true)
      return
    }
    const idx = activeConversation.messages.findIndex((m) => m.id === assistantMessageId)
    if (idx <= 0) return
    let userIdx = -1
    for (let i = idx - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === 'user') {
        userIdx = i
        break
      }
    }
    if (userIdx === -1) return

    const targetConvId = activeConversation.id
    const targetUserMsg = activeConversation.messages[userIdx]
    const historyBefore = activeConversation.messages.slice(0, userIdx)

    mutateAssistantMessage(targetConvId, assistantMessageId, (m) => ({
      ...m,
      content: '',
      reasoningContent: '',
      elapsedMs: undefined,
      thinkingStartedAt: undefined,
      thinkingMs: undefined,
      createdAt: Date.now(),
      diagnostics: undefined,
      degraded: false,
      repaired: false,
      errorMessage: undefined,
      model: settings.model,
      effectiveModel: undefined,
      reasoningEffort: settings.reasoningEffort,
      status: 'streaming',
      statusNote: '正在重新生成...'
    }))

    const reqMessages: Array<{
      role: 'system' | 'user' | 'assistant'
      content: ApiMessageContent
    }> = [{ role: 'system', content: INTELLIGENT_UI_SYSTEM_PROMPT }]

    for (const msg of historyBefore) {
      if (msg.role === 'user') {
        reqMessages.push({
          role: 'user',
          content: buildApiMessageContent(
            msg.content,
            msg.attachments,
            msg.attachedViewStateSummary
          )
        })
      } else if (msg.role === 'assistant' && msg.content.trim()) {
        reqMessages.push({ role: 'assistant', content: msg.content })
      }
    }

    reqMessages.push({
      role: 'user',
      content: buildApiMessageContent(
        targetUserMsg.content,
        targetUserMsg.attachments,
        targetUserMsg.attachedViewStateSummary
      )
    })

    const reqId = `regen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    streamMetaRef.current.set(reqId, {
      conversationId: targetConvId,
      assistantMessageId,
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
      <div className="flex h-full items-center justify-center bg-[var(--bg-main)] text-[13px] text-[var(--ink-secondary)]">
        正在启动 {APP_CONFIG.appName}...
      </div>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={260} skipDelayDuration={120}>
        <div className="flex h-full overflow-hidden bg-[var(--bg-main)] text-[var(--ink-primary)]">
          {/* Collapsible Left Sidebar */}
          {sidebarOpen && (
            <aside className="flex w-[264px] shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)]">
              <div className="flex items-center justify-between px-3 py-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-bg)] text-[11px] font-bold text-[var(--accent-fg)] shadow-2xs">
                    D
                  </span>
                  <span className="truncate text-[13px] font-semibold tracking-tight text-[var(--ink-primary)]">
                    Deepseek Intelligent UI
                  </span>
                </div>
                <ChromeIconButton
                  label="收起侧边栏"
                  shortcut="Ctrl+B"
                  tooltipSide="right"
                  onClick={() => setSidebarOpen(false)}
                >
                  <PanelLeft className="h-4 w-4" />
                </ChromeIconButton>
              </div>

              <div className="px-2.5 pb-2">
                <ShimmerNewChatButton onClick={handleNewChat} />
              </div>

          <div className="flex-1 select-none overflow-y-auto px-2 py-1">
            {conversations.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12px] text-[var(--ink-secondary)]">
                暂无历史对话
              </div>
            ) : (
              <ul className="space-y-0.5">
                {conversations.map((conv) => {
                  const active = conv.id === activeConvId
                  const isEditing = editingConvId === conv.id
                  const activeAssistant = conv.messages.find(
                    (m) =>
                      m.role === 'assistant' &&
                      (m.status === 'streaming' ||
                        m.status === 'retrying' ||
                        m.status === 'repairing')
                  )
                  const isSummarizing = summarizingConvIds.has(conv.id)
                  const statusLabel = activeAssistant
                    ? activeAssistant.status === 'retrying'
                      ? '重试中'
                      : activeAssistant.status === 'repairing'
                        ? '修复中'
                        : activeAssistant.content.trim().length === 0
                          ? '思考中'
                          : '生成中'
                    : isSummarizing
                      ? '总结中'
                      : null
                  return (
                    <li key={conv.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (!isEditing) setActiveConvId(conv.id)
                        }}
                        onKeyDown={(e) => {
                          if (!isEditing && e.key === 'Enter') setActiveConvId(conv.id)
                        }}
                        className={`group flex cursor-pointer items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-[12.5px] transition-colors ${
                          active
                            ? 'bg-[var(--bg-hover)] font-medium text-[var(--ink-primary)]'
                            : 'text-[var(--ink-primary)] opacity-85 hover:bg-[var(--bg-hover)] hover:opacity-100'
                        }`}
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          {activeAssistant ? (
                            <Loader2
                              className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-500 dark:text-blue-400"
                              aria-label={statusLabel || '思考中'}
                            />
                          ) : (
                            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
                          )}
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingTitle}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation()
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  commitRename(conv.id)
                                } else if (e.key === 'Escape') {
                                  e.preventDefault()
                                  cancelRename()
                                }
                              }}
                              onBlur={() => commitRename(conv.id)}
                              className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[12.5px] font-normal text-[var(--ink-primary)] outline-none focus:border-[var(--accent-bg)]"
                            />
                          ) : (
                            <span
                              className="truncate"
                              onDoubleClick={(e) => startRename(conv, e)}
                              title={`${conv.title}（双击或点击铅笔图标重命名）`}
                            >
                              {conv.title}
                            </span>
                          )}
                        </span>
                        {!isEditing && statusLabel && (
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none ${
                              activeAssistant
                                ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300'
                                : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                            } ${!activeAssistant ? 'group-hover:hidden' : ''}`}
                          >
                            {statusLabel}
                          </span>
                        )}
                        {!isEditing && (
                          <span className="ml-0.5 hidden shrink-0 items-center gap-0.5 group-hover:flex">
                            {!conv.isDemo && !activeAssistant && conv.titleSource !== 'user' && (
                              <AppTooltip content="AI 重新总结标题" side="top">
                                <button
                                  type="button"
                                  disabled={isSummarizing}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void summarizeConversationTitleAsync(conv.id, true)
                                  }}
                                  aria-label="AI 重新总结标题"
                                  className="rounded p-1 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-main)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                                  title="AI 重新总结标题"
                                >
                                  <Sparkles className={`h-3 w-3 ${isSummarizing ? 'animate-pulse' : ''}`} />
                                </button>
                              </AppTooltip>
                            )}
                            <AppTooltip content="重命名对话" side="top">
                              <button
                                type="button"
                                onClick={(e) => startRename(conv, e)}
                                aria-label="重命名对话"
                                className="rounded p-1 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-main)] hover:text-[var(--ink-primary)]"
                                title="重命名对话"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </AppTooltip>
                            <AppTooltip content="删除对话" side="top">
                              <button
                                type="button"
                                onClick={(e) => handleDeleteConversation(conv.id, e)}
                                aria-label="删除对话"
                                className="rounded p-1 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-main)] hover:text-red-500"
                                title="删除对话"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </AppTooltip>
                          </span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Sidebar footer: balance + tactile ops dock */}
          <div className="space-y-1.5 border-t border-[var(--border-hairline)] p-2.5 text-[12px]">
            {keyStatus.configured ? (
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-1.5 shadow-2xs">
                <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      balance?.ok
                        ? 'bg-emerald-500'
                        : balance?.error
                          ? 'bg-amber-500'
                          : 'bg-[var(--border-strong)]'
                    }`}
                  />
                  <Wallet className="h-3.5 w-3.5" />
                  <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                    {balance?.ok && balance.primaryCny
                      ? `¥${balance.primaryCny.total_balance}`
                      : balance?.error
                        ? '余额异常'
                        : '点击查余额'}
                  </span>
                </span>
                <ChromeIconButton
                  label="刷新余额"
                  tooltipSide="top"
                  onClick={() => void refreshBalance()}
                  className="p-1"
                >
                  <RefreshCw className={`h-3 w-3 ${balanceLoading ? 'animate-spin' : ''}`} />
                </ChromeIconButton>
              </div>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setSettingsOpen(true)}
                className="flex w-full items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-1.5 font-medium text-[var(--ink-primary)] shadow-2xs transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
              >
                <KeyRound className="h-3.5 w-3.5" />
                填入 DeepSeek API Key
              </motion.button>
            )}

            <div className="grid grid-cols-4 gap-0.5 rounded-xl border border-[var(--border-hairline)]/80 bg-[var(--bg-main)]/75 p-0.5 text-[11.5px]">
              <AppTooltip content="内置 44 类电路元件与符号库" side="top">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setSymbolLibOpen(true)}
                  className="flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                  图元
                </motion.button>
              </AppTooltip>
              <AppTooltip content="设置、主题与页面缩放" side="top">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setSettingsOpen(true)}
                  className="flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  <Settings className="h-3.5 w-3.5 shrink-0" />
                  设置
                </motion.button>
              </AppTooltip>
              <AppTooltip content="反馈问题或导出反馈包" side="top">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setFeedbackOpen(true)}
                  className="flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  <Bell className="h-3.5 w-3.5 shrink-0" />
                  反馈
                </motion.button>
              </AppTooltip>
              <AppTooltip content="检查软件更新" side="top">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => void handleCheckUpdates()}
                  className="relative flex items-center justify-center rounded-lg px-1 py-1.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                  title="检查更新"
                >
                  <span className="tabular-nums">v{runtimeInfo?.appVersion || APP_CONFIG.version}</span>
                  {(updateState.status === 'available' || updateState.status === 'downloaded') && (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--accent-blue)]" />
                  )}
                </motion.button>
              </AppTooltip>
            </div>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <main
        className="relative flex min-w-0 flex-1 flex-col bg-[var(--bg-main)]"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {/* Drag-and-drop overlay */}
        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[var(--accent-bg)] bg-[var(--bg-main)]/85 backdrop-blur-xs">
            <Upload className="h-8 w-8 text-[var(--ink-primary)]" />
            <div className="mt-2 text-[15px] font-semibold text-[var(--ink-primary)]">
              松开以上传图片或文档
            </div>
            <div className="mt-1 text-center text-[12px] text-[var(--ink-secondary)]">
              支持 PNG / JPG / WebP / GIF / BMP、PDF / Word / PPT / Excel / EPUB / RTF、TeX / Notebook / 代码与电路网表
            </div>
          </div>
        )}

        {/* Top Bar: model + command palette + reasoning effort switchers */}
        <header className="flex h-[54px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4">
          <div className="flex min-w-0 items-center gap-2">
            {!sidebarOpen && (
              <ChromeIconButton
                label="展开侧边栏"
                shortcut="Ctrl+B"
                onClick={() => setSidebarOpen(true)}
              >
                <PanelLeft className="h-4 w-4" />
              </ChromeIconButton>
            )}

            <SpringSegmentedControl<ModelId>
              layoutId="topbar-model-pill"
              tone="surface"
              value={settings.model}
              options={MODEL_OPTIONS}
              onChange={(nextModel) => void handleSaveSettings({ model: nextModel })}
            />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <CommandTriggerButton onClick={() => setCommandOpen(true)} />
            <span className="hidden text-[11.5px] text-[var(--ink-secondary)] xl:inline">
              思考强度
            </span>
            <SpringSegmentedControl<ReasoningEffortUI>
              layoutId="topbar-effort-pill"
              tone="accent"
              size="sm"
              value={settings.reasoningEffort}
              options={REASONING_EFFORT_OPTIONS}
              onChange={(nextEffort) => void handleSaveSettings({ reasoningEffort: nextEffort })}
            />
          </div>
        </header>

        {/* Scrollable chat body */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {!activeConversation ? (
            <div className="mx-auto flex max-w-[780px] flex-col items-center pt-6 pb-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-bg)] text-[18px] font-bold text-[var(--accent-fg)] shadow-xs">
                D
              </div>
              <h1 className="mt-4 text-[24px] font-semibold tracking-tight text-[var(--ink-primary)]">
                Deepseek Intelligent UI
              </h1>
              <p className="mt-1.5 text-center text-[14px] text-[var(--ink-secondary)]">
                回答不只是文字，而是为每个问题定制的自适应交互界面。
              </p>

              {/* First-run onboarding card when no API key is configured */}
              {!keyStatus.configured && (
                <div className="mt-6 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                        首次使用 · 3 步开始
                      </div>
                      <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">
                        1. 在 DeepSeek 开放平台创建 API Key → 2. 点击右侧填入（本机 DPAPI 加密）→ 3. 直接提问。没有 Key 也可先点击下方「离线演示」。
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenDemoScenario('demo-rc-lowpass')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <Play className="h-3.5 w-3.5" />
                        无 Key 离线试玩
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-bg)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--accent-fg)] hover:opacity-90"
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
                      className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-main)] p-4 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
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
                        <span className="inline-block rounded-full bg-[var(--bg-bubble)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                          {item.category}
                        </span>
                        <div className="mt-2 text-[14px] font-semibold text-[var(--ink-primary)]">
                          {item.title}
                        </div>
                        <div className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                          {item.hint}
                        </div>
                      </button>
                      <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-[11.5px]">
                        <button
                          type="button"
                          onClick={() => handleOpenDemoScenario(demoScenario.id)}
                          className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                        >
                          查看离线演示
                        </button>
                        {keyStatus.configured && (
                          <button
                            type="button"
                            onClick={() => void handleSend(item.prompt)}
                            className="font-medium text-[var(--ink-primary)] hover:underline"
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
              {activeConversation.messages.map((msg, msgIdx) => {
                let oriQuestion: string | undefined
                if (msg.role === 'assistant') {
                  for (let k = msgIdx - 1; k >= 0; k--) {
                    if (activeConversation.messages[k].role === 'user') {
                      oriQuestion = activeConversation.messages[k].content
                      break
                    }
                  }
                }
                return (
                  <MessageTurn
                    key={msg.id}
                    message={msg}
                    isDark={isDark}
                    oriQuestion={oriQuestion}
                    imageSearchEnabled={settings.imageSearchEnabled}
                    onStateSnapshotChange={handleStateSnapshotChange}
                    onRegenerate={handleRegenerate}
                    onToast={showToast}
                  />
                )
              })}
              <div ref={scrollEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Composer */}
        <div className="shrink-0 bg-[var(--bg-main)] px-4 pb-4 pt-2 sm:px-6">
          <div className="mx-auto max-w-[820px]">
            {latestViewStateSummary && (
              <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] text-[var(--ink-secondary)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-bg)]" />
                <span className="truncate">
                  追问将自动携带当前滑杆状态（view_state 回环）
                </span>
              </div>
            )}

            <div className="rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-bubble)] px-3 py-2.5 shadow-xs focus-within:border-[var(--accent-bg)]">
              {/* Pending Attachment Preview Strip */}
              {pendingAttachments.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                  {pendingAttachments.map((att) =>
                    att.kind === 'image' && att.dataUrl ? (
                      <div
                        key={att.id}
                        className="group relative h-14 w-14 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]"
                        title={att.name}
                      >
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removePendingAttachment(att.id)}
                          className="absolute right-0.5 top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                          title="移除图片"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <div
                        key={att.id}
                        className="inline-flex max-w-[260px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-1.5 text-[11.5px] text-[var(--ink-primary)]"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
                        <span className="truncate font-medium">{att.name}</span>
                        <span className="shrink-0 text-[10.5px] text-[var(--ink-secondary)]">
                          {att.pageCount ? `${att.pageCount}p · ` : ''}
                          {formatBytes(att.sizeBytes)}
                          {att.truncated ? ' · 截断' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => removePendingAttachment(att.id)}
                          className="ml-0.5 rounded-full p-0.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                          title="移除文档"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    )
                  )}

                  {hasPendingImage && settings.model === 'deepseek-v4-pro' && (
                    <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                      发送图片将自动使用 deepseek-flash
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-end gap-2">
                {/* Attach + button powered by Radix DropdownMenu */}
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] text-[var(--ink-primary)] transition-colors outline-none hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
                      title="上传图片或文档（也支持粘贴图片与拖拽）"
                      aria-label="上传附件"
                    >
                      <Plus className="h-4.5 w-4.5" />
                    </motion.button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      side="top"
                      align="start"
                      sideOffset={8}
                      className="z-40 w-[268px] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-1.5 shadow-xl outline-none"
                    >
                      <DropdownMenu.Item
                        onSelect={() => void handlePickAttachments('image')}
                        className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors outline-none data-[highlighted]:bg-[var(--bg-hover)]"
                      >
                        <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">上传图片</div>
                          <div className="text-[10.5px] text-[var(--ink-secondary)]">
                            PNG / JPG / WebP / GIF / BMP（可粘贴）
                          </div>
                        </div>
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() => void handlePickAttachments('document')}
                        className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors outline-none data-[highlighted]:bg-[var(--bg-hover)]"
                      >
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">上传文档</div>
                          <div className="text-[10.5px] text-[var(--ink-secondary)]">
                            PDF / Word(.docx,.doc) / PPT / Excel / EPUB / RTF / ODT
                          </div>
                        </div>
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() => void handlePickAttachments('code')}
                        className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors outline-none data-[highlighted]:bg-[var(--bg-hover)]"
                      >
                        <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">上传代码与数据</div>
                          <div className="text-[10.5px] text-[var(--ink-secondary)]">
                            MD / TXT / CSV / JSON / TeX / Notebook / C·Py·Verilog / .cir
                          </div>
                        </div>
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>

                <textarea
                  rows={1}
                  value={input}
                  onPaste={handleTextareaPaste}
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
                  placeholder="输入问题，或粘贴 / 拖入图片与文档（Shift+Enter 换行）"
                  className="max-h-40 flex-1 resize-none bg-transparent py-1.5 text-[14.5px] leading-relaxed text-[var(--ink-primary)] placeholder-[var(--ink-secondary)] outline-none"
                />

                {streamingReqId ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] transition-opacity hover:opacity-85"
                    title="停止生成"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!input.trim() && pendingAttachments.length === 0}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] transition-opacity hover:opacity-85 disabled:bg-[var(--border-hairline)] disabled:text-[var(--ink-secondary)]"
                    title="发送"
                  >
                    <ArrowUp className="h-4.5 w-4.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Modals */}
      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        conversations={conversations}
        currentModel={settings.model}
        currentEffort={settings.reasoningEffort}
        currentTheme={settings.theme || 'light'}
        pageZoom={settings.pageZoom ?? 100}
        onNewChat={handleNewChat}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onOpenSymbolLib={() => setSymbolLibOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onCheckUpdates={() => void handleCheckUpdates()}
        onRefreshBalance={() => void refreshBalance()}
        onSelectModel={(m) => void handleSaveSettings({ model: m })}
        onSelectEffort={(eff) => void handleSaveSettings({ reasoningEffort: eff })}
        onSelectTheme={(t) => void handleSaveSettings({ theme: t })}
        onZoomChange={(z) => {
          void handleSaveSettings({ pageZoom: z })
          showToast(`页面缩放：${z}%`)
        }}
        onSelectConversation={(id) => setActiveConvId(id)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        keyStatus={keyStatus}
        serperKeyStatus={serperKeyStatus}
        runtimeInfo={runtimeInfo}
        balance={balance}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onKeyChanged={setKeyStatus}
        onSerperKeyChanged={setSerperKeyStatus}
        onRefreshBalance={refreshBalance}
        onCheckUpdates={handleCheckUpdates}
        onToast={showToast}
      />

      <CloseConfirmModal
        open={closeConfirmOpen}
        onCancel={() => setCloseConfirmOpen(false)}
        onConfirm={(payload) => {
          setCloseConfirmOpen(false)
          void window.deepseekUI.confirmCloseAction(payload)
        }}
      />

      <SymbolLibraryModal
        open={symbolLibOpen}
        onClose={() => setSymbolLibOpen(false)}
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
        onDownload={() => void window.deepseekUI.downloadUpdate()}
        onInstall={() => void window.deepseekUI.installUpdate()}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--accent-bg)] px-4 py-2 text-[12.5px] font-medium text-[var(--accent-fg)] shadow-lg">
          {toast}
        </div>
      )}
        </div>
      </Tooltip.Provider>
    </MotionConfig>
  )
}
