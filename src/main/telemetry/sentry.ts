import * as Sentry from '@sentry/electron/main'
import { APP_CONFIG } from '@shared/appConfig'
import { scrubSentryEvent } from '@shared/privacy'
import { getSettings } from '../storage/store'

let initialized = false

export { scrubSentryEvent }

export function initMainSentry(): void {
  if (initialized) return
  const dsn = APP_CONFIG.sentryDsn
  if (!dsn) return
  const settings = getSettings()
  if (!settings.telemetryEnabled) return

  initialized = true
  Sentry.init({
    dsn,
    release: `deepseek-intelligent-ui@${APP_CONFIG.version}`,
    sendDefaultPii: false,
    beforeSend(event) {
      const current = getSettings()
      if (!current.telemetryEnabled) return null
      return scrubSentryEvent(event as unknown as Record<string, unknown>) as unknown as typeof event
    }
  })
}
