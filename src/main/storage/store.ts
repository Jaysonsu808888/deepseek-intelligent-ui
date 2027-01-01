import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { APP_CONFIG } from '@shared/appConfig'
import type { AppSettings, Conversation, PersistedState } from '@shared/types'

const STATE_FILENAME = 'state.json'

export function clampPageZoom(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val)
  if (!Number.isFinite(num)) return 100
  const clamped = Math.min(150, Math.max(75, num))
  return Math.round(clamped / 5) * 5
}

export const DEFAULT_SETTINGS: AppSettings = {
  baseUrl: APP_CONFIG.defaultBaseUrl,
  model: 'deepseek-flash',
  reasoningEffort: 'high',
  updateChannel: 'stable',
  telemetryEnabled: false,
  feedbackRelayUrl: APP_CONFIG.feedbackRelayUrl,
  theme: 'light',
  pageZoom: 100,
  imageSearchEnabled: true,
  imageSearchProvider: 'auto',
  closeToTray: false,
  closeBehavior: 'ask'
}

let memoryCache: PersistedState | null = null

export function resetStoreCache(): void {
  memoryCache = null
}

function getStatePath(): string {
  return join(app.getPath('userData'), STATE_FILENAME)
}

function defaultState(): PersistedState {
  return {
    settings: { ...DEFAULT_SETTINGS },
    conversations: [],
    activeConversationId: null
  }
}

export function loadPersistedState(): PersistedState {
  if (memoryCache) {
    return memoryCache
  }
  const filePath = getStatePath()
  if (!existsSync(filePath)) {
    memoryCache = defaultState()
    return memoryCache
  }
  try {
    const raw = readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    const rawSettings: Partial<AppSettings> = parsed.settings || {}
    const resolvedCloseBehavior =
      rawSettings.closeBehavior === 'ask' ||
      rawSettings.closeBehavior === 'tray' ||
      rawSettings.closeBehavior === 'exit'
        ? rawSettings.closeBehavior
        : rawSettings.closeToTray
          ? 'tray'
          : 'ask'
    memoryCache = {
      settings: {
        ...DEFAULT_SETTINGS,
        ...rawSettings,
        pageZoom: clampPageZoom(rawSettings.pageZoom),
        closeBehavior: resolvedCloseBehavior,
        closeToTray: resolvedCloseBehavior === 'tray'
      },
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      activeConversationId:
        typeof parsed.activeConversationId === 'string' ? parsed.activeConversationId : null
    }
    return memoryCache
  } catch {
    memoryCache = defaultState()
    return memoryCache
  }
}

function saveAtomic(state: PersistedState): void {
  const filePath = getStatePath()
  const tmpPath = `${filePath}.tmp`
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8')
  renameSync(tmpPath, filePath)
  memoryCache = state
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const current = loadPersistedState()
  let nextCloseBehavior =
    current.settings.closeBehavior ?? (current.settings.closeToTray ? 'tray' : 'ask')
  if (patch.closeBehavior !== undefined) {
    nextCloseBehavior = patch.closeBehavior
  } else if (patch.closeToTray !== undefined) {
    nextCloseBehavior = patch.closeToTray ? 'tray' : 'exit'
  }
  const nextSettings: AppSettings = {
    ...current.settings,
    ...patch,
    pageZoom: clampPageZoom(patch.pageZoom ?? current.settings.pageZoom),
    closeBehavior: nextCloseBehavior,
    closeToTray: nextCloseBehavior === 'tray',
    baseUrl: (patch.baseUrl ?? current.settings.baseUrl).trim().replace(/\/+$/, '') || APP_CONFIG.defaultBaseUrl,
    feedbackRelayUrl: (patch.feedbackRelayUrl ?? current.settings.feedbackRelayUrl).trim()
  }
  saveAtomic({
    ...current,
    settings: nextSettings
  })
  return nextSettings
}

export function saveConversations(
  conversations: Conversation[],
  activeConversationId: string | null
): void {
  const current = loadPersistedState()
  saveAtomic({
    ...current,
    conversations,
    activeConversationId
  })
}

export function getSettings(): AppSettings {
  return loadPersistedState().settings
}
