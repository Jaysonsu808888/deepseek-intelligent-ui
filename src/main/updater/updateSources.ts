import { APP_CONFIG } from '@shared/appConfig'
import {
  buildMetadataCandidateUrls,
  buildProxyUrl,
  createDefaultRemoteConfig,
  DEFAULT_CHINA_PROXY_PREFIXES,
  DEFAULT_MIRROR_WEB_HOSTS,
  getHostLabel,
  normalizeBaseUrl,
  parseSimpleYamlField
} from '@shared/chinaDistribution'
import type {
  AppSettings,
  ReleaseManifest,
  RemoteDistributionConfig,
  UpdateChannel,
  UpdateSourceProbeResult
} from '@shared/types'

const CONFIG_CACHE_TTL_MS = 5 * 60 * 1000
let cachedConfig: { config: RemoteDistributionConfig; sourceUrl: string; fetchedAt: number } | null = null

export function resetRemoteConfigCache(): void {
  cachedConfig = null
}

export function getCachedRemoteConfig(): RemoteDistributionConfig {
  return cachedConfig?.config || createDefaultRemoteConfig(APP_CONFIG.githubOwner, APP_CONFIG.githubRepo)
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function sanitizeRemoteConfig(raw: unknown): RemoteDistributionConfig {
  const fallback = createDefaultRemoteConfig(APP_CONFIG.githubOwner, APP_CONFIG.githubRepo)
  if (!raw || typeof raw !== 'object') return fallback
  const obj = raw as Partial<RemoteDistributionConfig>
  const feedbackObj = obj.feedback || fallback.feedback
  const updatesObj = obj.updates || fallback.updates

  const relayUrls = Array.isArray(feedbackObj.relayUrls)
    ? feedbackObj.relayUrls.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u.trim())).map(normalizeBaseUrl)
    : []
  const mirrorIssueHosts = Array.isArray(feedbackObj.mirrorIssueHosts) && feedbackObj.mirrorIssueHosts.length > 0
    ? feedbackObj.mirrorIssueHosts.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u.trim())).map(normalizeBaseUrl)
    : [...DEFAULT_MIRROR_WEB_HOSTS]

  const proxyPrefixes = Array.isArray(updatesObj.proxyPrefixes) && updatesObj.proxyPrefixes.length > 0
    ? updatesObj.proxyPrefixes.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))
    : [...DEFAULT_CHINA_PROXY_PREFIXES]
  const mirrorWebHosts = Array.isArray(updatesObj.mirrorWebHosts) && updatesObj.mirrorWebHosts.length > 0
    ? updatesObj.mirrorWebHosts.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u.trim())).map(normalizeBaseUrl)
    : [...DEFAULT_MIRROR_WEB_HOSTS]

  return {
    schemaVersion: Number(obj.schemaVersion) || 1,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : fallback.updatedAt,
    repo: {
      owner: obj.repo?.owner || APP_CONFIG.githubOwner,
      name: obj.repo?.name || APP_CONFIG.githubRepo
    },
    feedback: {
      relayUrls,
      appSecretHeader: typeof feedbackObj.appSecretHeader === 'string' ? feedbackObj.appSecretHeader.trim() : undefined,
      mirrorIssueHosts,
      domesticNotice: typeof feedbackObj.domesticNotice === 'string' ? feedbackObj.domesticNotice : fallback.feedback.domesticNotice,
      contactHint: typeof feedbackObj.contactHint === 'string' ? feedbackObj.contactHint : fallback.feedback.contactHint
    },
    updates: {
      directFeedBaseUrls: {
        stable: Array.isArray(updatesObj.directFeedBaseUrls?.stable)
          ? updatesObj.directFeedBaseUrls.stable.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)).map(normalizeBaseUrl)
          : [],
        beta: Array.isArray(updatesObj.directFeedBaseUrls?.beta)
          ? updatesObj.directFeedBaseUrls.beta.filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)).map(normalizeBaseUrl)
          : []
      },
      proxyPrefixes,
      mirrorWebHosts,
      announcement: typeof updatesObj.announcement === 'string' ? updatesObj.announcement.trim() : ''
    }
  }
}

export async function fetchRemoteConfig(options?: {
  customBaseUrl?: string
  forceRefresh?: boolean
  timeoutMs?: number
  fetchImpl?: typeof fetch
}): Promise<{ config: RemoteDistributionConfig; sourceUrl: string }> {
  const fetchImpl = options?.fetchImpl || globalThis.fetch
  const timeoutMs = options?.timeoutMs ?? 6000

  if (
    !options?.forceRefresh &&
    cachedConfig &&
    Date.now() - cachedConfig.fetchedAt < CONFIG_CACHE_TTL_MS
  ) {
    return { config: cachedConfig.config, sourceUrl: cachedConfig.sourceUrl }
  }

  const candidates = buildMetadataCandidateUrls(
    APP_CONFIG.githubOwner,
    APP_CONFIG.githubRepo,
    'config.json',
    options?.customBaseUrl
  )

  for (const cand of candidates) {
    try {
      const res = await fetchWithTimeout(
        cand.url,
        {
          headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' }
        },
        timeoutMs,
        fetchImpl
      )
      if (!res.ok) continue
      const parsed = sanitizeRemoteConfig(await res.json())
      cachedConfig = {
        config: parsed,
        sourceUrl: cand.url,
        fetchedAt: Date.now()
      }
      return { config: parsed, sourceUrl: cand.url }
    } catch {
      // Try next China CDN / mirror candidate
    }
  }

  const fallback = createDefaultRemoteConfig(APP_CONFIG.githubOwner, APP_CONFIG.githubRepo)
  return { config: fallback, sourceUrl: '' }
}

function isValidManifest(raw: unknown): raw is ReleaseManifest {
  if (!raw || typeof raw !== 'object') return false
  const m = raw as Partial<ReleaseManifest>
  return (
    typeof m.version === 'string' &&
    m.version.trim().length > 0 &&
    typeof m.tag === 'string' &&
    m.tag.trim().length > 0 &&
    Boolean(m.nsis && typeof m.nsis.file === 'string' && typeof m.nsis.sha512 === 'string')
  )
}

export async function fetchReleaseManifest(
  channel: UpdateChannel,
  options?: {
    customBaseUrl?: string
    updateSourceMode?: AppSettings['updateSourceMode']
    forceRefresh?: boolean
    timeoutMs?: number
    fetchImpl?: typeof fetch
  }
): Promise<{
  manifest: ReleaseManifest | null
  sourceUrl: string
  sourceLabel: string
  config: RemoteDistributionConfig
  error?: string
}> {
  const fetchImpl = options?.fetchImpl || globalThis.fetch
  const timeoutMs = options?.timeoutMs ?? 6000
  const mode = options?.updateSourceMode || 'china-auto'
  const relPath = `${channel}/manifest.json`

  const configResult = await fetchRemoteConfig({
    customBaseUrl: options?.customBaseUrl,
    forceRefresh: options?.forceRefresh,
    timeoutMs,
    fetchImpl
  })

  let candidates = buildMetadataCandidateUrls(
    APP_CONFIG.githubOwner,
    APP_CONFIG.githubRepo,
    relPath,
    options?.customBaseUrl
  )

  if (mode === 'custom-only') {
    const custom = normalizeBaseUrl(options?.customBaseUrl || APP_CONFIG.updateFeedUrl || '')
    candidates = custom
      ? [{ label: `自定义源 (${getHostLabel(custom)})`, url: `${custom}/${relPath}`, baseUrl: custom }]
      : []
  } else if (mode === 'github-direct') {
    const directUrl = `https://raw.githubusercontent.com/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}/updates/${relPath}`
    candidates = [{ label: 'GitHub 直连 (raw.githubusercontent.com)', url: directUrl, baseUrl: normalizeBaseUrl(directUrl.replace(new RegExp(`/${relPath}$`), '')) }]
  }

  let lastError = ''
  for (const cand of candidates) {
    try {
      const res = await fetchWithTimeout(
        cand.url,
        { headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' } },
        timeoutMs,
        fetchImpl
      )
      if (!res.ok) {
        lastError = `${cand.label} HTTP ${res.status}`
        continue
      }
      const data = await res.json()
      if (!isValidManifest(data)) {
        lastError = `${cand.label} 清单格式无效`
        continue
      }
      return {
        manifest: data,
        sourceUrl: cand.url,
        sourceLabel: cand.label,
        config: configResult.config
      }
    } catch (err) {
      lastError = `${cand.label}: ${err instanceof Error ? err.message : '请求失败'}`
    }
  }

  return {
    manifest: null,
    sourceUrl: '',
    sourceLabel: '',
    config: configResult.config,
    error: lastError || '所有更新清单源均无法访问'
  }
}

export interface VerifiedFeedCandidate {
  url: string
  label: string
  latencyMs: number
  verifiedSha512: boolean
}

export async function resolveVerifiedFeedCandidates(
  channel: UpdateChannel,
  manifest: ReleaseManifest,
  config: RemoteDistributionConfig,
  settings: Pick<AppSettings, 'updateSourceMode' | 'updateFeedUrl'>,
  fetchImpl: typeof fetch = globalThis.fetch,
  timeoutMs = 5500
): Promise<VerifiedFeedCandidate[]> {
  const ymlName = channel === 'beta' ? 'beta.yml' : 'latest.yml'
  const ghTagBase = `https://github.com/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}/releases/download/${manifest.tag}`
  const customBase = normalizeBaseUrl(settings.updateFeedUrl || APP_CONFIG.updateFeedUrl || '')
  const rawList: Array<{ url: string; label: string }> = []
  const seen = new Set<string>()

  const push = (url: string, label: string) => {
    const norm = normalizeBaseUrl(url)
    if (!norm || (!norm.startsWith('https://') && !norm.startsWith('http://')) || seen.has(norm)) return
    seen.add(norm)
    rawList.push({ url: norm, label })
  }

  if (settings.updateSourceMode === 'custom-only') {
    if (customBase) push(customBase, `自定义更新源 (${getHostLabel(customBase)})`)
  } else if (settings.updateSourceMode === 'github-direct') {
    push(ghTagBase, 'GitHub 官方直连')
  } else {
    if (customBase) push(customBase, `自定义更新源 (${getHostLabel(customBase)})`)
    for (const direct of config.updates.directFeedBaseUrls?.[channel] || []) {
      push(direct, `国内直连源 (${getHostLabel(direct)})`)
    }
    for (const mBase of manifest.directMirrorBaseUrls || []) {
      push(mBase, `版本直连镜像 (${getHostLabel(mBase)})`)
    }
    const proxies = config.updates.proxyPrefixes?.length
      ? config.updates.proxyPrefixes
      : DEFAULT_CHINA_PROXY_PREFIXES
    for (const prefix of proxies) {
      push(buildProxyUrl(prefix, ghTagBase), `国内加速 (${getHostLabel(prefix)})`)
    }
    push(ghTagBase, 'GitHub 官方直连')
  }

  const expectedSha = (manifest.nsis?.sha512 || '').trim()

  const probeResults = await Promise.all(
    rawList.map(async (item): Promise<VerifiedFeedCandidate | null> => {
      const start = Date.now()
      try {
        const res = await fetchWithTimeout(
          `${item.url}/${ymlName}`,
          { headers: { 'Cache-Control': 'no-cache' } },
          timeoutMs,
          fetchImpl
        )
        if (!res.ok) return null
        const text = await res.text()
        const actualSha = parseSimpleYamlField(text, 'sha512')
        const actualVersion = parseSimpleYamlField(text, 'version')
        if (!actualVersion) return null
        // Strict SHA-512 integrity check blocks tampered third-party proxies
        if (expectedSha && actualSha !== expectedSha) {
          return null
        }
        return {
          url: item.url,
          label: item.label,
          latencyMs: Date.now() - start,
          verifiedSha512: Boolean(expectedSha && actualSha === expectedSha)
        }
      } catch {
        return null
      }
    })
  )

  return probeResults
    .filter((x): x is VerifiedFeedCandidate => x !== null)
    .sort((a, b) => a.latencyMs - b.latencyMs)
}

export async function probeChinaConnectivity(
  settings: Pick<AppSettings, 'updateFeedUrl' | 'feedbackRelayUrl' | 'feedbackAppSecret'>,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<UpdateSourceProbeResult[]> {
  const config = getCachedRemoteConfig()
  const targets: Array<{ id: string; label: string; url: string; kind: UpdateSourceProbeResult['kind']; headers?: Record<string, string> }> = [
    {
      id: 'jsdelivr-fastly',
      label: 'jsDelivr Fastly CDN (更新清单)',
      url: `https://fastly.jsdelivr.net/gh/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}@updates/config.json`,
      kind: 'metadata'
    },
    {
      id: 'jsdelivr-cdn',
      label: 'jsDelivr 主 CDN (更新清单)',
      url: `https://cdn.jsdelivr.net/gh/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}@updates/config.json`,
      kind: 'metadata'
    },
    ...DEFAULT_CHINA_PROXY_PREFIXES.slice(0, 3).map((prefix, i) => ({
      id: `proxy-${i}`,
      label: `加速代理 (${getHostLabel(prefix)})`,
      url: buildProxyUrl(
        prefix,
        `https://raw.githubusercontent.com/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}/updates/config.json`
      ),
      kind: 'mirror' as const
    })),
    {
      id: 'github-direct',
      label: 'GitHub 直连 (raw)',
      url: `https://raw.githubusercontent.com/${APP_CONFIG.githubOwner}/${APP_CONFIG.githubRepo}/updates/config.json`,
      kind: 'github'
    }
  ]

  const customFeed = normalizeBaseUrl(settings.updateFeedUrl || APP_CONFIG.updateFeedUrl || '')
  if (customFeed) {
    targets.unshift({
      id: 'custom-feed',
      label: `自定义更新源 (${getHostLabel(customFeed)})`,
      url: `${customFeed}/config.json`,
      kind: 'metadata'
    })
  }

  const relayUrl = normalizeBaseUrl(
    settings.feedbackRelayUrl || APP_CONFIG.feedbackRelayUrl || config.feedback.relayUrls[0] || ''
  )
  if (relayUrl) {
    const secret = settings.feedbackAppSecret || APP_CONFIG.feedbackAppSecret || config.feedback.appSecretHeader
    targets.push({
      id: 'feedback-relay',
      label: `反馈中转网关 (${getHostLabel(relayUrl)})`,
      url: `${relayUrl}/api/health`,
      kind: 'relay',
      headers: secret ? { 'X-App-Secret': secret } : undefined
    })
  }

  return Promise.all(
    targets.map(async (target): Promise<UpdateSourceProbeResult> => {
      const start = Date.now()
      try {
        const res = await fetchWithTimeout(
          target.url,
          { method: 'GET', headers: target.headers },
          6000,
          fetchImpl
        )
        return {
          id: target.id,
          label: target.label,
          url: target.url,
          kind: target.kind,
          ok: res.ok,
          latencyMs: Date.now() - start,
          statusCode: res.status,
          error: res.ok ? undefined : `HTTP ${res.status}`
        }
      } catch (err) {
        return {
          id: target.id,
          label: target.label,
          url: target.url,
          kind: target.kind,
          ok: false,
          latencyMs: Date.now() - start,
          error: err instanceof Error ? err.message : '连接超时'
        }
      }
    })
  )
}
