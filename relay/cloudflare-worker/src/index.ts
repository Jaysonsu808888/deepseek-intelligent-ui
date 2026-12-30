export interface Env {
  GITHUB_TOKEN: string
  GITHUB_OWNER: string
  GITHUB_REPO: string
  APP_SECRET?: string
  FEEDBACK_LIMITER?: {
    limit: (opts: { key: string }) => Promise<{ success: boolean }>
  }
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-App-Secret'
}

function scrub(text: string): string {
  return text
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[REDACTED_API_KEY]')
    .replace(/gh[pousr]_[A-Za-z0-9_]{12,}/g, '[REDACTED_GH_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{12,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/[A-Za-z]:\\Users\\[^\\/"'\s<>|]+/gi, 'C:\\Users\\[USER]')
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
      })
    }

    if (env.APP_SECRET && request.headers.get('X-App-Secret') !== env.APP_SECRET) {
      return new Response(JSON.stringify({ error: 'Unauthorized client' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
      })
    }

    if (env.FEEDBACK_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
      const { success } = await env.FEEDBACK_LIMITER.limit({ key: ip })
      if (!success) {
        return new Response(JSON.stringify({ error: '提交过于频繁，请稍后再试' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
        })
      }
    }

    try {
      const payload = (await request.json()) as {
        title?: string
        body?: string
        labels?: string[]
      }
      const title = scrub(String(payload.title || '').trim()).slice(0, 140)
      const body = scrub(String(payload.body || '').trim()).slice(0, 12000)

      if (!title || !body) {
        return new Response(JSON.stringify({ error: 'Missing title or body' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
        })
      }

      const labels = Array.isArray(payload.labels)
        ? payload.labels.map((l) => String(l).slice(0, 32)).slice(0, 4)
        : ['user-feedback']

      const ghRes = await fetch(
        `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/issues`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.GITHUB_TOKEN}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'Deepseek-Intelligent-UI-Feedback-Relay/1.0',
            'Content-Type': 'application/json',
            'X-GitHub-Api-Version': '2022-11-28'
          },
          body: JSON.stringify({ title, body, labels })
        }
      )

      const data = (await ghRes.json().catch(() => ({}))) as {
        html_url?: string
        message?: string
      }

      if (!ghRes.ok) {
        return new Response(
          JSON.stringify({ error: data.message || 'GitHub API rejected request' }),
          { status: ghRes.status, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
        )
      }

      return new Response(JSON.stringify({ ok: true, issue_url: data.html_url }), {
        status: 201,
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
      })
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
      })
    }
  }
}
