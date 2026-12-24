import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/security/safe-fetch', () => ({
  safeFetch: vi.fn(),
}))

import { safeFetch } from '@/lib/security/safe-fetch'
import {
  INTERNSHALA_MAX_BYTES,
  fetchInternshalaCandidates,
} from '../internshala'

describe('Internshala fetch size cap', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('allows pages larger than 400 KB up to the Internshala stream cap', async () => {
    expect(INTERNSHALA_MAX_BYTES).toBeGreaterThan(400_000)
    expect(INTERNSHALA_MAX_BYTES).toBe(1_500_000)

    const bigHtml = `<a id="job_title" href="/internship/detail/software-development-internship-in-coimbatore-at-acme123">Software Development</a>
      <p class="company-name">Acme Labs</p>${'x'.repeat(450_000)}`

    vi.mocked(safeFetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => bigHtml,
    } as Response)

    const rows = await fetchInternshalaCandidates(
      {
        kind: 'internship',
        field: 'software',
        location: 'Coimbatore',
        workplace: 'any',
        skills: '',
        language: 'en',
      },
      {
        raw: 'Coimbatore',
        label: 'Coimbatore, Tamil Nadu, India',
        city: 'Coimbatore',
        originalPlace: 'Coimbatore',
        admin1: 'Tamil Nadu',
        country: 'India',
        countryCode: 'IN',
        currency: 'INR',
        currencySymbol: '₹',
        source: 'user',
      },
      { fetchImpl: vi.fn() as unknown as typeof fetch },
    )

    expect(safeFetch).toHaveBeenCalled()
    expect(
      vi.mocked(safeFetch).mock.calls.every(([, options]) => options?.maxBytes === INTERNSHALA_MAX_BYTES),
    ).toBe(true)
    expect(rows.some((row) => /acme/i.test(row.company))).toBe(true)
  })

  it('logs and returns empty when safeFetch rejects as too large', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.mocked(safeFetch).mockRejectedValue(new Error('Response too large'))

    const rows = await fetchInternshalaCandidates(
      {
        kind: 'internship',
        field: 'software',
        location: 'Coimbatore',
        workplace: 'any',
        skills: '',
        language: 'en',
      },
      {
        raw: 'Coimbatore',
        label: 'Coimbatore, Tamil Nadu, India',
        city: 'Coimbatore',
        originalPlace: 'Coimbatore',
        admin1: 'Tamil Nadu',
        country: 'India',
        countryCode: 'IN',
        currency: 'INR',
        currencySymbol: '₹',
        source: 'user',
      },
      { fetchImpl: vi.fn() as unknown as typeof fetch },
    )

    expect(rows).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
