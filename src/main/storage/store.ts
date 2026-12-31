import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { APP_CONFIG } from '@shared/appConfig'
import type { AppSettings, Conversation, PersistedState } from '@shared/types'

const STATE_FILENAME = 'state.json'

export const DEFAULT_SETTINGS: AppSettings = {
  baseUrl: APP_CONFIG.defaultBaseUrl,
  model: 'deepseek-flash',
  reasoningEffort: 'high',
  updateChannel: 'stable',
  telemetryEnabled: false,
  feedbackRelayUrl: APP_CONFIG.feedbackRelayUrl,
  theme: 'light',
  imageSearchEnabled: true,
  imageSearchProvider: 'auto',
  closeToTray: false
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
  const filePath = getStatePath()
  if (!existsSync(filePath)) {
    return defaultState()
  }
  try {
    const raw = readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {})
      },
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      activeConversationId:
        typeof parsed.activeConversationId === 'string' ? parsed.activeConversationId : null
    }
  } catch {
    return defaultState()
  }
}

function saveAtomic(state: PersistedState): void {
  const filePath = getStatePath()
  const tmpPath = `${filePath}.tmp`
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8')
  renameSync(tmpPath, filePath)
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const current = loadPersistedState()
  const nextSettings: AppSettings = {
    ...current.settings,
    ...patch,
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
