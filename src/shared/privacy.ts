/**
 * Pure privacy & secret redaction helpers shared across main, renderer, and tests.
 * No Electron/Node imports so Vitest and browsers can run them directly.
 */
export function scrubSecrets(input: string): string {
  if (!input) return input
  return input
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[REDACTED_API_KEY]')
    .replace(/gh[pousr]_[A-Za-z0-9_]{12,}/g, '[REDACTED_GH_TOKEN]')
    .replace(/github_pat_[A-Za-z0-9_]{16,}/g, '[REDACTED_GH_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{12,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/[A-Za-z]:\\Users\\[^\\/"'\s<>|]+/gi, 'C:\\Users\\[USER]')
    .replace(/\/Users\/[^/\s"'<>]+/g, '/Users/[USER]')
    .replace(/\/home\/[^/\s"'<>]+/g, '/home/[USER]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
}

function deepScrub<T>(value: T): T {
  if (typeof value === 'string') {
    return scrubSecrets(value) as unknown as T
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepScrub(item)) as unknown as T
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const lower = key.toLowerCase()
      if (
        lower.includes('apikey') ||
        lower.includes('api_key') ||
        lower.includes('authorization') ||
        lower.includes('cookie') ||
        lower.includes('secret') ||
        lower.includes('token') ||
        lower === 'messages' ||
        lower === 'prompt'
      ) {
        result[key] = '[REDACTED]'
      } else {
        result[key] = deepScrub(val)
      }
    }
    return result as T
  }
  return value
}

export function scrubSentryEvent<T extends Record<string, unknown>>(event: T): T {
  const cloned = deepScrub(event) as Record<string, unknown>
  if (cloned.user && typeof cloned.user === 'object') {
    const userObj = cloned.user as Record<string, unknown>
    delete userObj.ip_address
    delete userObj.email
    delete userObj.username
  }
  if (cloned.request && typeof cloned.request === 'object') {
    const reqObj = cloned.request as Record<string, unknown>
    delete reqObj.cookies
    delete reqObj.data
    delete reqObj.headers
  }
  return cloned as T
}
