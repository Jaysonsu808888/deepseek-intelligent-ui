import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, net, protocol, shell, Tray } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'fs'
import { APP_CONFIG, getGitHubReleasesUrl, getGitHubRepoUrl } from '@shared/appConfig'
import type {
  AppRuntimeInfo,
  AppSettings,
  CaptureRect,
  CloseBehavior,
  Conversation,
  FeedbackDraft,
  StreamChatEvent,
  StreamChatRequest,
  UpdateChannel
} from '@shared/types'
import {
  clearApiKey,
  clearSerperKey,
  getActiveApiKey,
  getActiveSerperKey,
  getApiKeyStatus,
  getSerperKeyStatus,
  saveApiKey,
  saveSerperKey,
  scrubSecrets
} from './security/secretStore'
import { clearImageCache, searchImagesForQuery } from './imageSearch/imageSearchService'
import {
  clampPageZoom,
  getFeedbackHistory,
  getSettings,
  loadPersistedState,
  saveConversations,
  updateSettings
} from './storage/store'
import {
  DeepSeekApiError,
  fetchDeepSeekBalance,
  generateConversationTitle,
  streamDeepSeekChat,
  warmupDeepSeekConnection
} from './deepseek/client'
import {
  applyUpdateChannel,
  checkForUpdates,
  downloadActiveUpdate,
  getUpdateState,
  initAutoUpdater,
  isPortableBuild,
  quitAndInstallUpdate
} from './updater/autoUpdater'
import { probeChinaConnectivity } from './updater/updateSources'
import {
  buildFeedbackPreview,
  captureMainWindowPng,
  exportFeedbackBundle,
  refreshFeedbackEntryStatus,
  resolveFeedbackRelayUrl,
  submitFeedback
} from './feedback/feedbackService'
import { initMainSentry } from './telemetry/sentry'
import { parseFileBuffer, pickAttachmentsDialog } from './attachments/attachmentService'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app-cache',
    privileges: { standard: true, secure: true, supportFetchAPI: true }
  }
])

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let trayBalloonShown = false
const activeStreams = new Map<string, AbortController>()

function getImageCacheDir(): string {
  return join(app.getPath('userData'), 'image-cache')
}

function resolveTrayIcon(): Electron.NativeImage {
  const candidates = app.isPackaged
    ? [
        join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'icon.ico'),
        join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'icon.png'),
        join(__dirname, '../../resources/icon.ico'),
        join(__dirname, '../../resources/icon.png')
      ]
    : [
        join(__dirname, '../../resources/icon.ico'),
        join(__dirname, '../../resources/icon.png')
      ]

  for (const p of candidates) {
    if (existsSync(p)) {
      const img = nativeImage.createFromPath(p)
      if (!img.isEmpty()) return img
    }
  }
  return nativeImage.createEmpty()
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function getEffectiveCloseBehavior(): CloseBehavior {
  const s = getSettings()
  if (s.closeBehavior === 'ask' || s.closeBehavior === 'tray' || s.closeBehavior === 'exit') {
    return s.closeBehavior
  }
  return s.closeToTray ? 'tray' : 'ask'
}

function hideToTray(): void {
  ensureTray()
  mainWindow?.hide()
  if (!trayBalloonShown && tray && process.platform === 'win32') {
    trayBalloonShown = true
    try {
      tray.displayBalloon({
        title: APP_CONFIG.appName,
        content: '已最小化到系统托盘并在后台运行，点击或双击托盘图标可重新打开。'
      })
    } catch {
      // Ignore balloon errors on unsupported shells
    }
  }
}

function syncTrayMenu(): void {
  if (!tray) return
  const behavior = getEffectiveCloseBehavior()
  const updateBehavior = (nextBehavior: CloseBehavior) => {
    const next = updateSettings({
      closeBehavior: nextBehavior,
      closeToTray: nextBehavior === 'tray'
    })
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('settings:changed', next)
    }
    applyTrayPreference(next.closeBehavior === 'tray')
  }
  const menu = Menu.buildFromTemplate([
    {
      label: '显示主窗口',
      click: () => showMainWindow()
    },
    {
      label: '新建对话',
      click: () => {
        showMainWindow()
        mainWindow?.webContents.send('app:new-chat')
      }
    },
    { type: 'separator' },
    {
      label: '关闭窗口行为',
      submenu: [
        {
          label: '每次关闭时询问',
          type: 'radio',
          checked: behavior === 'ask',
          click: () => updateBehavior('ask')
        },
        {
          label: '最小化到托盘',
          type: 'radio',
          checked: behavior === 'tray',
          click: () => updateBehavior('tray')
        },
        {
          label: '直接退出程序',
          type: 'radio',
          checked: behavior === 'exit',
          click: () => updateBehavior('exit')
        }
      ]
    },
    { type: 'separator' },
    {
      label: `退出 ${APP_CONFIG.appName}`,
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])
  tray.setContextMenu(menu)
}

function ensureTray(): void {
  if (tray) {
    syncTrayMenu()
    return
  }
  try {
    tray = new Tray(resolveTrayIcon())
    tray.setToolTip(APP_CONFIG.appName)
    tray.on('click', () => showMainWindow())
    tray.on('double-click', () => showMainWindow())
    syncTrayMenu()
  } catch {
    tray = null
  }
}

function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}

function applyTrayPreference(enabled: boolean): void {
  if (enabled) {
    ensureTray()
  } else if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isVisible()) {
    destroyTray()
  } else {
    syncTrayMenu()
  }
}

function applyPageZoom(zoomPercent?: number): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const pct = clampPageZoom(zoomPercent ?? getSettings().pageZoom)
  mainWindow.webContents.setZoomFactor(pct / 100)
}

function sendStreamEvent(event: StreamChatEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('deepseek:stream-event', event)
  }
}

function createWindow(): void {
  const initialTheme = getSettings().theme || 'light'
  const isInitialDark =
    initialTheme === 'dark' || (initialTheme === 'system' && nativeTheme.shouldUseDarkColors)
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: isInitialDark ? '#212121' : '#FFFFFF',
    title: APP_CONFIG.appName,
    icon: join(__dirname, '../../resources/icon.ico'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    applyPageZoom()
    mainWindow?.show()
  })

  mainWindow.webContents.on('did-finish-load', () => {
    applyPageZoom()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  mainWindow.on('close', (event) => {
    if (isQuitting) return
    const behavior = getEffectiveCloseBehavior()
    if (behavior === 'exit') return
    event.preventDefault()
    if (behavior === 'tray') {
      hideToTray()
      return
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
      mainWindow.webContents.send('app:request-close-dialog')
    }
  })

  mainWindow.on('closed', () => {
    for (const controller of activeStreams.values()) {
      controller.abort()
    }
    activeStreams.clear()
    mainWindow = null
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:get-runtime-info', (): AppRuntimeInfo => {
    const activeRelayUrl = resolveFeedbackRelayUrl()
    return {
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      nodeVersion: process.versions.node,
      platform: process.platform,
      arch: process.arch,
      isPackaged: app.isPackaged,
      isPortable: isPortableBuild(),
      updateSourceMode: getSettings().updateSourceMode || 'china-auto',
      activeRelayUrl,
      repoUrl: getGitHubRepoUrl(),
      releasesUrl: getGitHubReleasesUrl(),
      relayConfigured: Boolean(activeRelayUrl),
      sentryConfigured: Boolean(APP_CONFIG.sentryDsn)
    }
  })

  ipcMain.handle('app:open-external', async (_event, url: string) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
      await shell.openExternal(url)
      return true
    }
    return false
  })

  ipcMain.handle(
    'app:confirm-close-action',
    (_event, payload: { action: 'tray' | 'exit'; remember: boolean }) => {
      const action = payload?.action === 'exit' ? 'exit' : 'tray'
      if (payload?.remember) {
        const next = updateSettings({
          closeBehavior: action,
          closeToTray: action === 'tray'
        })
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('settings:changed', next)
        }
        syncTrayMenu()
      }
      if (action === 'tray') {
        hideToTray()
      } else {
        isQuitting = true
        destroyTray()
        app.quit()
      }
      return true
    }
  )

  ipcMain.handle('store:load', () => loadPersistedState())

  ipcMain.handle('store:save-settings', (_event, patch: Partial<AppSettings>) => {
    const next = updateSettings(patch)
    if (patch.updateChannel) {
      applyUpdateChannel(patch.updateChannel)
    }
    if (patch.theme) {
      nativeTheme.themeSource = patch.theme
    }
    if (patch.pageZoom !== undefined) {
      applyPageZoom(next.pageZoom)
    }
    if (patch.closeBehavior !== undefined || patch.closeToTray !== undefined) {
      applyTrayPreference(next.closeBehavior === 'tray')
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('settings:changed', next)
    }
    return next
  })

  ipcMain.handle(
    'store:save-conversations',
    (_event, conversations: Conversation[], activeConversationId: string | null) => {
      saveConversations(conversations, activeConversationId)
      return true
    }
  )

  ipcMain.handle('secret:get-status', () => getApiKeyStatus())
  ipcMain.handle('secret:save-key', (_event, key: string) => saveApiKey(key))
  ipcMain.handle('secret:clear-key', () => clearApiKey())

  ipcMain.handle('secret:get-serper-status', () => getSerperKeyStatus())
  ipcMain.handle('secret:save-serper-key', (_event, key: string) => saveSerperKey(key))
  ipcMain.handle('secret:clear-serper-key', () => clearSerperKey())

  ipcMain.handle(
    'images:search',
    async (_event, query: string, oriQuestion?: string) => {
      const settings = getSettings()
      const { key: deepSeekApiKey } = getActiveApiKey()
      const serperApiKey = getActiveSerperKey()
      return searchImagesForQuery({
        query,
        oriQuestion,
        enabled: settings.imageSearchEnabled,
        provider: settings.imageSearchProvider,
        baseUrl: settings.baseUrl,
        deepSeekApiKey,
        serperApiKey,
        cacheDir: getImageCacheDir()
      })
    }
  )

  ipcMain.handle('images:clear-cache', () => ({ removed: clearImageCache(getImageCacheDir()) }))

  ipcMain.handle('deepseek:balance', async (_event, overrideBaseUrl?: string) => {
    const { key } = getActiveApiKey()
    const settings = getSettings()
    return fetchDeepSeekBalance(key, overrideBaseUrl || settings.baseUrl)
  })

  ipcMain.handle('deepseek:test-connection', async (_event, testKey?: string, baseUrl?: string) => {
    const candidate = testKey?.trim() || getActiveApiKey().key
    const settings = getSettings()
    return fetchDeepSeekBalance(candidate, baseUrl || settings.baseUrl)
  })

  ipcMain.handle(
    'deepseek:summarize-title',
    async (
      _event,
      payload: {
        userText: string
        assistantContent: string
        attachmentNames?: string[]
      }
    ) => {
      const { key } = getActiveApiKey()
      const settings = getSettings()
      return generateConversationTitle({
        apiKey: key,
        baseUrl: settings.baseUrl,
        userText: payload?.userText || '',
        assistantContent: payload?.assistantContent || '',
        attachmentNames: payload?.attachmentNames
      })
    }
  )

  ipcMain.handle('deepseek:warmup', async (_event, overrideBaseUrl?: string) => {
    const settings = getSettings()
    return warmupDeepSeekConnection(overrideBaseUrl || settings.baseUrl)
  })

  ipcMain.handle('deepseek:stream-start', async (_event, req: StreamChatRequest) => {
    const { key } = getActiveApiKey()
    const settings = getSettings()
    const controller = new AbortController()
    activeStreams.set(req.requestId, controller)

    // Coalesce rapid SSE chunks (~28ms) while keeping first delta latency at 0ms
    const FLUSH_MS = 28
    let pendingReasoning = ''
    let pendingContent = ''
    let hasSentFirstDelta = false
    let flushTimer: ReturnType<typeof setTimeout> | null = null

    const flushPending = () => {
      if (flushTimer) {
        clearTimeout(flushTimer)
        flushTimer = null
      }
      if (pendingReasoning) {
        const chunk = pendingReasoning
        pendingReasoning = ''
        sendStreamEvent({ requestId: req.requestId, type: 'reasoning', delta: chunk })
      }
      if (pendingContent) {
        const chunk = pendingContent
        pendingContent = ''
        sendStreamEvent({ requestId: req.requestId, type: 'content', delta: chunk })
      }
    }

    const scheduleFlush = () => {
      if (!hasSentFirstDelta) {
        hasSentFirstDelta = true
        flushPending()
        return
      }
      if (!flushTimer) {
        flushTimer = setTimeout(flushPending, FLUSH_MS)
      }
    }

    // Execute async streaming without blocking invoke return
    void (async () => {
      try {
        const result = await streamDeepSeekChat({
          apiKey: key,
          baseUrl: req.baseUrl || settings.baseUrl,
          model: req.model,
          reasoningEffort: req.reasoningEffort,
          messages: req.messages,
          maxEmptyRetries: req.isRepair ? 1 : 2,
          signal: controller.signal,
          onReasoningDelta: (delta) => {
            pendingReasoning += delta
            scheduleFlush()
          },
          onContentDelta: (delta) => {
            pendingContent += delta
            scheduleFlush()
          },
          onStatus: (note) => {
            flushPending()
            sendStreamEvent({ requestId: req.requestId, type: 'status', note })
          },
          onEffectiveModel: (effectiveModel, autoSwitched) => {
            flushPending()
            sendStreamEvent({
              requestId: req.requestId,
              type: 'model',
              effectiveModel,
              autoSwitched
            })
          }
        })
        flushPending()
        sendStreamEvent({
          requestId: req.requestId,
          type: 'done',
          elapsedMs: result.elapsedMs,
          firstTokenMs: result.firstTokenMs,
          attemptCount: result.attemptCount
        })
      } catch (err) {
        flushPending()
        if (err instanceof DeepSeekApiError) {
          sendStreamEvent({
            requestId: req.requestId,
            type: 'error',
            code: err.code,
            message: scrubSecrets(err.message),
            statusCode: err.statusCode
          })
        } else {
          sendStreamEvent({
            requestId: req.requestId,
            type: 'error',
            code: 'UNKNOWN',
            message: scrubSecrets(err instanceof Error ? err.message : '未知错误')
          })
        }
      } finally {
        if (flushTimer) {
          clearTimeout(flushTimer)
          flushTimer = null
        }
        activeStreams.delete(req.requestId)
      }
    })()

    return { accepted: true }
  })

  ipcMain.handle('deepseek:stream-abort', (_event, requestId: string) => {
    const controller = activeStreams.get(requestId)
    if (controller) {
      controller.abort()
      activeStreams.delete(requestId)
      return true
    }
    return false
  })

  ipcMain.handle('updater:get-state', () => getUpdateState())
  ipcMain.handle('updater:check', async (_event, manual: boolean) => checkForUpdates(manual))
  ipcMain.handle('updater:download', async () => downloadActiveUpdate())
  ipcMain.handle('updater:probe-sources', async () => probeChinaConnectivity(getSettings()))
  ipcMain.handle('updater:set-channel', (_event, channel: UpdateChannel) => {
    const next = updateSettings({ updateChannel: channel })
    applyUpdateChannel(channel)
    return next
  })
  ipcMain.handle('updater:install', () => {
    isQuitting = true
    quitAndInstallUpdate()
    return true
  })

  ipcMain.handle('feedback:capture-window', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return ''
    return captureMainWindowPng(mainWindow)
  })
  ipcMain.handle('feedback:preview', (_event, draft: FeedbackDraft) => buildFeedbackPreview(draft))
  ipcMain.handle('feedback:submit', async (_event, draft: FeedbackDraft) => submitFeedback(draft))
  ipcMain.handle('feedback:history', () => getFeedbackHistory())
  ipcMain.handle('feedback:refresh-status', async (_event, entryId: string) =>
    refreshFeedbackEntryStatus(entryId)
  )
  ipcMain.handle('feedback:export', async (_event, draft: FeedbackDraft) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { saved: false }
    return exportFeedbackBundle(mainWindow, draft)
  })

  ipcMain.handle(
    'export:capture-rect-png',
    async (_event, rect: CaptureRect, suggestedName?: string) => {
      if (!mainWindow || mainWindow.isDestroyed()) return { saved: false }
      const bounds = mainWindow.getContentBounds()
      const safeRect = {
        x: Math.max(0, Math.floor(rect.x)),
        y: Math.max(0, Math.floor(rect.y)),
        width: Math.max(10, Math.min(bounds.width - Math.max(0, Math.floor(rect.x)), Math.ceil(rect.width))),
        height: Math.max(10, Math.min(bounds.height - Math.max(0, Math.floor(rect.y)), Math.ceil(rect.height)))
      }
      const image = await mainWindow.webContents.capturePage(safeRect)
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: '导出交互卡片截图',
        defaultPath: suggestedName || `deepseek-intelligent-ui-${Date.now()}.png`,
        filters: [{ name: 'PNG 图片', extensions: ['png'] }]
      })
      if (canceled || !filePath) {
        return { saved: false }
      }
      writeFileSync(filePath, image.toPNG())
      return { saved: true, path: filePath }
    }
  )

  ipcMain.handle(
    'attachments:pick',
    async (_event, mode: 'image' | 'document' | 'code' | 'any' = 'any') => {
      if (!mainWindow || mainWindow.isDestroyed()) return { attachments: [], errors: [] }
      return pickAttachmentsDialog(mainWindow, mode)
    }
  )

  ipcMain.handle(
    'attachments:parse-bytes',
    async (
      _event,
      payload: { name: string; mimeType: string; bytes: Uint8Array | ArrayBuffer }
    ) => {
      const buf = Buffer.from(
        payload.bytes instanceof ArrayBuffer ? new Uint8Array(payload.bytes) : payload.bytes
      )
      return parseFileBuffer(payload.name, payload.mimeType || '', buf)
    }
  )

  ipcMain.handle('export:save-file', async (_event, filename: string, content: string) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { saved: false }
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: '保存文件',
      defaultPath: filename
    })
    if (canceled || !filePath) return { saved: false }
    writeFileSync(filePath, content, 'utf-8')
    return { saved: true, path: filePath }
  })
}

function migrateLegacyUserData(): void {
  try {
    const legacyDir = join(app.getPath('appData'), 'deepseek-agent-ui')
    const currentDir = app.getPath('userData')
    if (legacyDir === currentDir || !existsSync(legacyDir)) return
    mkdirSync(currentDir, { recursive: true })
    for (const filename of ['Local State', 'deepseek-secret.bin', 'state.json']) {
      const src = join(legacyDir, filename)
      const dst = join(currentDir, filename)
      if (existsSync(src) && !existsSync(dst)) {
        copyFileSync(src, dst)
      }
    }
  } catch {
    // Non-fatal migration error
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.on('before-quit', () => {
    isQuitting = true
  })

  app.on('will-quit', () => {
    destroyTray()
  })

  app.whenReady().then(() => {
    migrateLegacyUserData()
    nativeTheme.themeSource = getSettings().theme || 'light'
    protocol.handle('app-cache', (request) => {
      try {
        const parsed = new URL(request.url)
        if (parsed.hostname !== 'image') {
          return new Response('Forbidden', { status: 403 })
        }
        const filename = parsed.pathname.replace(/^\/+/, '')
        if (!/^[a-f0-9]{16,64}\.(png|jpe?g|webp|gif)$/i.test(filename)) {
          return new Response('Invalid filename', { status: 400 })
        }
        const filePath = join(getImageCacheDir(), filename)
        if (!existsSync(filePath)) {
          return new Response('Not found', { status: 404 })
        }
        return net.fetch(pathToFileURL(filePath).toString())
      } catch {
        return new Response('Bad request', { status: 400 })
      }
    })
    app.setAccessibilitySupportEnabled(true)
    registerIpcHandlers()
    createWindow()
    if (getSettings().telemetryEnabled) {
      initMainSentry()
    }
    setTimeout(() => {
      void warmupDeepSeekConnection(getSettings().baseUrl)
    }, 250)
    if (getEffectiveCloseBehavior() === 'tray') {
      ensureTray()
    }
    initAutoUpdater()

    // Silent startup update check in packaged builds
    if (app.isPackaged) {
      setTimeout(() => {
        void checkForUpdates(false)
      }, 3500)
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      } else {
        showMainWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && getEffectiveCloseBehavior() !== 'tray') {
      app.quit()
    }
  })
}
