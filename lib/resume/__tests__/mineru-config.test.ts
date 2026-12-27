import { afterEach, describe, expect, it } from 'vitest'
import { getMineruConfig, mineruLanguageFor } from '@/lib/resume/mineru-config'

const KEYS = ['MINERU_API_TOKEN', 'MINERU_API_KEY', 'MINERU_API_URL', 'MINERU_TIMEOUT_MS', 'MINERU_MODEL'] as const
const ORIGINAL = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]))

afterEach(() => {
  for (const key of KEYS) {
    if (ORIGINAL[key] === undefined) delete process.env[key]
    else process.env[key] = ORIGINAL[key]
  }
})

describe('getMineruConfig', () => {
  it('stays disabled when no token or self-hosted URL is set', () => {
    delete process.env.MINERU_API_TOKEN
    delete process.env.MINERU_API_KEY
    delete process.env.MINERU_API_URL
    expect(getMineruConfig().enabled).toBe(false)
  })

  it('enables the hosted API when a token is present', () => {
    process.env.MINERU_API_TOKEN = 'test-token'
    delete process.env.MINERU_API_URL
    const config = getMineruConfig()
    expect(config.enabled).toBe(true)
    expect(config.mode).toBe('hosted')
    expect(config.baseUrl).toBe('https://mineru.net')
  })

  it('enables a self-hosted URL without requiring a token', () => {
    delete process.env.MINERU_API_TOKEN
    delete process.env.MINERU_API_KEY
    process.env.MINERU_API_URL = 'https://mineru.example.edu/'
    const config = getMineruConfig()
    expect(config.enabled).toBe(true)
    expect(config.mode).toBe('self-hosted')
    expect(config.baseUrl).toBe('https://mineru.example.edu')
  })

  it('clamps the background timeout to the Vercel function budget', () => {
    process.env.MINERU_TIMEOUT_MS = '180000'
    expect(getMineruConfig().timeoutMs).toBe(110_000)
    process.env.MINERU_TIMEOUT_MS = '500'
    expect(getMineruConfig().timeoutMs).toBe(15_000)
  })
})

describe('mineruLanguageFor', () => {
  it('maps Catalyst languages onto MinerU OCR packs', () => {
    expect(mineruLanguageFor('hi')).toBe('devanagari')
    expect(mineruLanguageFor('mr')).toBe('devanagari')
    expect(mineruLanguageFor('en')).toBe('en')
    expect(mineruLanguageFor('zh')).toBe('en')
    expect(mineruLanguageFor(undefined)).toBe('en')
  })
})
