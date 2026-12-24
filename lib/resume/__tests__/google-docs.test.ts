import { describe, expect, it, vi } from 'vitest'
import {
  extractGoogleDocId,
  googleDocExportUrl,
  importGoogleDocByLink,
  looksLikeGoogleLoginHtml,
} from '../google-docs'

describe('extractGoogleDocId', () => {
  it('reads ids from common Docs URLs', () => {
    expect(
      extractGoogleDocId(
        'https://docs.google.com/document/d/1REOsETl4MdbwTco7LihNhPf6H2OOubLRThxERZhi_0Y/edit?usp=sharing'
      )
    ).toBe('1REOsETl4MdbwTco7LihNhPf6H2OOubLRThxERZhi_0Y')
    expect(extractGoogleDocId('1REOsETl4MdbwTco7LihNhPf6H2OOubLRThxERZhi_0Y')).toBe(
      '1REOsETl4MdbwTco7LihNhPf6H2OOubLRThxERZhi_0Y'
    )
  })

  it('rejects non-docs links', () => {
    expect(extractGoogleDocId('https://canva.com/design/abc')).toBeNull()
    expect(extractGoogleDocId('')).toBeNull()
  })
})

const testLookup = async () => ['203.0.113.10']

describe('importGoogleDocByLink', () => {
  it('returns text for a shared doc export', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'text/plain; charset=utf-8' },
      text: async () => 'FIRST LAST\nProduct Designer\n',
    })
    const result = await importGoogleDocByLink(
      'https://docs.google.com/document/d/abc123def456ghi789jkl012mno345pq/edit',
      fetchImpl as unknown as typeof fetch,
      testLookup,
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.text).toMatch(/FIRST LAST/)
      expect(result.source).toBe('txt')
    }
    expect(fetchImpl).toHaveBeenCalledWith(
      googleDocExportUrl('abc123def456ghi789jkl012mno345pq', 'txt'),
      expect.any(Object)
    )
  })

  it('returns GOOGLE_DOC_NOT_SHARED when export is forbidden', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'text/html' },
      text: async () => '<html>Sign in</html>',
    })
    const result = await importGoogleDocByLink(
      'https://docs.google.com/document/d/abc123def456ghi789jkl012mno345pq/edit',
      fetchImpl as unknown as typeof fetch,
      testLookup,
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('GOOGLE_DOC_NOT_SHARED')
  })

  it('detects login HTML even on 200', () => {
    expect(looksLikeGoogleLoginHtml('<!DOCTYPE html><a href="https://accounts.google.com">Sign in</a>')).toBe(
      true
    )
    expect(looksLikeGoogleLoginHtml('FIRST LAST\nResume text')).toBe(false)
  })
})
