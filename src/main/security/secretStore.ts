import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, unlinkSync, writeFileSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import type { ApiKeyStatus, SerperKeyStatus } from '@shared/types'
export { scrubSecrets } from '@shared/privacy'

const SECRET_FILENAME = 'deepseek-secret.bin'
const SERPER_SECRET_FILENAME = 'serper-secret.bin'

function getSecretPath(filename = SECRET_FILENAME): string {
  return join(app.getPath('userData'), filename)
}

export function maskApiKey(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (trimmed.length <= 8) return '****'
  const prefix = trimmed.slice(0, Math.min(4, trimmed.length - 4))
  const suffix = trimmed.slice(-4)
  return `${prefix}****${suffix}`
}

interface StoredSecretPayload {
  encrypted: boolean
  data: string
}

export function readStoredApiKey(): string {
  try {
    const filePath = getSecretPath()
    if (!existsSync(filePath)) return ''
    const raw = readFileSync(filePath, 'utf-8')
    const payload = JSON.parse(raw) as StoredSecretPayload
    if (!payload.data) return ''
    if (payload.encrypted) {
      if (!safeStorage.isEncryptionAvailable()) {
        return ''
      }
      const buf = Buffer.from(payload.data, 'base64')
      return safeStorage.decryptString(buf).trim()
    }
    // Plaintext fallback only used if OS keychain is unavailable (explicitly flagged in UI)
    return Buffer.from(payload.data, 'base64').toString('utf-8').trim()
  } catch {
    return ''
  }
}

export function getActiveApiKey(): { key: string; source: 'stored' | 'env' | 'none' } {
  const stored = readStoredApiKey()
  if (stored) {
    return { key: stored, source: 'stored' }
  }
  const envKey = (process.env.DEEPSEEK_API_KEY || '').trim()
  if (envKey) {
    return { key: envKey, source: 'env' }
  }
  return { key: '', source: 'none' }
}

export function saveApiKey(rawKey: string): ApiKeyStatus {
  const trimmed = rawKey.trim()
  if (!trimmed) {
    clearApiKey()
    return getApiKeyStatus()
  }
  const filePath = getSecretPath()
  mkdirSync(dirname(filePath), { recursive: true })
  const canEncrypt = safeStorage.isEncryptionAvailable()
  const payload: StoredSecretPayload = canEncrypt
    ? {
        encrypted: true,
        data: safeStorage.encryptString(trimmed).toString('base64')
      }
    : {
        encrypted: false,
        data: Buffer.from(trimmed, 'utf-8').toString('base64')
      }
  writeFileSync(filePath, JSON.stringify(payload), { encoding: 'utf-8', mode: 0o600 })
  return getApiKeyStatus()
}

export function clearApiKey(): ApiKeyStatus {
  try {
    const filePath = getSecretPath()
    if (existsSync(filePath)) {
      unlinkSync(filePath)
    }
  } catch {
    // Ignore missing/unlinked file
  }
  return getApiKeyStatus()
}

export function getApiKeyStatus(): ApiKeyStatus {
  const { key, source } = getActiveApiKey()
  let encryptionAvailable = false
  try {
    encryptionAvailable = safeStorage.isEncryptionAvailable()
  } catch {
    encryptionAvailable = false
  }
  return {
    configured: Boolean(key),
    masked: key ? maskApiKey(key) : '',
    source,
    encryptionAvailable
  }
}

export function readStoredSerperKey(): string {
  try {
    const filePath = getSecretPath(SERPER_SECRET_FILENAME)
    if (!existsSync(filePath)) return ''
    const raw = readFileSync(filePath, 'utf-8')
    const payload = JSON.parse(raw) as StoredSecretPayload
    if (!payload.data) return ''
    if (payload.encrypted) {
      if (!safeStorage.isEncryptionAvailable()) return ''
      return safeStorage.decryptString(Buffer.from(payload.data, 'base64')).trim()
    }
    return Buffer.from(payload.data, 'base64').toString('utf-8').trim()
  } catch {
    return ''
  }
}

export function getActiveSerperKey(): string {
  const stored = readStoredSerperKey()
  if (stored) return stored
  return (process.env.SERPER_API_KEY || '').trim()
}

export function saveSerperKey(rawKey: string): SerperKeyStatus {
  const trimmed = rawKey.trim()
  if (!trimmed) {
    return clearSerperKey()
  }
  const filePath = getSecretPath(SERPER_SECRET_FILENAME)
  mkdirSync(dirname(filePath), { recursive: true })
  const canEncrypt = safeStorage.isEncryptionAvailable()
  const payload: StoredSecretPayload = canEncrypt
    ? {
        encrypted: true,
        data: safeStorage.encryptString(trimmed).toString('base64')
      }
    : {
        encrypted: false,
        data: Buffer.from(trimmed, 'utf-8').toString('base64')
      }
  writeFileSync(filePath, JSON.stringify(payload), { encoding: 'utf-8', mode: 0o600 })
  return getSerperKeyStatus()
}

export function clearSerperKey(): SerperKeyStatus {
  try {
    const filePath = getSecretPath(SERPER_SECRET_FILENAME)
    if (existsSync(filePath)) {
      unlinkSync(filePath)
    }
  } catch {
    // Ignore missing/unlinked file
  }
  return getSerperKeyStatus()
}

export function getSerperKeyStatus(): SerperKeyStatus {
  const key = getActiveSerperKey()
  let encryptionAvailable = false
  try {
    encryptionAvailable = safeStorage.isEncryptionAvailable()
  } catch {
    encryptionAvailable = false
  }
  return {
    configured: Boolean(key),
    masked: key ? maskApiKey(key) : '',
    encryptionAvailable
  }
}
