import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { APP_CONFIG } from '@shared/appConfig'
import type {
  ImageSearchCandidate,
  ImageSearchProvider,
  ImageSearchResponse
} from '@shared/types'

const CACHE_TTL_MS = 6 * 24 * 3600 * 1000 // 6 days (refreshes before DeepSeek's 7-day expiry)
const PRUNE_MAX_AGE_MS = 7 * 24 * 3600 * 1000
const MIN_IMAGE_BYTES = 1024
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const TECH_DOMAIN_BONUS = [
  'csdn.net',
  'zhihu.com',
  'cnblogs.com',
  'elecfans.com',
  '21ic.com',
  'hqew.com',
  'eefocus.com',
  'allaboutcircuits.com',
  'electronics-tutorials.ws',
  'wikipedia.org',
  'wikimedia.org',
  'baike.baidu.com',
  'edu.cn'
]

function isValidHttpUrl(raw?: string | null): raw is string {
  if (!raw || typeof raw !== 'string') return false
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function extractHostname(raw?: string | null): string {
  if (!raw) return ''
  try {
    return new URL(raw).hostname.replace(/^www\./i, '')
  } catch {
    return ''
  }
}

function makeCandidateId(seed: string): string {
  return createHash('sha256').update(seed).digest('hex').slice(0, 12)
}

function isDisallowedImageUrl(url: string): boolean {
  const lower = url.toLowerCase()
  if (lower.startsWith('data:')) return true
  if (/\.(svg|ico)(\?|$)/i.test(lower)) return true
  if (/(?:avatar|favicon|badge|emoji|sprite|logo[_-]?small|1x1)/i.test(lower)) return true
  return false
}

function getDomainBonus(pageUrl: string, siteName: string): number {
  const host = extractHostname(pageUrl).toLowerCase()
  const lowerSite = siteName.toLowerCase()
  for (const domain of TECH_DOMAIN_BONUS) {
    if (host === domain || host.endsWith(`.${domain}`) || lowerSite.includes(domain)) {
      return 0.6
    }
  }
  return 0
}

export function buildDeepSeekSearchUrl(baseUrl?: string): string {
  const norm = (baseUrl || APP_CONFIG.defaultBaseUrl).trim().replace(/\/+$/, '') || APP_CONFIG.defaultBaseUrl
  if (/\/v1$/i.test(norm)) {
    return `${norm}/tools/search`
  }
  return `${norm}/v1/tools/search`
}

export function parseDeepSeekSearchResponse(json: unknown): ImageSearchCandidate[] {
  if (!json || typeof json !== 'object') return []
  const obj = json as Record<string, unknown>
  const nested = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null
  const rawList = Array.isArray(obj.results)
    ? obj.results
    : nested && Array.isArray(nested.results)
      ? nested.results
      : []

  const candidates: ImageSearchCandidate[] = []
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const imgObj =
      rec.image && typeof rec.image === 'object' ? (rec.image as Record<string, unknown>) : {}

    const pageUrl = typeof rec.url === 'string' ? rec.url.trim() : ''
    if (!isValidHttpUrl(pageUrl)) continue

    const thumbCandidate =
      typeof imgObj.thumbnail_url === 'string'
        ? imgObj.thumbnail_url.trim()
        : typeof rec.thumbnail_url === 'string'
          ? rec.thumbnail_url.trim()
          : ''
    const tempImgUrl = typeof imgObj.url === 'string' ? imgObj.url.trim() : ''
    const originCandidate =
      typeof imgObj.originurl === 'string'
        ? imgObj.originurl.trim()
        : typeof imgObj.origin_url === 'string'
          ? imgObj.origin_url.trim()
          : tempImgUrl

    const proxyUrl = isValidHttpUrl(thumbCandidate)
      ? thumbCandidate
      : isValidHttpUrl(tempImgUrl)
        ? tempImgUrl
        : undefined
    const originUrl = isValidHttpUrl(originCandidate) ? originCandidate : undefined
    if (!proxyUrl && !originUrl) continue

    const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : '参考图示'
    const alt =
      typeof imgObj.image_alt === 'string' && imgObj.image_alt.trim()
        ? imgObj.image_alt.trim()
        : title
    const siteName =
      typeof rec.site_name === 'string' && rec.site_name.trim()
        ? rec.site_name.trim()
        : extractHostname(pageUrl) || '来源网页'

    const width =
      typeof imgObj.width === 'number' && Number.isFinite(imgObj.width)
        ? imgObj.width
        : typeof rec.width === 'number' && Number.isFinite(rec.width)
          ? rec.width
          : undefined
    const height =
      typeof imgObj.height === 'number' && Number.isFinite(imgObj.height)
        ? imgObj.height
        : typeof rec.height === 'number' && Number.isFinite(rec.height)
          ? rec.height
          : undefined
    const rerankScore =
      typeof rec.rerank_score === 'number' && Number.isFinite(rec.rerank_score)
        ? rec.rerank_score
        : undefined

    candidates.push({
      id: makeCandidateId(`ds::${originUrl || proxyUrl || pageUrl}`),
      proxyUrl,
      originUrl,
      title,
      alt,
      siteName,
      pageUrl,
      width,
      height,
      rerankScore,
      provider: 'deepseek'
    })
  }
  return candidates
}

export function parseSerperImagesResponse(json: unknown): ImageSearchCandidate[] {
  if (!json || typeof json !== 'object') return []
  const obj = json as Record<string, unknown>
  const rawList = Array.isArray(obj.images) ? obj.images : []
  const candidates: ImageSearchCandidate[] = []

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i]
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>

    const pageUrl = typeof rec.link === 'string' ? rec.link.trim() : ''
    if (!isValidHttpUrl(pageUrl)) continue

    const proxyUrl = isValidHttpUrl(rec.thumbnailUrl as string)
      ? (rec.thumbnailUrl as string).trim()
      : undefined
    const originUrl = isValidHttpUrl(rec.imageUrl as string)
      ? (rec.imageUrl as string).trim()
      : undefined
    if (!proxyUrl && !originUrl) continue

    const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : '参考图示'
    const siteName =
      typeof rec.source === 'string' && rec.source.trim()
        ? rec.source.trim()
        : typeof rec.domain === 'string' && rec.domain.trim()
          ? rec.domain.trim()
          : extractHostname(pageUrl) || '来源网页'
    const width =
      typeof rec.imageWidth === 'number' && Number.isFinite(rec.imageWidth)
        ? rec.imageWidth
        : undefined
    const height =
      typeof rec.imageHeight === 'number' && Number.isFinite(rec.imageHeight)
        ? rec.imageHeight
        : undefined

    candidates.push({
      id: makeCandidateId(`sp::${originUrl || proxyUrl || pageUrl}`),
      proxyUrl,
      originUrl,
      title,
      alt: title,
      siteName,
      pageUrl,
      width,
      height,
      rerankScore: Math.max(0.5, 2.2 - i * 0.12),
      provider: 'serper'
    })
  }
  return candidates
}

export function rankAndFilterImageCandidates(
  candidates: ImageSearchCandidate[],
  minDim = 400
): ImageSearchCandidate[] {
  const seen = new Set<string>()
  const scored: Array<{ cand: ImageSearchCandidate; score: number }> = []

  for (let idx = 0; idx < candidates.length; idx++) {
    const cand = candidates[idx]
    if (!isValidHttpUrl(cand.pageUrl)) continue

    const primaryUrl = cand.originUrl || cand.proxyUrl || ''
    if (!primaryUrl || !isValidHttpUrl(primaryUrl)) continue
    if (cand.originUrl && isDisallowedImageUrl(cand.originUrl) && (!cand.proxyUrl || isDisallowedImageUrl(cand.proxyUrl))) {
      continue
    }
    if (!cand.originUrl && cand.proxyUrl && isDisallowedImageUrl(cand.proxyUrl)) {
      continue
    }

    if ((cand.width && cand.width < minDim) || (cand.height && cand.height < minDim)) {
      continue
    }

    const dedupeKey = (cand.originUrl || cand.proxyUrl || cand.pageUrl)
      .split('?')[0]
      .toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    const baseScore =
      cand.provider === 'deepseek'
        ? (cand.rerankScore ?? 1.0)
        : (cand.rerankScore ?? Math.max(0.5, 2.2 - idx * 0.12))
    const totalScore = baseScore + getDomainBonus(cand.pageUrl, cand.siteName)

    scored.push({ cand, score: totalScore })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 5).map((entry) => entry.cand)
}

interface CacheEntry {
  cachedAt: number
  providerUsed: 'deepseek' | 'serper'
  candidates: ImageSearchCandidate[]
}

type CacheIndex = Record<string, CacheEntry>

function readCacheIndex(cacheDir: string): CacheIndex {
  const indexPath = join(cacheDir, 'index.json')
  if (!existsSync(indexPath)) return {}
  try {
    const raw = readFileSync(indexPath, 'utf-8')
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as CacheIndex) : {}
  } catch {
    return {}
  }
}

function writeCacheIndex(cacheDir: string, index: CacheIndex): void {
  mkdirSync(cacheDir, { recursive: true })
  const indexPath = join(cacheDir, 'index.json')
  const tmpPath = `${indexPath}.tmp`
  writeFileSync(tmpPath, JSON.stringify(index, null, 2), 'utf-8')
  renameSync(tmpPath, indexPath)
}

function pruneExpiredCache(cacheDir: string, index: CacheIndex, now: number): CacheIndex {
  const next: CacheIndex = {}
  const keptFiles = new Set<string>()
  for (const [key, entry] of Object.entries(index)) {
    if (!entry || typeof entry.cachedAt !== 'number' || now - entry.cachedAt > PRUNE_MAX_AGE_MS) {
      continue
    }
    next[key] = entry
    for (const c of entry.candidates || []) {
      if (c.cachedUrl?.startsWith('app-cache://image/')) {
        keptFiles.add(c.cachedUrl.slice('app-cache://image/'.length))
      }
    }
  }
  try {
    if (existsSync(cacheDir)) {
      for (const file of readdirSync(cacheDir)) {
        if (file === 'index.json' || file === 'index.json.tmp') continue
        if (!keptFiles.has(file)) {
          try {
            unlinkSync(join(cacheDir, file))
          } catch {
            // ignore unlink errors
          }
        }
      }
    }
  } catch {
    // ignore fs cleanup failures
  }
  return next
}

function extFromContentType(contentType: string, fallbackUrl: string): string {
  const ct = contentType.toLowerCase()
  if (ct.includes('png')) return 'png'
  if (ct.includes('webp')) return 'webp'
  if (ct.includes('gif')) return 'gif'
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg'
  if (/\.png(\?|$)/i.test(fallbackUrl)) return 'png'
  if (/\.webp(\?|$)/i.test(fallbackUrl)) return 'webp'
  if (/\.gif(\?|$)/i.test(fallbackUrl)) return 'gif'
  return 'jpg'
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

async function downloadThumbnailToCache(
  cand: ImageSearchCandidate,
  cacheDir: string,
  fetchImpl: typeof fetch
): Promise<string | undefined> {
  const targets = [cand.proxyUrl, cand.originUrl].filter(
    (u): u is string => Boolean(u && isValidHttpUrl(u))
  )
  for (const url of targets) {
    try {
      const res = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          headers: {
            Accept: 'image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8'
          },
          referrerPolicy: 'no-referrer'
        },
        6000,
        fetchImpl
      )
      if (!res.ok) continue
      const contentType = res.headers.get('content-type') || ''
      if (!/^image\/(png|jpe?g|webp|gif)/i.test(contentType)) continue
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.byteLength < MIN_IMAGE_BYTES || buf.byteLength > MAX_IMAGE_BYTES) continue

      mkdirSync(cacheDir, { recursive: true })
      const hash = createHash('sha256').update(url).digest('hex').slice(0, 16)
      const ext = extFromContentType(contentType, url)
      const filename = `${hash}.${ext}`
      writeFileSync(join(cacheDir, filename), buf)
      return `app-cache://image/${filename}`
    } catch {
      // Try next URL candidate
    }
  }
  return undefined
}

export interface SearchImagesParams {
  query: string
  oriQuestion?: string
  enabled: boolean
  provider: ImageSearchProvider
  baseUrl?: string
  deepSeekApiKey?: string
  serperApiKey?: string
  cacheDir: string
  fetchImpl?: typeof fetch
}

export async function searchImagesForQuery(
  params: SearchImagesParams
): Promise<ImageSearchResponse> {
  const query = (params.query || '').trim()
  if (!params.enabled || !query) {
    return {
      ok: true,
      query,
      disabled: !params.enabled,
      candidates: []
    }
  }

  const fetchImpl = params.fetchImpl ?? fetch
  const now = Date.now()
  const cacheKey = `${params.provider}::${query.toLowerCase()}`
  let index = pruneExpiredCache(params.cacheDir, readCacheIndex(params.cacheDir), now)

  const cached = index[cacheKey]
  if (cached && now - cached.cachedAt <= CACHE_TTL_MS && Array.isArray(cached.candidates) && cached.candidates.length > 0) {
    const hydrated = cached.candidates.map((c) => {
      if (c.cachedUrl?.startsWith('app-cache://image/')) {
        const filename = c.cachedUrl.slice('app-cache://image/'.length)
        if (!existsSync(join(params.cacheDir, filename))) {
          return { ...c, cachedUrl: undefined }
        }
      }
      return c
    })
    return {
      ok: true,
      query,
      providerUsed: 'cache',
      candidates: hydrated
    }
  }

  const callDeepSeek = async (): Promise<ImageSearchCandidate[]> => {
    const apiKey = (params.deepSeekApiKey || '').trim()
    if (!apiKey) return []
    const url = buildDeepSeekSearchUrl(params.baseUrl)
    const body: Record<string, unknown> = {
      type: 'text_to_image',
      query,
      count: 8,
      need_content: false
    }
    if (params.oriQuestion && params.oriQuestion.trim()) {
      body.ori_question = params.oriQuestion.trim().slice(0, 500)
    }
    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
      },
      9000,
      fetchImpl
    )
    if (!res.ok) {
      throw new Error(`DeepSeek Search HTTP ${res.status}`)
    }
    const json = await res.json()
    return rankAndFilterImageCandidates(parseDeepSeekSearchResponse(json))
  }

  const callSerper = async (): Promise<ImageSearchCandidate[]> => {
    const apiKey = (params.serperApiKey || '').trim()
    if (!apiKey) return []
    const res = await fetchWithTimeout(
      'https://google.serper.dev/images',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': apiKey
        },
        body: JSON.stringify({
          q: query,
          gl: 'cn',
          hl: 'zh-cn',
          num: 10,
          safe: 'active'
        })
      },
      9000,
      fetchImpl
    )
    if (!res.ok) {
      throw new Error(`Serper HTTP ${res.status}`)
    }
    const json = await res.json()
    return rankAndFilterImageCandidates(parseSerperImagesResponse(json))
  }

  let results: ImageSearchCandidate[] = []
  let providerUsed: 'deepseek' | 'serper' | undefined
  let lastError: string | undefined

  try {
    if (params.provider === 'auto' || params.provider === 'deepseek') {
      try {
        results = await callDeepSeek()
        if (results.length > 0) providerUsed = 'deepseek'
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'DeepSeek Search 不可用'
      }
    }

    if (
      results.length === 0 &&
      (params.provider === 'auto' || params.provider === 'serper') &&
      params.serperApiKey?.trim()
    ) {
      try {
        results = await callSerper()
        if (results.length > 0) providerUsed = 'serper'
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Serper 搜图不可用'
      }
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message : '搜图失败'
  }

  if (results.length === 0 || !providerUsed) {
    return {
      ok: true,
      query,
      candidates: [],
      error: lastError
    }
  }

  // Download top 3 thumbnails locally (never writes base64 to state.json)
  const withCache: ImageSearchCandidate[] = []
  for (let i = 0; i < results.length; i++) {
    const cand = results[i]
    if (i < 3) {
      const cachedUrl = await downloadThumbnailToCache(cand, params.cacheDir, fetchImpl)
      withCache.push(cachedUrl ? { ...cand, cachedUrl } : cand)
    } else {
      withCache.push(cand)
    }
  }

  index[cacheKey] = {
    cachedAt: now,
    providerUsed,
    candidates: withCache
  }
  try {
    writeCacheIndex(params.cacheDir, index)
  } catch {
    // Non-fatal cache write failure
  }

  return {
    ok: true,
    query,
    providerUsed,
    candidates: withCache
  }
}

export function clearImageCache(cacheDir: string): number {
  let removed = 0
  if (!existsSync(cacheDir)) return 0
  try {
    for (const file of readdirSync(cacheDir)) {
      try {
        unlinkSync(join(cacheDir, file))
        removed++
      } catch {
        // ignore individual delete failures
      }
    }
  } catch {
    // ignore
  }
  return removed
}
