import { describe, expect, it } from 'vitest'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { translations } from '@/lib/i18n/translations'
import hi from '@/lib/i18n/extra/hi.json'

describe('resolveApiError', () => {
  const t = (key: keyof typeof translations.en) =>
    (hi as Record<string, string>)[key] || translations.en[key]

  it('maps a stable errorCode through i18n', () => {
    expect(resolveApiError({ errorCode: 'NOT_PDF', error: 'Only PDF files are accepted' }, t, 'resume.errorParseFailed')).toBe(
      hi['apiError.NOT_PDF'],
    )
  })

  it('falls back to English error text when no code is present', () => {
    expect(resolveApiError({ error: 'Legacy failure' }, t, 'resume.errorParseFailed')).toBe('Legacy failure')
  })

  it('falls back to the provided translation key', () => {
    expect(resolveApiError({}, t, 'apiError.REPORT_FAILED')).toBe(hi['apiError.REPORT_FAILED'])
  })

  it('maps AI_BUSY to the busy copy', () => {
    expect(resolveApiError({ errorCode: 'AI_BUSY' }, t, 'apiError.REVIEW_FAILED')).toBe(
      hi['apiError.AI_BUSY'],
    )
  })
})
