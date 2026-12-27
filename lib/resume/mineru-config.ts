const DEFAULT_HOSTED_URL = 'https://mineru.net'
const DEFAULT_TIMEOUT_MS = 90_000
const MIN_TIMEOUT_MS = 15_000
const MAX_TIMEOUT_MS = 110_000

export type MineruMode = 'hosted' | 'self-hosted'

export type MineruConfig = {
  enabled: boolean
  mode: MineruMode
  baseUrl: string
  token: string
  timeoutMs: number
  modelVersion: 'pipeline' | 'vlm'
}

function readTimeoutMs(): number {
  const raw = Number(process.env.MINERU_TIMEOUT_MS)
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_TIMEOUT_MS
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(raw)))
}

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function isHostedMineruUrl(url: string): boolean {
  const host = hostnameOf(url)
  return host === 'mineru.net' || host.endsWith('.mineru.net')
}

/** MinerU is off unless a hosted token or a self-hosted service URL is set. */
export function getMineruConfig(): MineruConfig {
  const token = (process.env.MINERU_API_TOKEN || process.env.MINERU_API_KEY || '').trim()
  const configuredUrl = normalizeBaseUrl(process.env.MINERU_API_URL || '')
  const timeoutMs = readTimeoutMs()
  const modelVersion = process.env.MINERU_MODEL === 'pipeline' ? 'pipeline' : 'vlm'

  if (configuredUrl && !isHostedMineruUrl(configuredUrl)) {
    return {
      enabled: true,
      mode: 'self-hosted',
      baseUrl: configuredUrl,
      token,
      timeoutMs,
      modelVersion,
    }
  }

  const baseUrl = configuredUrl || DEFAULT_HOSTED_URL
  return {
    enabled: Boolean(token),
    mode: 'hosted',
    baseUrl,
    token,
    timeoutMs,
    modelVersion,
  }
}

export function mineruLanguageFor(code: string | undefined): string {
  const lang = (code || 'en').toLowerCase()
  // Resume OCR defaults to English. Chinese packs were inserting stray CJK into emails.
  if (lang === 'hi' || lang === 'mr') return 'devanagari'
  if (lang === 'ta') return 'ta'
  if (lang === 'ar') return 'arabic'
  return 'en'
}
