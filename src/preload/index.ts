import { contextBridge, ipcRenderer } from 'electron'
import type {
  ApiKeyStatus,
  AppRuntimeInfo,
  AppSettings,
  CaptureRect,
  ChatAttachment,
  Conversation,
  FeedbackDraft,
  FeedbackHistoryEntry,
  FeedbackPreview,
  FeedbackSubmitResult,
  ImageSearchResponse,
  PersistedState,
  SerperKeyStatus,
  StreamChatEvent,
  StreamChatRequest,
  UpdateChannel,
  UpdateSourceProbeResult,
  UpdateState,
  UserBalanceResponse
} from '@shared/types'

export interface DeepSeekUIBridge {
  getRuntimeInfo: () => Promise<AppRuntimeInfo>
  openExternal: (url: string) => Promise<boolean>

  loadState: () => Promise<PersistedState>
  saveSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  saveConversations: (conversations: Conversation[], activeConversationId: string | null) => Promise<boolean>

  getApiKeyStatus: () => Promise<ApiKeyStatus>
  saveApiKey: (key: string) => Promise<ApiKeyStatus>
  clearApiKey: () => Promise<ApiKeyStatus>

  getSerperKeyStatus: () => Promise<SerperKeyStatus>
  saveSerperKey: (key: string) => Promise<SerperKeyStatus>
  clearSerperKey: () => Promise<SerperKeyStatus>

  searchImages: (query: string, oriQuestion?: string) => Promise<ImageSearchResponse>
  clearImageCache: () => Promise<{ removed: number }>

  getBalance: (baseUrl?: string) => Promise<UserBalanceResponse>
  testConnection: (testKey?: string, baseUrl?: string) => Promise<UserBalanceResponse>
  warmupConnection: (baseUrl?: string) => Promise<{ ok: boolean; latencyMs: number }>
  summarizeConversationTitle: (payload: {
    userText: string
    assistantContent: string
    attachmentNames?: string[]
  }) => Promise<{ ok: boolean; title?: string; error?: string }>

  startStream: (req: StreamChatRequest) => Promise<{ accepted: boolean }>
  abortStream: (requestId: string) => Promise<boolean>
  onStreamEvent: (handler: (event: StreamChatEvent) => void) => () => void

  getUpdateState: () => Promise<UpdateState>
  checkForUpdates: (manual: boolean) => Promise<UpdateState>
  downloadUpdate: () => Promise<UpdateState>
  probeUpdateSources: () => Promise<UpdateSourceProbeResult[]>
  setUpdateChannel: (channel: UpdateChannel) => Promise<AppSettings>
  installUpdate: () => Promise<boolean>
  onUpdateState: (handler: (state: UpdateState) => void) => () => void

  captureWindow: () => Promise<string>
  previewFeedback: (draft: FeedbackDraft) => Promise<FeedbackPreview>
  submitFeedback: (draft: FeedbackDraft) => Promise<FeedbackSubmitResult>
  getFeedbackHistory: () => Promise<FeedbackHistoryEntry[]>
  refreshFeedbackStatus: (entryId: string) => Promise<FeedbackHistoryEntry | null>
  exportFeedbackBundle: (draft: FeedbackDraft) => Promise<{ saved: boolean; path?: string }>

  captureRectPng: (rect: CaptureRect, suggestedName?: string) => Promise<{ saved: boolean; path?: string }>
  saveFile: (filename: string, content: string) => Promise<{ saved: boolean; path?: string }>
  pickAttachments: (mode?: 'image' | 'document' | 'code' | 'any') => Promise<{ attachments: ChatAttachment[]; errors: string[] }>
  parseAttachmentBytes: (payload: {
    name: string
    mimeType: string
    bytes: Uint8Array | ArrayBuffer
  }) => Promise<ChatAttachment>

  onSettingsChanged: (handler: (settings: AppSettings) => void) => () => void
  onNewChatRequested: (handler: () => void) => () => void
  confirmCloseAction: (payload: { action: 'tray' | 'exit'; remember: boolean }) => Promise<boolean>
  onCloseDialogRequested: (handler: () => void) => () => void
}

const bridge: DeepSeekUIBridge = {
  getRuntimeInfo: () => ipcRenderer.invoke('app:get-runtime-info'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),

  loadState: () => ipcRenderer.invoke('store:load'),
  saveSettings: (patch) => ipcRenderer.invoke('store:save-settings', patch),
  saveConversations: (conversations, activeConversationId) =>
    ipcRenderer.invoke('store:save-conversations', conversations, activeConversationId),

  getApiKeyStatus: () => ipcRenderer.invoke('secret:get-status'),
  saveApiKey: (key) => ipcRenderer.invoke('secret:save-key', key),
  clearApiKey: () => ipcRenderer.invoke('secret:clear-key'),

  getSerperKeyStatus: () => ipcRenderer.invoke('secret:get-serper-status'),
  saveSerperKey: (key) => ipcRenderer.invoke('secret:save-serper-key', key),
  clearSerperKey: () => ipcRenderer.invoke('secret:clear-serper-key'),

  searchImages: (query, oriQuestion) => ipcRenderer.invoke('images:search', query, oriQuestion),
  clearImageCache: () => ipcRenderer.invoke('images:clear-cache'),

  getBalance: (baseUrl) => ipcRenderer.invoke('deepseek:balance', baseUrl),
  testConnection: (testKey, baseUrl) => ipcRenderer.invoke('deepseek:test-connection', testKey, baseUrl),
  warmupConnection: (baseUrl) => ipcRenderer.invoke('deepseek:warmup', baseUrl),
  summarizeConversationTitle: (payload) => ipcRenderer.invoke('deepseek:summarize-title', payload),

  startStream: (req) => ipcRenderer.invoke('deepseek:stream-start', req),
  abortStream: (requestId) => ipcRenderer.invoke('deepseek:stream-abort', requestId),
  onStreamEvent: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: StreamChatEvent) => handler(payload)
    ipcRenderer.on('deepseek:stream-event', listener)
    return () => ipcRenderer.removeListener('deepseek:stream-event', listener)
  },

  getUpdateState: () => ipcRenderer.invoke('updater:get-state'),
  checkForUpdates: (manual) => ipcRenderer.invoke('updater:check', manual),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  probeUpdateSources: () => ipcRenderer.invoke('updater:probe-sources'),
  setUpdateChannel: (channel) => ipcRenderer.invoke('updater:set-channel', channel),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateState: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: UpdateState) => handler(payload)
    ipcRenderer.on('updater:state', listener)
    return () => ipcRenderer.removeListener('updater:state', listener)
  },

  captureWindow: () => ipcRenderer.invoke('feedback:capture-window'),
  previewFeedback: (draft) => ipcRenderer.invoke('feedback:preview', draft),
  submitFeedback: (draft) => ipcRenderer.invoke('feedback:submit', draft),
  getFeedbackHistory: () => ipcRenderer.invoke('feedback:history'),
  refreshFeedbackStatus: (entryId) => ipcRenderer.invoke('feedback:refresh-status', entryId),
  exportFeedbackBundle: (draft) => ipcRenderer.invoke('feedback:export', draft),

  captureRectPng: (rect, suggestedName) =>
    ipcRenderer.invoke('export:capture-rect-png', rect, suggestedName),
  saveFile: (filename, content) => ipcRenderer.invoke('export:save-file', filename, content),
  pickAttachments: (mode = 'any') => ipcRenderer.invoke('attachments:pick', mode),
  parseAttachmentBytes: (payload) => ipcRenderer.invoke('attachments:parse-bytes', payload),

  onSettingsChanged: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, next: AppSettings) => handler(next)
    ipcRenderer.on('settings:changed', listener)
    return () => ipcRenderer.removeListener('settings:changed', listener)
  },
  onNewChatRequested: (handler) => {
    const listener = () => handler()
    ipcRenderer.on('app:new-chat', listener)
    return () => ipcRenderer.removeListener('app:new-chat', listener)
  },
  confirmCloseAction: (payload) => ipcRenderer.invoke('app:confirm-close-action', payload),
  onCloseDialogRequested: (handler) => {
    const listener = () => handler()
    ipcRenderer.on('app:request-close-dialog', listener)
    return () => ipcRenderer.removeListener('app:request-close-dialog', listener)
  }
}

contextBridge.exposeInMainWorld('deepseekUI', bridge)
