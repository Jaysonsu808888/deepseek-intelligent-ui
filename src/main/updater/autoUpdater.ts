import { app, BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log'
import { APP_CONFIG, getGitHubReleasesUrl } from '@shared/appConfig'
import { buildDownloadLinksForManifest, compareSemver } from '@shared/chinaDistribution'
import type { UpdateChannel, UpdateDownloadLink, UpdateState } from '@shared/types'
import { getSettings } from '../storage/store'
import {
  fetchReleaseManifest,
  resolveVerifiedFeedCandidates,
  type VerifiedFeedCandidate
} from './updateSources'

let initialized = false
let verifiedCandidates: VerifiedFeedCandidate[] = []
let activeCandidateIndex = 0
let lastDownloadLinks: UpdateDownloadLink[] = []

let currentState: UpdateState = {
  status: 'idle',
  channel: 'stable',
  currentVersion: APP_CONFIG.version,
  manualDownloadUrl: getGitHubReleasesUrl()
}

export function isPortableBuild(): boolean {
  return Boolean(process.env.PORTABLE_EXECUTABLE_FILE)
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
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false

  const settings = getSettings()
  applyUpdateChannel(settings.updateChannel)
  currentState = {
    status: app.isPackaged ? 'idle' : 'dev-mode',
    channel: settings.updateChannel,
    currentVersion: app.getVersion(),
    isPortable: isPortableBuild(),
    manualDownloadUrl: getGitHubReleasesUrl()
  }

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
      version: info.version || currentState.version,
      releaseDate: info.releaseDate || currentState.releaseDate,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes) || currentState.releaseNotes,
      percent: 100
    })
  })

  autoUpdater.on('error', (err) => {
    log.warn('[updater] electron-updater event error:', err instanceof Error ? err.message : String(err))
  })
}

export function getUpdateState(): UpdateState {
  return currentState
}

export async function checkForUpdates(manual = false): Promise<UpdateState> {
  initAutoUpdater()
  const settings = getSettings()
  applyUpdateChannel(settings.updateChannel)
  const currentVersion = app.getVersion()
  const portable = isPortableBuild()
  const checkedAt = Date.now()

  broadcast({
    ...currentState,
    status: 'checking',
    channel: settings.updateChannel,
    currentVersion,
    isPortable: portable,
    error: undefined,
    checkedAt
  })

  const manifestResult = await fetchReleaseManifest(settings.updateChannel, {
    customBaseUrl: settings.updateFeedUrl || APP_CONFIG.updateFeedUrl || undefined,
    updateSourceMode: settings.updateSourceMode,
    forceRefresh: manual
  })

  const { manifest, config, sourceLabel, sourceUrl, error: manifestError } = manifestResult
  const announcement = config.updates.announcement || undefined

  if (!manifest) {
    if (!app.isPackaged) {
      const devState: UpdateState = {
        status: 'dev-mode',
        channel: settings.updateChannel,
        currentVersion,
        isPortable: portable,
        announcement,
        checkedAt,
        manualDownloadUrl: getGitHubReleasesUrl(),
        error: manual
          ? `开发预览模式：暂未拉取到远端更新清单（${manifestError || '仓库可能尚未发布首个清单'}）。`
          : undefined
      }
      broadcast(devState)
      return devState
    }

    if (settings.updateSourceMode === 'github-direct') {
      try {
        autoUpdater.setFeedURL({
          provider: 'github',
          owner: APP_CONFIG.githubOwner,
          repo: APP_CONFIG.githubRepo
        })
        const res = await autoUpdater.checkForUpdates()
        const info = res?.updateInfo
        if (info && compareSemver(info.version, currentVersion) > 0) {
          broadcast({
            ...currentState,
            status: 'available',
            version: info.version,
            releaseDate: info.releaseDate,
            releaseNotes: normalizeReleaseNotes(info.releaseNotes),
            activeSourceLabel: 'GitHub 官方直连',
            isPortable: portable,
            announcement,
            checkedAt
          })
          return currentState
        }
        broadcast({
          ...currentState,
          status: 'not-available',
          activeSourceLabel: 'GitHub 官方直连',
          isPortable: portable,
          announcement,
          checkedAt
        })
        return currentState
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        broadcast({
          ...currentState,
          status: 'error',
          isPortable: portable,
          announcement,
          checkedAt,
          manualDownloadUrl: getGitHubReleasesUrl(),
          error: `检查更新失败：${msg}。可切换为「中国大陆自动优选」或点击下方手动下载。`
        })
        return currentState
      }
    }

    broadcast({
      ...currentState,
      status: 'error',
      isPortable: portable,
      announcement,
      checkedAt,
      manualDownloadUrl: `${config.updates.mirrorWebHosts[0] || 'https://github.com'}/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}/releases`,
      error: `无法获取更新清单（${manifestError || '网络连接失败'}）。请检查网络或点击下方手动下载页。`
    })
    return currentState
  }

  lastDownloadLinks = buildDownloadLinksForManifest(
    APP_CONFIG.githubOwner,
    APP_CONFIG.githubRepo,
    manifest,
    config
  )
  const fallbackPage =
    lastDownloadLinks.find((l) => l.kind === 'page')?.url || getGitHubReleasesUrl()

  if (compareSemver(manifest.version, currentVersion) <= 0) {
    verifiedCandidates = []
    activeCandidateIndex = 0
    broadcast({
      ...currentState,
      status: 'not-available',
      version: manifest.version,
      channel: settings.updateChannel,
      currentVersion,
      activeSourceLabel: sourceLabel,
      activeSourceUrl: sourceUrl,
      isPortable: portable,
      downloadLinks: lastDownloadLinks,
      announcement,
      checkedAt,
      manualDownloadUrl: fallbackPage,
      error: undefined
    })
    return currentState
  }

  if (portable || !app.isPackaged) {
    verifiedCandidates = []
    activeCandidateIndex = 0
    broadcast({
      ...currentState,
      status: 'available',
      channel: settings.updateChannel,
      currentVersion,
      version: manifest.version,
      releaseDate: manifest.releaseDate,
      releaseNotes: manifest.releaseNotes,
      sha512: manifest.nsis.sha512,
      fileSize: portable && manifest.portable ? manifest.portable.size : manifest.nsis.size,
      activeSourceLabel: sourceLabel,
      activeSourceUrl: sourceUrl,
      isPortable: portable,
      downloadLinks: lastDownloadLinks,
      announcement,
      checkedAt,
      manualDownloadUrl: fallbackPage,
      error: !app.isPackaged
        ? '当前为开发预览模式，已成功检测到远端新版；打包安装版可一键在线更新。'
        : undefined
    })
    return currentState
  }

  verifiedCandidates = await resolveVerifiedFeedCandidates(
    settings.updateChannel,
    manifest,
    config,
    settings
  )
  activeCandidateIndex = 0

  if (verifiedCandidates.length > 0) {
    const best = verifiedCandidates[0]
    autoUpdater.setFeedURL({
      provider: 'generic',
      url: best.url,
      channel: settings.updateChannel === 'beta' ? 'beta' : 'latest'
    })
    broadcast({
      ...currentState,
      status: 'available',
      channel: settings.updateChannel,
      currentVersion,
      version: manifest.version,
      releaseDate: manifest.releaseDate,
      releaseNotes: manifest.releaseNotes,
      sha512: manifest.nsis.sha512,
      fileSize: manifest.nsis.size,
      activeSourceLabel: `${best.label} · ${best.latencyMs}ms`,
      activeSourceUrl: best.url,
      isPortable: false,
      downloadLinks: lastDownloadLinks,
      announcement,
      checkedAt,
      manualDownloadUrl: fallbackPage,
      error: undefined
    })
  } else {
    broadcast({
      ...currentState,
      status: 'available',
      channel: settings.updateChannel,
      currentVersion,
      version: manifest.version,
      releaseDate: manifest.releaseDate,
      releaseNotes: manifest.releaseNotes,
      sha512: manifest.nsis.sha512,
      fileSize: manifest.nsis.size,
      activeSourceLabel: `${sourceLabel}（自动镜像暂未通过校验，请手动下载）`,
      activeSourceUrl: sourceUrl,
      isPortable: false,
      downloadLinks: lastDownloadLinks,
      announcement,
      checkedAt,
      manualDownloadUrl: fallbackPage,
      error: '已发现新版本，但自动升级镜像节点暂时不可用。你可以直接点击下方「国内加速手动下载通道」获取安装包。'
    })
  }

  return currentState
}

export async function downloadActiveUpdate(): Promise<UpdateState> {
  initAutoUpdater()
  if (!app.isPackaged || isPortableBuild()) {
    return currentState
  }

  if (verifiedCandidates.length === 0) {
    broadcast({
      ...currentState,
      status: 'error',
      error: '暂无通过 SHA-512 校验的自动更新节点，请使用下方国内加速手动下载链接。'
    })
    return currentState
  }

  const channel = getSettings().updateChannel === 'beta' ? 'beta' : 'latest'
  let lastError = ''

  for (let i = activeCandidateIndex; i < verifiedCandidates.length; i++) {
    const candidate = verifiedCandidates[i]
    activeCandidateIndex = i
    try {
      log.info(`[updater] downloading via verified candidate: ${candidate.label} (${candidate.url})`)
      broadcast({
        ...currentState,
        status: 'downloading',
        percent: 0,
        activeSourceLabel: `${candidate.label} · ${candidate.latencyMs}ms`,
        activeSourceUrl: candidate.url,
        error: undefined
      })
      autoUpdater.setFeedURL({
        provider: 'generic',
        url: candidate.url,
        channel
      })
      await autoUpdater.checkForUpdates()
      await autoUpdater.downloadUpdate()
      return currentState
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
      log.warn(`[updater] candidate failed (${candidate.label}): ${lastError}`)
    }
  }

  broadcast({
    ...currentState,
    status: 'error',
    downloadLinks: lastDownloadLinks,
    error: `所有自动更新加速节点下载均失败（${lastError}）。请直接点击下方「国内加速手动下载通道」下载安装。`
  })
  return currentState
}

export function quitAndInstallUpdate(): void {
  if (!app.isPackaged || isPortableBuild()) return
  autoUpdater.quitAndInstall(false, true)
}
