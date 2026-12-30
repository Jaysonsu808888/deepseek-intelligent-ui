import React, { useEffect, useMemo, useState } from 'react'
import { ExternalLink, ImageOff, Moon, Sun, X } from 'lucide-react'
import type { ImageSearchCandidate, ImageSearchResponse } from '@shared/types'

interface SearchImageProps {
  query: string
  caption?: string
  alt?: string
  oriQuestion?: string
  enabled?: boolean
  isStreamingTag?: boolean
}

const requestDedupeCache = new Map<string, Promise<ImageSearchResponse>>()

function fetchImageSearchDeduped(query: string, oriQuestion?: string): Promise<ImageSearchResponse> {
  const key = query.trim().toLowerCase()
  const existing = requestDedupeCache.get(key)
  if (existing) return existing
  const promise = window.deepseekUI
    .searchImages(query, oriQuestion)
    .then((res) => {
      // Do not cache empty transient failures permanently inside renderer
      if (!res.candidates || res.candidates.length === 0) {
        requestDedupeCache.delete(key)
      }
      return res
    })
    .catch(() => {
      requestDedupeCache.delete(key)
      return { ok: true, query, candidates: [] } as ImageSearchResponse
    })
  requestDedupeCache.set(key, promise)
  return promise
}

function getCandidateUrls(cand: ImageSearchCandidate): string[] {
  const urls: string[] = []
  if (cand.cachedUrl) urls.push(cand.cachedUrl)
  if (cand.proxyUrl && !urls.includes(cand.proxyUrl)) urls.push(cand.proxyUrl)
  if (cand.originUrl && !urls.includes(cand.originUrl)) urls.push(cand.originUrl)
  return urls
}

export const SearchImage: React.FC<SearchImageProps> = ({
  query,
  caption,
  alt,
  oriQuestion,
  enabled = true,
  isStreamingTag = false
}) => {
  const [loading, setLoading] = useState(true)
  const [candidates, setCandidates] = useState<ImageSearchCandidate[]>([])
  const [candIdx, setCandIdx] = useState(0)
  const [urlIdx, setUrlIdx] = useState(0)
  const [exhausted, setExhausted] = useState(false)
  const [paperLight, setPaperLight] = useState(true)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  useEffect(() => {
    if (!enabled || isStreamingTag || !query.trim()) {
      setLoading(isStreamingTag && enabled)
      return
    }
    let alive = true
    setLoading(true)
    setCandidates([])
    setCandIdx(0)
    setUrlIdx(0)
    setExhausted(false)

    void fetchImageSearchDeduped(query, oriQuestion).then((res) => {
      if (!alive) return
      setCandidates(res.candidates || [])
      setLoading(false)
    })

    return () => {
      alive = false
    }
  }, [query, oriQuestion, enabled, isStreamingTag])

  // Close lightbox with Escape
  useEffect(() => {
    if (!lightboxOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxOpen])

  const activeCandidate = candidates[candIdx]
  const activeUrls = useMemo(
    () => (activeCandidate ? getCandidateUrls(activeCandidate) : []),
    [activeCandidate]
  )
  const currentSrc = activeUrls[urlIdx]

  if (!enabled) return null

  if (loading) {
    return (
      <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
        <div className="flex aspect-[16/10] max-h-[340px] w-full animate-pulse items-center justify-center bg-[var(--bg-bubble)] text-[12px] text-[var(--ink-secondary)]">
          正在检索参考图：{query}
        </div>
      </div>
    )
  }

  // Offline / no results -> collapse cleanly without broken placeholder
  if (candidates.length === 0) return null

  const firstFallback = candidates[0]

  const handleOpenSource = (url: string) => {
    void window.deepseekUI.openExternal(url)
  }

  const handleImgError = () => {
    if (urlIdx + 1 < activeUrls.length) {
      setUrlIdx((v) => v + 1)
      return
    }
    if (candIdx + 1 < candidates.length) {
      setCandIdx((v) => v + 1)
      setUrlIdx(0)
      return
    }
    setExhausted(true)
  }

  // All image URLs failed -> show crisp Source Link Card instead of broken image icon
  if (exhausted || !activeCandidate || !currentSrc) {
    return (
      <button
        type="button"
        onClick={() => handleOpenSource(firstFallback.pageUrl)}
        className="my-3 flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <ImageOff className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-medium text-[var(--ink-primary)]">
              {caption || firstFallback.title}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              图片暂无法直接加载，点击前往来源网页查看 · {firstFallback.siteName}
            </div>
          </div>
        </div>
        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
      </button>
    )
  }

  const displayCaption = caption || activeCandidate.title

  return (
    <figure className="my-3 max-w-[680px] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
      <div
        className={`relative flex items-center justify-center p-2 transition-colors ${
          paperLight ? 'bg-white' : 'bg-[#212121]'
        }`}
      >
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          title="点击放大查看"
          className="block w-full cursor-zoom-in overflow-hidden rounded-lg"
        >
          <img
            src={currentSrc}
            alt={alt || displayCaption}
            referrerPolicy="no-referrer"
            onError={handleImgError}
            className="mx-auto max-h-[380px] w-auto max-w-full rounded-lg object-contain"
          />
        </button>

        <button
          type="button"
          onClick={() => setPaperLight((v) => !v)}
          title="切换图片背景（白底更适合黑线电路图）"
          className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-black/10 bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs hover:bg-black/75"
        >
          {paperLight ? <Moon className="h-2.5 w-2.5" /> : <Sun className="h-2.5 w-2.5" />}
          {paperLight ? '原底' : '白底'}
        </button>
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-3.5 py-2 text-[11.5px] leading-snug">
        <span className="min-w-0 flex-1 text-[var(--ink-primary)]/90">{displayCaption}</span>
        <button
          type="button"
          onClick={() => handleOpenSource(activeCandidate.pageUrl)}
          className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-[var(--accent-blue)] hover:underline"
          title={`打开来源网页：${activeCandidate.pageUrl}`}
        >
          来源：{activeCandidate.siteName}
          <ExternalLink className="h-3 w-3" />
        </button>
      </figcaption>

      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-xs"
        >
          <div
            className="relative flex max-h-[92vh] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-main)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-full bg-black/65 p-1.5 text-white hover:bg-black/85"
              title="关闭预览 (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex max-h-[78vh] items-center justify-center overflow-auto bg-white p-3">
              <img
                src={currentSrc}
                alt={alt || displayCaption}
                referrerPolicy="no-referrer"
                className="max-h-[74vh] max-w-[86vw] object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[12.5px]">
              <span className="text-[var(--ink-primary)]">{displayCaption}</span>
              <button
                type="button"
                onClick={() => handleOpenSource(activeCandidate.pageUrl)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2.5 py-1 text-[12px] font-medium text-[var(--accent-blue)] hover:bg-[var(--bg-hover)]"
              >
                打开来源：{activeCandidate.siteName}
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </figure>
  )
}
