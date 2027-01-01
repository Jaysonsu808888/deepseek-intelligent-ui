import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const testUserData = mkdtempSync(join(tmpdir(), 'deepseek-ui-v18-test-'))

vi.mock('electron', () => ({
  app: {
    getPath: () => testUserData,
    getVersion: () => '1.8.0',
    isPackaged: true
  },
  BrowserWindow: {
    getAllWindows: () => []
  },
  dialog: {
    showSaveDialog: vi.fn()
  }
}))

import {
  buildDownloadLinksForManifest,
  buildMetadataCandidateUrls,
  buildMirrorIssueUrls,
  compareSemver,
  createDefaultRemoteConfig,
  parseSimpleYamlField
} from '@shared/chinaDistribution'
import type { ReleaseManifest } from '@shared/types'
import {
  fetchReleaseManifest,
  fetchRemoteConfig,
  resetRemoteConfigCache,
  resolveVerifiedFeedCandidates
} from '../src/main/updater/updateSources'
import {
  buildFeedbackPreview,
  submitFeedback
} from '../src/main/feedback/feedbackService'
import { resetStoreCache, updateSettings } from '../src/main/storage/store'
import { FeedbackModal } from '../src/renderer/src/components/app/FeedbackModal'
import { UpdateModal } from '../src/renderer/src/components/app/UpdateModal'

const SAMPLE_MANIFEST: ReleaseManifest = {
  schemaVersion: 1,
  channel: 'stable',
  version: '1.9.0',
  tag: 'v1.9.0',
  releaseDate: '2027-01-10T00:00:00.000Z',
  releaseNotes: '- 优化公式渲染速度',
  nsis: {
    file: 'Deepseek-Intelligent-UI-Setup-1.9.0.exe',
    sha512: 'VALID_SHA512_BASE64==',
    size: 104_857_600
  },
  portable: {
    file: 'Deepseek-Intelligent-UI-Portable-1.9.0.exe',
    sha512: 'PORTABLE_SHA512==',
    size: 94_371_840
  }
}

describe('V1.8 China-ready update & feedback system', () => {
  beforeEach(() => {
    resetRemoteConfigCache()
    resetStoreCache()
    updateSettings({
      updateSourceMode: 'china-auto',
      updateFeedUrl: '',
      feedbackRelayUrl: '',
      feedbackAppSecret: ''
    })
  })

  it('compares SemVer strings including v-prefix and prereleases correctly', () => {
    expect(compareSemver('1.8.0', '1.7.0')).toBeGreaterThan(0)
    expect(compareSemver('v1.8.0', '1.8.0')).toBe(0)
    expect(compareSemver('1.8.0-beta.1', '1.8.0')).toBeLessThan(0)
    expect(compareSemver('1.8.0-beta.2', '1.8.0-beta.10')).toBeLessThan(0)
    expect(compareSemver('2.0.0', '1.99.99')).toBeGreaterThan(0)
  })

  it('builds metadata candidates, mirror download links, mirror issue links, and parses YAML fields', () => {
    const cands = buildMetadataCandidateUrls('Jaysonsu808888', 'deepseek-intelligent-ui', 'stable/manifest.json', 'https://cdn.example.cn/updates/')
    expect(cands[0].url).toBe('https://cdn.example.cn/updates/stable/manifest.json')
    expect(cands.some((c) => c.url.includes('fastly.jsdelivr.net'))).toBe(true)

    const cfg = createDefaultRemoteConfig('Jaysonsu808888', 'deepseek-intelligent-ui')
    const links = buildDownloadLinksForManifest('Jaysonsu808888', 'deepseek-intelligent-ui', SAMPLE_MANIFEST, cfg)
    expect(links.some((l) => l.kind === 'nsis' && l.mirror && l.url.includes('gh-proxy.com'))).toBe(true)
    expect(links.some((l) => l.kind === 'portable' && l.mirror)).toBe(true)
    expect(links.some((l) => l.kind === 'page' && l.url.includes('kkgithub.com'))).toBe(true)

    const issueUrls = buildMirrorIssueUrls('Jaysonsu808888', 'deepseek-intelligent-ui', '测试标题', '测试正文')
    expect(issueUrls[0].url).toContain('kkgithub.com')
    expect(issueUrls.some((m) => m.url.includes('github.com'))).toBe(true)

    const sampleYml = `version: 1.9.0\nsha512: 'VALID_SHA512_BASE64=='\npath: setup.exe`
    expect(parseSimpleYamlField(sampleYml, 'version')).toBe('1.9.0')
    expect(parseSimpleYamlField(sampleYml, 'sha512')).toBe('VALID_SHA512_BASE64==')
  })

  it('fails over across multiple China CDN bases when earlier nodes error out', async () => {
    const cfg = createDefaultRemoteConfig('Jaysonsu808888', 'deepseek-intelligent-ui')
    cfg.updates.announcement = '国内 CDN 已连通'
    let calls = 0
    const mockFetch = vi.fn(async (url: string) => {
      calls += 1
      if (String(url).includes('fastly.jsdelivr.net')) {
        throw new Error('timeout')
      }
      if (String(url).includes('config.json')) {
        return new Response(JSON.stringify(cfg), { status: 200 })
      }
      return new Response(JSON.stringify(SAMPLE_MANIFEST), { status: 200 })
    })

    const cfgRes = await fetchRemoteConfig({ forceRefresh: true, fetchImpl: mockFetch as unknown as typeof fetch })
    expect(cfgRes.config.updates.announcement).toBe('国内 CDN 已连通')
    expect(cfgRes.sourceUrl).toContain('cdn.jsdelivr.net')
    expect(calls).toBeGreaterThanOrEqual(2)

    const manRes = await fetchReleaseManifest('stable', { forceRefresh: true, fetchImpl: mockFetch as unknown as typeof fetch })
    expect(manRes.manifest?.version).toBe('1.9.0')
    expect(manRes.sourceUrl).toContain('cdn.jsdelivr.net')
  })

  it('blocks tampered mirrors whose latest.yml SHA-512 mismatches trusted manifest', async () => {
    const cfg = createDefaultRemoteConfig('Jaysonsu808888', 'deepseek-intelligent-ui')
    cfg.updates.proxyPrefixes = ['https://bad-mirror.example/', 'https://good-mirror.example/']
    const mockFetch = vi.fn(async (url: string) => {
      if (String(url).includes('bad-mirror.example')) {
        return new Response(`version: 1.9.0\nsha512: TAMPERED_SHA==\n`, { status: 200 })
      }
      if (String(url).includes('good-mirror.example')) {
        return new Response(`version: 1.9.0\nsha512: VALID_SHA512_BASE64==\n`, { status: 200 })
      }
      return new Response('', { status: 503 })
    })

    const verified = await resolveVerifiedFeedCandidates(
      'stable',
      SAMPLE_MANIFEST,
      cfg,
      { updateSourceMode: 'china-auto', updateFeedUrl: '' },
      mockFetch as unknown as typeof fetch
    )
    expect(verified).toHaveLength(1)
    expect(verified[0].url).toContain('good-mirror.example')
    expect(verified[0].verifiedSha512).toBe(true)
  })

  it('builds feedback preview with mirror fallback URLs and scrubs secrets', () => {
    const preview = buildFeedbackPreview({
      category: 'bug',
      title: '报错测试 sk-1234567890abcdef',
      description: '路径 C:\\Users\\Alice\\app',
      includeActiveMessageStructure: false,
      includeRecentLogs: false
    })
    expect(preview.title).not.toContain('sk-1234567890abcdef')
    expect(preview.markdownBody).not.toContain('Alice')
    expect(preview.mirrorIssueUrls.length).toBeGreaterThanOrEqual(2)
    expect(preview.mirrorIssueUrls[0].url).toContain('kkgithub.com')
  })

  it('fails over feedback relay submissions and records history entry on success', async () => {
    updateSettings({
      feedbackRelayUrl: 'https://relay-ok.example.com',
      feedbackAppSecret: 'secret-123'
    })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, issue_number: 42, issue_url: 'https://github.com/Jaysonsu808888/deepseek-intelligent-ui/issues/42' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      })
    )
    const res = await submitFeedback({
      category: 'feature',
      title: '希望支持快捷键',
      description: '方便操作',
      includeActiveMessageStructure: false,
      includeRecentLogs: false
    })
    expect(res.ok).toBe(true)
    expect(res.mode).toBe('relay')
    expect(res.issueNumber).toBe(42)
    expect(res.historyEntry?.issueNumber).toBe(42)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const reqInit = fetchSpy.mock.calls[0][1] as RequestInit
    expect((reqInit.headers as Record<string, string>)['X-App-Secret']).toBe('secret-123')
    fetchSpy.mockRestore()
  })

  it('renders FeedbackModal with 提交反馈 & 我的记录 tabs and UpdateModal with China mirror links', async () => {
    const mockBridge = {
      getFeedbackHistory: vi.fn().mockResolvedValue([
        {
          id: 'h1',
          createdAt: Date.now(),
          category: 'bug',
          title: '滑杆标签偏移',
          mode: 'relay',
          issueNumber: 7,
          status: 'resolved',
          replies: [{ id: 1, author: 'Jaysonsu808888', body: '已在 V1.8 修复！', createdAt: new Date().toISOString() }]
        }
      ]),
      openExternal: vi.fn(),
      previewFeedback: vi.fn(),
      submitFeedback: vi.fn(),
      exportFeedbackBundle: vi.fn(),
      captureWindow: vi.fn(),
      refreshFeedbackStatus: vi.fn()
    }
    ;(window as unknown as { deepseekUI: typeof mockBridge }).deepseekUI = mockBridge

    render(
      React.createElement(FeedbackModal, {
        open: true,
        currentModel: 'deepseek-flash',
        currentEffort: 'high',
        onClose: vi.fn(),
        onToast: vi.fn()
      })
    )
    await waitFor(() => expect(screen.getByText('我的记录 (1)')).toBeInTheDocument())
    fireEvent.click(screen.getByText('我的记录 (1)'))
    expect(screen.getByText('#7 滑杆标签偏移')).toBeInTheDocument()
    expect(screen.getByText('已在 V1.8 修复！')).toBeInTheDocument()

    // Ensure UpdateModal displays portable notice & China mirror manual download buttons
    const cfg = createDefaultRemoteConfig('Jaysonsu808888', 'deepseek-intelligent-ui')
    render(
      React.createElement(UpdateModal, {
        open: true,
        updateState: {
          status: 'available',
          channel: 'stable',
          currentVersion: '1.8.0',
          version: '1.9.0',
          releaseNotes: '新增特性',
          isPortable: true,
          activeSourceLabel: 'fastly.jsdelivr.net',
          manualDownloadUrl: 'https://kkgithub.com/Jaysonsu808888/deepseek-intelligent-ui/releases',
          downloadLinks: buildDownloadLinksForManifest('Jaysonsu808888', 'deepseek-intelligent-ui', SAMPLE_MANIFEST, cfg)
        },
        onClose: vi.fn(),
        onCheckAgain: vi.fn(),
        onDownload: vi.fn(),
        onInstall: vi.fn()
      })
    )
    expect(screen.getByText('便携版（免安装）')).toBeInTheDocument()
    expect(screen.getByText('国内加速手动下载通道（免登录）')).toBeInTheDocument()
  })
})

// Keep unused imports check clean
void writeFileSync
