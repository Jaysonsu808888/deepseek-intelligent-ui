import { init as sentryElectronInit } from '@sentry/electron/renderer'
import { APP_CONFIG } from '@shared/appConfig'
import { scrubSecrets } from '@shared/privacy'

let started = false

export function initRendererSentry(telemetryEnabled: boolean): void {
  if (started || !telemetryEnabled || !APP_CONFIG.sentryDsn) return
  started = true
  sentryElectronInit({
    dsn: APP_CONFIG.sentryDsn,
    release: `deepseek-intelligent-ui@${APP_CONFIG.version}`,
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.user) {
        delete event.user.ip_address
        delete event.user.email
        delete event.user.username
      }
      if (event.exception?.values) {
        for (const val of event.exception.values) {
          if (val.value) val.value = scrubSecrets(val.value)
        }
      }
      if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.map((b) => {
          const clean = { ...b }
          if (clean.message) clean.message = scrubSecrets(clean.message)
          if (clean.category === 'ui.click') delete clean.message
          return clean
        })
      }
      return event
    }
  })
}
