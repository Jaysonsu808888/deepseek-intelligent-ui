import { app, BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log'
import { APP_CONFIG, getGitHubReleasesUrl } from '@shared/appConfig'
import type { UpdateChannel, UpdateState } from '@shared/types'
import { getSettings } from '../storage/store'

let initialized = false
let currentState: UpdateState = {
  status: 'idle',
  channel: 'stable',
  currentVersion: APP_CONFIG.version,
  manualDownloadUrl: getGitHubReleasesUrl()
}

function getMainWindow(): BrowserWindow | null {
  const wins = BrowserWindow.getAllWindows()
  return wins[0] ?? null
}

function broadcast(state: UpdateState): void {
  currentState = state
  const win = getMainWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send('updater:state', state)
  }
}

function normalizeReleaseNotes(notes: unknown): string {
  if (!notes) return ''
  if (typeof notes === 'string') return notes
  if (Array.isArray(notes)) {
    return notes
      .map((entry) => {
        if (typeof entry === 'string') return entry
        if (entry && typeof entry === 'object' && 'note' in entry) {
          return String((entry as { note?: string }).note || '')
        }
        return ''
      })
      .filter(Boolean)
      .join('\n\n')
  }
  return ''
}

export function applyUpdateChannel(channel: UpdateChannel): void {
  autoUpdater.channel = channel === 'beta' ? 'beta' : 'latest'
  autoUpdater.allowPrerelease = channel === 'beta'
  autoUpdater.allowDowngrade = false
  currentState = {
    ...currentState,
    channel
  }
}

export function initAutoUpdater(): void {
  if (initialized) return
  initialized = true

  log.transports.file.level = 'info'
  autoUpdater.logger = log
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = false

  const settings = getSettings()
  applyUpdateChannel(settings.updateChannel)
  currentState = {
    status: app.isPackaged ? 'idle' : 'dev-mode',
    channel: settings.updateChannel,
    currentVersion: app.getVersion(),
    manualDownloadUrl: getGitHubReleasesUrl()
  }

  autoUpdater.on('checking-for-update', () => {
    broadcast({
      ...currentState,
      status: 'checking',
      error: undefined
    })
  })

  autoUpdater.on('update-available', (info) => {
    broadcast({
      ...currentState,
      status: 'available',
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      percent: 0,
      error: undefined
    })
  })

  autoUpdater.on('update-not-available', () => {
    broadcast({
      ...currentState,
      status: 'not-available',
      error: undefined
    })
  })

  autoUpdater.on('download-progress', (progress) => {
    broadcast({
      ...currentState,
      status: 'downloading',
      percent: Math.round(progress.percent),
      bytesPerSecond: progress.bytesPerSecond,
      transferred: progress.transferred,
      total: progress.total
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    broadcast({
      ...currentState,
      status: 'downloaded',
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      percent: 100
    })
  })

  autoUpdater.on('error', (err) => {
    const raw = err instanceof Error ? err.message : String(err)
    broadcast({
      ...currentState,
      status: 'error',
      error: `自动更新检查或下载失败：${raw}。你可以点击下方链接手动前往 GitHub Releases 下载最新版。`
    })
  })
}

export function getUpdateState(): UpdateState {
  return currentState
}

export async function checkForUpdates(manual = false): Promise<UpdateState> {
  initAutoUpdater()
  const settings = getSettings()
  applyUpdateChannel(settings.updateChannel)

  if (!app.isPackaged) {
    const devState: UpdateState = {
      status: 'dev-mode',
      channel: settings.updateChannel,
      currentVersion: app.getVersion(),
      manualDownloadUrl: getGitHubReleasesUrl(),
      error: manual ? '当前处于开发预览模式，打包安装后自动连接 GitHub Releases 检查更新。' : undefined
    }
    broadcast(devState)
    return devState
  }

  if (APP_CONFIG.githubOwner === 'YOUR_GITHUB_OWNER') {
    const unconfiguredState: UpdateState = {
      status: 'dev-mode',
      channel: settings.updateChannel,
      currentVersion: app.getVersion(),
      manualDownloadUrl: getGitHubReleasesUrl(),
      error: manual ? '当前构建尚未绑定 GitHub 仓库地址，发布正式版时配置 VITE_GH_OWNER 即可启用自动更新。' : undefined
    }
    broadcast(unconfiguredState)
    return unconfiguredState
  }

  try {
    await autoUpdater.checkForUpdates()
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err)
    broadcast({
      ...currentState,
      status: 'error',
      error: `检查更新失败：${raw}`
    })
  }
  return currentState
}

export function quitAndInstallUpdate(): void {
  if (!app.isPackaged) return
  autoUpdater.quitAndInstall(false, true)
}
