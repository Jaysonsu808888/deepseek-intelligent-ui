export interface Env {
  GITHUB_TOKEN: string
  GITHUB_OWNER: string
  GITHUB_REPO: string
  APP_SECRET?: string
  ASSETS_BRANCH?: string
  UPDATES_BRANCH?: string
  FEEDBACK_LIMITER?: {
    limit: (opts: { key: string }) => Promise<{ success: boolean }>
  }
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-App-Secret, Range'
}

const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  })
}

function scrub(text: string): string {
  return text
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[REDACTED_API_KEY]')
    .replace(/gh[pousr]_[A-Za-z0-9_]{12,}/g, '[REDACTED_GH_TOKEN]')
    .replace(/github_pat_[A-Za-z0-9_]{16,}/g, '[REDACTED_GH_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{12,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/[A-Za-z]:\\Users\\[^\\/"'\s<>|]+/gi, 'C:\\Users\\[USER]')
}

function ghHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Deepseek-Intelligent-UI-China-Gateway/1.8',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28'
  }
}

function mapLabelsToStatus(state: string, labels: Array<{ name?: string }>): string {
  if (state === 'closed') return 'closed'
  const names = new Set(labels.map((l) => String(l.name || '').toLowerCase()))
  if (names.has('status:resolved')) return 'resolved'
  if (names.has('status:in-progress')) return 'in-progress'
  if (names.has('status:triaged')) return 'triaged'
  return 'open'
}

async function uploadScreenshotToBranch(
  env: Env,
  base64Raw: string,
  mimeType: string
): Promise<string | null> {
  const cleanB64 = base64Raw.replace(/^data:image\/[^;]+;base64,/, '').replace(/\s+/g, '')
  if (!cleanB64 || cleanB64.length * 0.75 > MAX_SCREENSHOT_BYTES) {
    return null
  }
  const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png'
  const now = new Date()
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const branch = env.ASSETS_BRANCH || 'feedback-assets'
  const path = `screenshots/${ym}/${id}.${ext}`

  const res = await fetch(
    `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${path}`,
    {
      method: 'PUT',
      headers: ghHeaders(env.GITHUB_TOKEN),
      body: JSON.stringify({
        message: `chore(feedback): upload screenshot ${id}.${ext}`,
        content: cleanB64,
        branch
      })
    }
  )
  if (!res.ok) return null
  return `https://cdn.jsdelivr.net/gh/${env.GITHUB_OWNER}/${env.GITHUB_REPO}@${branch}/${path}`
}

async function handleFeedbackPost(request: Request, env: Env): Promise<Response> {
  if (env.APP_SECRET && request.headers.get('X-App-Secret') !== env.APP_SECRET) {
    return jsonRes({ error: 'Unauthorized client' }, 401)
  }

  if (env.FEEDBACK_LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
    const { success } = await env.FEEDBACK_LIMITER.limit({ key: ip })
    if (!success) {
      return jsonRes({ error: '提交过于频繁，请稍后再试' }, 429)
    }
  }

  let payload: {
    title?: string
    body?: string
    labels?: string[]
    screenshotBase64?: string
    screenshotMimeType?: string
  }
  try {
    payload = (await request.json()) as typeof payload
  } catch {
    return jsonRes({ error: 'Invalid JSON payload' }, 400)
  }

  const title = scrub(String(payload.title || '').trim()).slice(0, 140)
  let body = scrub(String(payload.body || '').trim()).slice(0, 16000)
  if (!title || !body) {
    return jsonRes({ error: 'Missing title or body' }, 400)
  }

  if (payload.screenshotBase64) {
    const shotUrl = await uploadScreenshotToBranch(
      env,
      String(payload.screenshotBase64),
      String(payload.screenshotMimeType || 'image/png')
    ).catch(() => null)
    if (shotUrl) {
      body += `\n\n### 附带截图\n![feedback-screenshot](${shotUrl})\n`
    }
  }

  const labels = Array.isArray(payload.labels)
    ? payload.labels.map((l) => String(l).slice(0, 32)).slice(0, 5)
    : ['user-feedback']
  if (!labels.includes('user-feedback')) labels.unshift('user-feedback')

  const ghRes = await fetch(
    `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/issues`,
    {
      method: 'POST',
      headers: ghHeaders(env.GITHUB_TOKEN),
      body: JSON.stringify({ title, body, labels })
    }
  )

  const data = (await ghRes.json().catch(() => ({}))) as {
    number?: number
    html_url?: string
    message?: string
  }
  if (!ghRes.ok) {
    return jsonRes({ error: data.message || 'GitHub API rejected request' }, ghRes.status)
  }

  return jsonRes(
    {
      ok: true,
      issue_number: data.number,
      issue_url: data.html_url,
      status: 'open'
    },
    201
  )
}

async function handleFeedbackStatus(issueNumber: string, request: Request, env: Env): Promise<Response> {
  if (env.APP_SECRET && request.headers.get('X-App-Secret') !== env.APP_SECRET) {
    return jsonRes({ error: 'Unauthorized client' }, 401)
  }
  if (!/^\d+$/.test(issueNumber)) {
    return jsonRes({ error: 'Invalid issue number' }, 400)
  }

  const [issueRes, commentsRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/issues/${issueNumber}`, {
      headers: ghHeaders(env.GITHUB_TOKEN)
    }),
    fetch(
      `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/issues/${issueNumber}/comments?per_page=20`,
      { headers: ghHeaders(env.GITHUB_TOKEN) }
    )
  ])

  if (!issueRes.ok) {
    return jsonRes({ error: 'Issue not found' }, issueRes.status)
  }
  const issue = (await issueRes.json()) as {
    state: string
    html_url: string
    labels?: Array<{ name?: string }>
  }
  const labels = Array.isArray(issue.labels) ? issue.labels : []
  // Only expose issues tagged user-feedback for privacy
  if (!labels.some((l) => l.name === 'user-feedback')) {
    return jsonRes({ error: 'Forbidden' }, 403)
  }

  const rawComments = commentsRes.ok
    ? ((await commentsRes.json()) as Array<{
        id: number
        body?: string
        created_at: string
        user?: { login?: string }
      }>)
    : []

  return jsonRes({
    ok: true,
    issue_url: issue.html_url,
    status: mapLabelsToStatus(issue.state, labels),
    replies: rawComments.map((c) => ({
      id: c.id,
      author: c.user?.login || 'maintainer',
      body: scrub(String(c.body || '')),
      createdAt: c.created_at
    }))
  })
}

async function handleUpdatesProxy(pathname: string, request: Request, env: Env): Promise<Response> {
  const branch = env.UPDATES_BRANCH || 'updates'
  const rel = pathname.replace(/^\/updates\//, '')

  // Proxy release binary assets: /updates/download/<tag>/<filename>
  const downloadMatch = rel.match(/^download\/([^/]+)\/([^/]+)$/)
  if (downloadMatch) {
    const [, tag, file] = downloadMatch
    const upstreamUrl = `https://github.com/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(file)}`
    const fwdHeaders = new Headers()
    const range = request.headers.get('Range')
    if (range) fwdHeaders.set('Range', range)
    const upstream = await fetch(upstreamUrl, {
      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: fwdHeaders,
      redirect: 'follow'
    })
    const resHeaders = new Headers(CORS_HEADERS)
    for (const h of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag']) {
      const val = upstream.headers.get(h)
      if (val) resHeaders.set(h, val)
    }
    resHeaders.set('Cache-Control', 'public, max-age=3600')
    return new Response(request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      headers: resHeaders
    })
  }

  // Proxy metadata files from updates branch: /updates/config.json, /updates/stable/manifest.json, /updates/stable/latest.yml
  if (!/^(config\.json|(stable|beta)\/(manifest\.json|latest\.yml|beta\.yml))$/.test(rel)) {
    return jsonRes({ error: 'Not found' }, 404)
  }

  const upstream = await fetch(
    `https://raw.githubusercontent.com/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/${branch}/${rel}`,
    { method: request.method === 'HEAD' ? 'HEAD' : 'GET' }
  )
  const resHeaders = new Headers(CORS_HEADERS)
  resHeaders.set(
    'Content-Type',
    rel.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/yaml; charset=utf-8'
  )
  resHeaders.set('Cache-Control', 'public, max-age=60')
  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers: resHeaders
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    const url = new URL(request.url)
    const path = url.pathname

    if (path === '/api/health' && (request.method === 'GET' || request.method === 'HEAD')) {
      return jsonRes({
        ok: true,
        service: 'deepseek-ui-china-gateway',
        repo: `${env.GITHUB_OWNER}/${env.GITHUB_REPO}`,
        timestamp: new Date().toISOString()
      })
    }

    // Backwards-compatible root POST or /api/feedback
    if ((path === '/' || path === '/api/feedback') && request.method === 'POST') {
      return handleFeedbackPost(request, env)
    }

    const statusMatch = path.match(/^\/api\/feedback\/(\d+)$/)
    if (statusMatch && request.method === 'GET') {
      return handleFeedbackStatus(statusMatch[1], request, env)
    }

    if (path.startsWith('/updates/') && (request.method === 'GET' || request.method === 'HEAD')) {
      return handleUpdatesProxy(path, request, env)
    }

    return jsonRes({ error: 'Not found' }, 404)
  }
}
