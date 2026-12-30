import { describe, expect, it } from 'vitest'
import { scrubSecrets, scrubSentryEvent } from '@shared/privacy'

describe('Privacy & secret scrubbing', () => {
  it('strips API keys, GitHub tokens, bearer headers, Windows paths, and emails', () => {
    const dirty =
      'Key=sk-1234567890abcdefGH, GH=ghp_ABCDEFGHIJKLMN123456, Auth: Bearer mySecretToken99999, Path=C:\\Users\\Alice\\Desktop\\app.exe, Mail=alice@example.com'
    const clean = scrubSecrets(dirty)
    expect(clean).not.toContain('sk-1234567890abcdefGH')
    expect(clean).not.toContain('ghp_ABCDEFGHIJKLMN123456')
    expect(clean).not.toContain('mySecretToken99999')
    expect(clean).not.toContain('Alice')
    expect(clean).not.toContain('alice@example.com')
    expect(clean).toContain('[REDACTED_API_KEY]')
    expect(clean).toContain('[USER]')
  })

  it('scrubs Sentry event user/request/extra/chat fields completely', () => {
    const event = {
      message: 'Failed with sk-abcdef1234567890 at C:\\Users\\Bob\\file.ts',
      user: { ip_address: '1.2.3.4', email: 'bob@test.com', username: 'bob' },
      request: { headers: { Authorization: 'Bearer superSecret12345' }, data: { prompt: 'secret' } },
      extra: { apiKey: 'sk-9999999999', messages: ['hello'], note: 'ok' }
    }
    const sanitized = scrubSentryEvent(event)
    expect(JSON.stringify(sanitized)).not.toContain('sk-abcdef1234567890')
    expect(JSON.stringify(sanitized)).not.toContain('sk-9999999999')
    expect(JSON.stringify(sanitized)).not.toContain('1.2.3.4')
    expect(JSON.stringify(sanitized)).not.toContain('Bob')
    expect(sanitized.user).toEqual({})
    expect(sanitized.request).toEqual({})
    expect((sanitized.extra as Record<string, unknown>).apiKey).toBe('[REDACTED]')
    expect((sanitized.extra as Record<string, unknown>).messages).toBe('[REDACTED]')
    expect((sanitized.extra as Record<string, unknown>).note).toBe('ok')
  })
})
