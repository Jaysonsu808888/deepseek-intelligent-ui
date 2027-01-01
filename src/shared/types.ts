export type ModelId = 'deepseek-flash' | 'deepseek-v4-pro'
export type ReasoningEffortUI = 'off' | 'low' | 'medium' | 'high' | 'extra'
export type UpdateChannel = 'stable' | 'beta'
export type ThemeMode = 'light' | 'dark' | 'system'
export type ImageSearchProvider = 'auto' | 'deepseek' | 'serper'
export type CloseBehavior = 'ask' | 'tray' | 'exit'
export type MessageViewMode = 'interactive' | 'source' | 'diagnostics'

export type DiagnosticSeverity = 'info' | 'warning' | 'error'

export interface ValidationDiagnostic {
  code:
    | 'STRIPPED_FORBIDDEN_PROP'
    | 'UNKNOWN_COMPONENT'
    | 'INVALID_PROP'
    | 'AUTO_CLOSED_TAG'
    | 'PARSE_ERROR'
    | 'SANDBOX_ERROR'
    | 'SEMANTIC_REF_ERROR'
    | 'REPAIR_TRIGGERED'
    | 'REPAIR_FAILED'
  severity: DiagnosticSeverity
  message: string
  component?: string
  prop?: string
}

export interface ViewStateSnapshot {
  state: Record<string, unknown>
  computed: Record<string, unknown>
  updatedAt: number
}

export interface ChatAttachment {
  id: string
  kind: 'image' | 'document'
  name: string
  mimeType: string
  sizeBytes: number
  dataUrl?: string
  extractedText?: string
  truncated?: boolean
  pageCount?: number
}

export type ApiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'auto' | 'low' | 'high' } }

export type ApiMessageContent = string | ApiContentPart[]

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  reasoningContent?: string
  createdAt: number
  model?: ModelId
  effectiveModel?: ModelId
  reasoningEffort?: ReasoningEffortUI
  elapsedMs?: number
  firstTokenMs?: number
  thinkingStartedAt?: number
  thinkingMs?: number
  status?: 'streaming' | 'retrying' | 'repairing' | 'done' | 'error' | 'aborted'
  statusNote?: string
  errorMessage?: string
  diagnostics?: ValidationDiagnostic[]
  degraded?: boolean
  repaired?: boolean
  isDemo?: boolean
  viewState?: ViewStateSnapshot
  attachedViewStateSummary?: string
  attachments?: ChatAttachment[]
}

export interface Conversation {
  id: string
  title: string
  titleSource?: 'seed' | 'ai' | 'user'
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
  isDemo?: boolean
}

export interface AppSettings {
  baseUrl: string
  model: ModelId
  reasoningEffort: ReasoningEffortUI
  updateChannel: UpdateChannel
  telemetryEnabled: boolean
  feedbackRelayUrl: string
  theme: ThemeMode
  pageZoom: number
  imageSearchEnabled: boolean
  imageSearchProvider: ImageSearchProvider
  closeToTray: boolean
  closeBehavior: CloseBehavior
}

export interface ApiKeyStatus {
  configured: boolean
  masked: string
  source: 'stored' | 'env' | 'none'
  encryptionAvailable: boolean
}

export interface SerperKeyStatus {
  configured: boolean
  masked: string
  encryptionAvailable: boolean
}

export interface ImageSearchCandidate {
  id: string
  cachedUrl?: string
  proxyUrl?: string
  originUrl?: string
  title: string
  alt?: string
  siteName: string
  pageUrl: string
  width?: number
  height?: number
  rerankScore?: number
  provider: 'deepseek' | 'serper'
}

export interface ImageSearchResponse {
  ok: boolean
  query: string
  providerUsed?: 'deepseek' | 'serper' | 'cache'
  candidates: ImageSearchCandidate[]
  disabled?: boolean
  error?: string
}

export interface BalanceInfo {
  currency: string
  total_balance: string
  granted_balance: string
  topped_up_balance: string
}

export interface UserBalanceResponse {
  ok: boolean
  isAvailable?: boolean
  balanceInfos?: BalanceInfo[]
  primaryCny?: BalanceInfo
  error?: string
  checkedAt: number
}

export interface StreamChatRequest {
  requestId: string
  messages: Array<{
    role: 'system' | 'user' | 'assistant'
    content: ApiMessageContent
  }>
  model: ModelId
  reasoningEffort: ReasoningEffortUI
  baseUrl?: string
  isRepair?: boolean
}

export type StreamChatEvent =
  | { requestId: string; type: 'reasoning'; delta: string }
  | { requestId: string; type: 'content'; delta: string }
  | { requestId: string; type: 'status'; note: string }
  | { requestId: string; type: 'model'; effectiveModel: ModelId; autoSwitched: boolean }
  | { requestId: string; type: 'done'; elapsedMs: number; attemptCount: number; firstTokenMs?: number }
  | { requestId: string; type: 'error'; code: string; message: string; statusCode?: number }

export interface UpdateState {
  status:
    | 'idle'
    | 'dev-mode'
    | 'checking'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'not-available'
    | 'error'
  channel: UpdateChannel
  currentVersion: string
  version?: string
  releaseNotes?: string
  releaseDate?: string
  percent?: number
  bytesPerSecond?: number
  transferred?: number
  total?: number
  error?: string
  manualDownloadUrl: string
}

export interface FeedbackDraft {
  category: 'bug' | 'ui-layout' | 'feature' | 'other'
  title: string
  description: string
  contact?: string
  screenshotDataUrl?: string
  includeActiveMessageStructure: boolean
  activeMessageStructure?: string
  currentModel?: ModelId
  currentEffort?: ReasoningEffortUI
}

export interface FeedbackPreview {
  title: string
  markdownBody: string
  metadata: {
    appVersion: string
    os: string
    arch: string
    electronVersion: string
    model: string
    reasoningEffort: string
    hasScreenshot: boolean
    screenshotBytes: number
    includedStructure: boolean
  }
  relayConfigured: boolean
  fallbackIssueUrl: string
}

export interface FeedbackSubmitResult {
  ok: boolean
  mode: 'relay' | 'fallback'
  issueUrl?: string
  message: string
}

export interface CaptureRect {
  x: number
  y: number
  width: number
  height: number
}

export interface AppRuntimeInfo {
  appVersion: string
  electronVersion: string
  chromeVersion: string
  nodeVersion: string
  platform: string
  arch: string
  isPackaged: boolean
  repoUrl: string
  releasesUrl: string
  relayConfigured: boolean
  sentryConfigured: boolean
}

export interface PersistedState {
  settings: AppSettings
  conversations: Conversation[]
  activeConversationId: string | null
}
