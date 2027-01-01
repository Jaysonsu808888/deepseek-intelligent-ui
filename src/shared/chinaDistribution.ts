import type {
  ReleaseManifest,
  RemoteDistributionConfig,
  UpdateDownloadLink
} from './types'

export const DEFAULT_CHINA_PROXY_PREFIXES: readonly string[] = [
  'https://gh-proxy.com/',
  'https://ghfast.top/',
  'https://ghproxy.net/',
  'https://github.akams.cn/'
]

export const DEFAULT_MIRROR_WEB_HOSTS: readonly string[] = [
  'https://kkgithub.com',
  'https://bgithub.xyz',
  'https://github.com'
]

export function getDefaultMetadataCdnBases(owner: string, repo: string): string[] {
  return [
    `https://fastly.jsdelivr.net/gh/${owner}/${repo}@updates`,
    `https://cdn.jsdelivr.net/gh/${owner}/${repo}@updates`,
    `https://gcore.jsdelivr.net/gh/${owner}/${repo}@updates`,
    `https://gh-proxy.com/https://raw.githubusercontent.com/${owner}/${repo}/updates`,
    `https://ghfast.top/https://raw.githubusercontent.com/${owner}/${repo}/updates`,
    `https://raw.githubusercontent.com/${owner}/${repo}/updates`
  ]
}

export function createDefaultRemoteConfig(
  owner: string,
  repo: string
): RemoteDistributionConfig {
  return {
    schemaVersion: 1,
    updatedAt: new Date(0).toISOString(),
    repo: { owner, name: repo },
    feedback: {
      relayUrls: [],
      mirrorIssueHosts: [...DEFAULT_MIRROR_WEB_HOSTS],
      domesticNotice:
        '当前暂未连接免登录直提中转网关。在中国大陆网络环境下，推荐点击「导出脱敏反馈包」或「复制脱敏内容」发给维护者，也可尝试下方国内镜像链接打开 GitHub Issue。',
      contactHint: '导出后的 .json 反馈包可直接拖入 Deepseek UI Admin 管理员台归档处理。'
    },
    updates: {
      directFeedBaseUrls: {
        stable: [],
        beta: []
      },
      proxyPrefixes: [...DEFAULT_CHINA_PROXY_PREFIXES],
      mirrorWebHosts: [...DEFAULT_MIRROR_WEB_HOSTS],
      announcement: ''
    }
  }
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

export function buildProxyUrl(prefix: string, targetUrl: string): string {
  const cleanTarget = targetUrl.trim()
  const cleanPrefix = prefix.trim()
  if (!cleanPrefix) return cleanTarget
  if (/^https?:\/\/[^/]+$/i.test(cleanPrefix)) {
    return `${cleanPrefix}/${cleanTarget}`
  }
  return cleanPrefix.endsWith('/') ? `${cleanPrefix}${cleanTarget}` : `${cleanPrefix}/${cleanTarget}`
}

export function getHostLabel(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

export function buildMetadataCandidateUrls(
  owner: string,
  repo: string,
  relativePath: string,
  customBaseUrl?: string
): Array<{ label: string; url: string; baseUrl: string }> {
  const cleanPath = relativePath.replace(/^\/+/, '')
  const out: Array<{ label: string; url: string; baseUrl: string }> = []
  const seen = new Set<string>()

  const pushBase = (base: string, labelOverride?: string) => {
    const norm = normalizeBaseUrl(base)
    if (!norm || (!norm.startsWith('https://') && !norm.startsWith('http://'))) return
    const fullUrl = `${norm}/${cleanPath}`
    if (seen.has(fullUrl)) return
    seen.add(fullUrl)
    out.push({
      label: labelOverride || getHostLabel(norm),
      url: fullUrl,
      baseUrl: norm
    })
  }

  if (customBaseUrl && customBaseUrl.trim()) {
    pushBase(customBaseUrl, `自定义源 (${getHostLabel(customBaseUrl)})`)
  }

  for (const base of getDefaultMetadataCdnBases(owner, repo)) {
    pushBase(base)
  }

  return out
}

interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: string[]
}

function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = raw.trim().replace(/^v/i, '')
  const match = cleaned.match(/^(\d+)\.(\d+)(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/)
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: match[3] ? Number(match[3]) : 0,
    prerelease: match[4] ? match[4].split('.') : []
  }
}

/**
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 * Follows SemVer 2.0.0 prerelease ordering (e.g. 1.8.0-beta.1 < 1.8.0).
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) {
    return a.localeCompare(b)
  }
  if (pa.major !== pb.major) return pa.major - pb.major
  if (pa.minor !== pb.minor) return pa.minor - pb.minor
  if (pa.patch !== pb.patch) return pa.patch - pb.patch

  const aPre = pa.prerelease
  const bPre = pb.prerelease
  if (aPre.length === 0 && bPre.length === 0) return 0
  if (aPre.length === 0) return 1
  if (bPre.length === 0) return -1

  const len = Math.max(aPre.length, bPre.length)
  for (let i = 0; i < len; i++) {
    const ai = aPre[i]
    const bi = bPre[i]
    if (ai === undefined) return -1
    if (bi === undefined) return 1
    const aNum = /^\d+$/.test(ai)
    const bNum = /^\d+$/.test(bi)
    if (aNum && bNum) {
      const diff = Number(ai) - Number(bi)
      if (diff !== 0) return diff
    } else if (aNum) {
      return -1
    } else if (bNum) {
      return 1
    } else if (ai !== bi) {
      return ai < bi ? -1 : 1
    }
  }
  return 0
}

export function parseSimpleYamlField(yamlText: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^\\s*${escaped}\\s*:\\s*(.+?)\\s*$`, 'm')
  const match = yamlText.match(re)
  if (!match) return ''
  let val = match[1].trim()
  if ((val.startsWith("'") && val.endsWith("'")) || (val.startsWith('"') && val.endsWith('"'))) {
    val = val.slice(1, -1)
  }
  return val.trim()
}

export function buildDownloadLinksForManifest(
  owner: string,
  repo: string,
  manifest: ReleaseManifest,
  config: RemoteDistributionConfig
): UpdateDownloadLink[] {
  const links: UpdateDownloadLink[] = []
  const seen = new Set<string>()
  const addLink = (link: UpdateDownloadLink) => {
    if (!link.url || seen.has(link.url)) return
    seen.add(link.url)
    links.push(link)
  }

  const proxies = config.updates.proxyPrefixes?.length
    ? config.updates.proxyPrefixes
    : DEFAULT_CHINA_PROXY_PREFIXES
  const mirrors = config.updates.mirrorWebHosts?.length
    ? config.updates.mirrorWebHosts
    : DEFAULT_MIRROR_WEB_HOSTS

  const ghNsis = `https://github.com/${owner}/${repo}/releases/download/${manifest.tag}/${manifest.nsis.file}`
  const ghPortable = manifest.portable
    ? `https://github.com/${owner}/${repo}/releases/download/${manifest.tag}/${manifest.portable.file}`
    : ''

  // Direct China CDN/OSS URLs first
  for (const directUrl of manifest.directAssetUrls?.nsis || []) {
    addLink({
      label: `安装版 · 国内直连 (${getHostLabel(directUrl)})`,
      url: directUrl,
      kind: 'nsis',
      mirror: true
    })
  }
  for (const directUrl of manifest.directAssetUrls?.portable || []) {
    addLink({
      label: `便携版 · 国内直连 (${getHostLabel(directUrl)})`,
      url: directUrl,
      kind: 'portable',
      mirror: true
    })
  }

  // First two China proxy accelerated links for NSIS
  for (const prefix of proxies.slice(0, 2)) {
    addLink({
      label: `安装版 · 加速节点 (${getHostLabel(prefix)})`,
      url: buildProxyUrl(prefix, ghNsis),
      kind: 'nsis',
      mirror: true
    })
  }

  // First two China proxy accelerated links for Portable
  if (ghPortable) {
    for (const prefix of proxies.slice(0, 2)) {
      addLink({
        label: `便携版 · 加速节点 (${getHostLabel(prefix)})`,
        url: buildProxyUrl(prefix, ghPortable),
        kind: 'portable',
        mirror: true
      })
    }
  }

  // Direct GitHub asset fallbacks
  addLink({
    label: '安装版 · GitHub 直连',
    url: ghNsis,
    kind: 'nsis',
    mirror: false
  })
  if (ghPortable) {
    addLink({
      label: '便携版 · GitHub 直连',
      url: ghPortable,
      kind: 'portable',
      mirror: false
    })
  }

  // Mirror release pages
  for (const host of mirrors.slice(0, 2)) {
    const cleanHost = normalizeBaseUrl(host)
    addLink({
      label: `发布页 · ${getHostLabel(cleanHost)}`,
      url: `${cleanHost}/${owner}/${repo}/releases/tag/${manifest.tag}`,
      kind: 'page',
      mirror: !cleanHost.includes('github.com') || cleanHost.includes('kkgithub')
    })
  }

  return links
}

export function buildMirrorIssueUrls(
  owner: string,
  repo: string,
  title: string,
  body: string,
  mirrorHosts?: readonly string[]
): Array<{ label: string; url: string }> {
  const hosts = mirrorHosts && mirrorHosts.length > 0 ? mirrorHosts : DEFAULT_MIRROR_WEB_HOSTS
  const safeBody = body.length > 3000 ? `${body.slice(0, 3000)}\n\n...(内容较长已截断，完整内容请导出本地反馈包)` : body
  const params = new URLSearchParams({
    title: title.slice(0, 140),
    body: safeBody,
    labels: 'user-feedback'
  })
  const query = params.toString()
  return hosts.map((rawHost) => {
    const host = normalizeBaseUrl(rawHost)
    const hostLabel = getHostLabel(host)
    const isDirect = hostLabel.toLowerCase() === 'github.com'
    return {
      label: isDirect ? 'GitHub 官方直连' : `国内镜像 (${hostLabel})`,
      url: `${host}/${owner}/${repo}/issues/new?${query}`
    }
  })
}
