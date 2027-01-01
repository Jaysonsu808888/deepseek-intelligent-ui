import http from 'node:http'

const PORT = Number(process.env.PORT || 8787)
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || ''
const GITHUB_OWNER = process.env.GITHUB_OWNER || 'Jaysonsu808888'
const GITHUB_REPO = process.env.GITHUB_REPO || 'deepseek-intelligent-ui'
const APP_SECRET = process.env.APP_SECRET || ''
const ASSETS_BRANCH = process.env.ASSETS_BRANCH || 'feedback-assets'
const UPDATES_BRANCH = process.env.UPDATES_BRANCH || 'updates'
const MAX_BODY_BYTES = 4 * 1024 * 1024
const RATE_LIMIT_PER_HOUR = Number(process.env.RATE_LIMIT_PER_HOUR || 10)

const rateMap = new Map()

function checkRateLimit(ip) {
  const now = Date.now()
  const hour = 3600_000
  const list = (rateMap.get(ip) || []).filter((ts) => now - ts < hour)
  if (list.length >= RATE_LIMIT_PER_HOUR) return false
  list.push(now)
  rateMap.set(ip, list)
  return true
}

function scrub(text) {
  return String(text || '')
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[REDACTED_API_KEY]')
    .replace(/gh[pousr]_[A-Za-z0-9_]{12,}/g, '[REDACTED_GH_TOKEN]')
    .replace(/github_pat_[A-Za-z0-9_]{16,}/g, '[REDACTED_GH_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{12,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/[A-Za-z]:\\Users\\[^\\/"'\s<>|]+/gi, 'C:\\Users\\[USER]')
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-App-Secret, Range'
  })
  res.end(payload)
}

function ghHeaders() {
  return {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Deepseek-UI-China-Node-Gateway/1.0',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28'
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0
    const chunks = []
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function mapLabelsToStatus(state, labels = []) {
  if (state === 'closed') return 'closed'
  const set = new Set(labels.map((l) => String(l.name || '').toLowerCase()))
  if (set.has('status:resolved')) return 'resolved'
  if (set.has('status:in-progress')) return 'in-progress'
  if (set.has('status:triaged')) return 'triaged'
  return 'open'
}

async function uploadScreenshot(base64Raw, mimeType = 'image/png') {
  const cleanB64 = String(base64Raw || '').replace(/^data:image\/[^;]+;base64,/, '').replace(/\s+/g, '')
  if (!cleanB64 || cleanB64.length * 0.75 > 2 * 1024 * 1024) return null
  const ext = mimeType.includes('jpeg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png'
  const now = new Date()
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const path = `screenshots/${ym}/${id}.${ext}`

  const res = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}`,
    {
      method: 'PUT',
      headers: ghHeaders(),
      body: JSON.stringify({
        message: `chore(feedback): upload screenshot ${id}.${ext}`,
        content: cleanB64,
        branch: ASSETS_BRANCH
      })
    }
  )
  if (!res.ok) return null
  return `https://cdn.jsdelivr.net/gh/${GITHUB_OWNER}/${GITHUB_REPO}@${ASSETS_BRANCH}/${path}`
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-App-Secret, Range'
    })
    res.end()
    return
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  const pathname = reqUrl.pathname

  try {
    if (pathname === '/api/health' && (req.method === 'GET' || req.method === 'HEAD')) {
      sendJson(res, 200, {
        ok: true,
        service: 'deepseek-ui-china-node-gateway',
        repo: `${GITHUB_OWNER}/${GITHUB_REPO}`,
        tokenConfigured: Boolean(GITHUB_TOKEN),
        timestamp: new Date().toISOString()
      })
      return
    }

    if ((pathname === '/' || pathname === '/api/feedback') && req.method === 'POST') {
      if (APP_SECRET && req.headers['x-app-secret'] !== APP_SECRET) {
        sendJson(res, 401, { error: 'Unauthorized client' })
        return
      }
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim()
      if (!checkRateLimit(ip)) {
        sendJson(res, 429, { error: '提交过于频繁，请稍后再试' })
        return
      }
      if (!GITHUB_TOKEN) {
        sendJson(res, 500, { error: 'Server missing GITHUB_TOKEN' })
        return
      }
      const payload = await readJsonBody(req)
      const title = scrub(payload.title || '').trim().slice(0, 140)
      let body = scrub(payload.body || '').trim().slice(0, 16000)
      if (!title || !body) {
        sendJson(res, 400, { error: 'Missing title or body' })
        return
      }
      if (payload.screenshotBase64) {
        const url = await uploadScreenshot(payload.screenshotBase64, payload.screenshotMimeType).catch(() => null)
        if (url) body += `\n\n### 附带截图\n![feedback-screenshot](${url})\n`
      }
      const labels = Array.isArray(payload.labels)
        ? payload.labels.map((l) => String(l).slice(0, 32)).slice(0, 5)
        : ['user-feedback']
      if (!labels.includes('user-feedback')) labels.unshift('user-feedback')

      const ghRes = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/issues`, {
        method: 'POST',
        headers: ghHeaders(),
        body: JSON.stringify({ title, body, labels })
      })
      const data = await ghRes.json().catch(() => ({}))
      if (!ghRes.ok) {
        sendJson(res, ghRes.status, { error: data.message || 'GitHub API error' })
        return
      }
      sendJson(res, 201, { ok: true, issue_number: data.number, issue_url: data.html_url, status: 'open' })
      return
    }

    const statusMatch = pathname.match(/^\/api\/feedback\/(\d+)$/)
    if (statusMatch && req.method === 'GET') {
      if (APP_SECRET && req.headers['x-app-secret'] !== APP_SECRET) {
        sendJson(res, 401, { error: 'Unauthorized client' })
        return
      }
      const issueNum = statusMatch[1]
      const [issueRes, commentsRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/issues/${issueNum}`, { headers: ghHeaders() }),
        fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/issues/${issueNum}/comments?per_page=20`, { headers: ghHeaders() })
      ])
      if (!issueRes.ok) {
        sendJson(res, issueRes.status, { error: 'Issue not found' })
        return
      }
      const issue = await issueRes.json()
      const labels = Array.isArray(issue.labels) ? issue.labels : []
      if (!labels.some((l) => l.name === 'user-feedback')) {
        sendJson(res, 403, { error: 'Forbidden' })
        return
      }
      const rawComments = commentsRes.ok ? await commentsRes.json() : []
      sendJson(res, 200, {
        ok: true,
        issue_url: issue.html_url,
        status: mapLabelsToStatus(issue.state, labels),
        replies: rawComments.map((c) => ({
          id: c.id,
          author: c.user?.login || 'maintainer',
          body: scrub(c.body || ''),
          createdAt: c.created_at
        }))
      })
      return
    }

    if (pathname.startsWith('/updates/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const rel = pathname.replace(/^\/updates\//, '')
      const dlMatch = rel.match(/^download\/([^/]+)\/([^/]+)$/)
      if (dlMatch) {
        const [, tag, file] = dlMatch
        const upstreamUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(file)}`
        const upstream = await fetch(upstreamUrl, {
          method: req.method,
          headers: req.headers.range ? { Range: req.headers.range } : undefined,
          redirect: 'follow'
        })
        const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' }
        for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
          const val = upstream.headers.get(key)
          if (val) headers[key] = val
        }
        res.writeHead(upstream.status, headers)
        if (req.method === 'HEAD' || !upstream.body) {
          res.end()
          return
        }
        for await (const chunk of upstream.body) {
          res.write(chunk)
        }
        res.end()
        return
      }

      if (!/^(config\.json|(stable|beta)\/(manifest\.json|latest\.yml|beta\.yml))$/.test(rel)) {
        sendJson(res, 404, { error: 'Not found' })
        return
      }
      const upstream = await fetch(`https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${UPDATES_BRANCH}/${rel}`)
      const text = await upstream.text()
      res.writeHead(upstream.status, {
        'Content-Type': rel.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/yaml; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=60'
      })
      res.end(text)
      return
    }

    sendJson(res, 404, { error: 'Not found' })
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal error' })
  }
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[china-node-gateway] listening on http://0.0.0.0:${PORT} for ${GITHUB_OWNER}/${GITHUB_REPO}`)
})
