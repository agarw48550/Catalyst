import { describe, expect, it } from 'vitest'
import {
  formatPublicCompanyName,
} from '../location-match'
import {
  formatWidenNotesEnglish,
  translateWidenNote,
  translateWidenNotes,
  type JobWidenNote,
} from '../widen-note'
import {
  filterInternshalaForSearch,
  internshalaLocationSlug,
  parseInternshalaHtml,
} from '../internshala'

describe('widen-note i18n', () => {
  it('keeps English formatter for logs / legacy clients', () => {
    const notes: JobWidenNote[] = [
      { type: 'no_jobs_state', place: 'Hosahalli', scope: 'Karnataka' },
      { type: 'internship_entry' },
    ]
    expect(formatWidenNotesEnglish(notes)).toMatch(/Hosahalli/)
    expect(formatWidenNotesEnglish(notes)).toMatch(/entry-level/i)
  })

  it('translates structured notes with template keys', () => {
    const dict: Record<string, string> = {
      'jobs.widen.no_jobs_country': 'No hay empleos cerca de {place}; roles en {scope}',
      'jobs.widen.internship_entry': 'Pocas prácticas; mostrando junior',
    }
    const t = (key: string) => dict[key] || key
    expect(
      translateWidenNote({ type: 'no_jobs_country', place: 'Coimbatore', scope: 'India' }, t)
    ).toBe('No hay empleos cerca de Coimbatore; roles en India')
    expect(translateWidenNotes([{ type: 'internship_entry' }], t)).toMatch(/Pocas prácticas/)
  })
})

describe('formatPublicCompanyName', () => {
  it('title-cases shouting Singapore employers and strips PTE. LTD.', () => {
    expect(formatPublicCompanyName('NTT SINGAPORE PTE. LTD.')).toBe('NTT Singapore')
    expect(formatPublicCompanyName('DBS BANK LTD.')).toMatch(/Dbs Bank|DBS Bank/i)
    expect(formatPublicCompanyName('Freshworks')).toBe('Freshworks')
  })
})

describe('parseInternshalaHtml', () => {
  it('extracts internship cards with company and path', () => {
    const html = `
      <a id="job_title" href="/internship/detail/software-development-internship-in-coimbatore-at-acme123">Software Development</a>
      <p class="company-name">Acme Labs</p>
      <a id="job_title" href="/internship/detail/work-from-home-software-development-internship-at-remote99">Software Development</a>
      <p class="company-name">Remote Co</p>
      <a id="job_title" href="/internship/detail/software-development-internship-in-bangalore-at-metro1">Software Development</a>
      <p class="company-name">Metro Co</p>
    `
    const rows = parseInternshalaHtml(html, { kind: 'internship' })
    expect(rows.length).toBeGreaterThanOrEqual(2)
    expect(rows[0]?.company).toMatch(/Acme/i)
    expect(rows[0]?.url).toContain('internshala.com/internship/detail/')
    expect(rows.some((row) => row.verifiedRemote)).toBe(true)
    expect(internshalaLocationSlug(rows[0]!.url)).toBe('coimbatore')
  })

  it('keeps Coimbatore/TN cards and drops leaked Bengaluru internships', () => {
    const rows = parseInternshalaHtml(
      `
      <a id="job_title" href="/internship/detail/software-development-internship-in-coimbatore-at-acme123">Software Development</a>
      <p class="company-name">Acme Labs</p>
      <a id="job_title" href="/internship/detail/software-development-internship-in-chennai-at-fresh1">Software Development</a>
      <p class="company-name">Freshworks</p>
      <a id="job_title" href="/internship/detail/software-development-internship-in-bangalore-at-metro1">Software Development</a>
      <p class="company-name">Metro Co</p>
    `,
      { kind: 'internship' }
    )
    const kept = filterInternshalaForSearch(rows, {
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
    })
    expect(kept.some((row) => /coimbatore/i.test(row.location))).toBe(true)
    expect(kept.some((row) => /chennai/i.test(row.location))).toBe(true)
    expect(kept.some((row) => /bangalore|bengaluru/i.test(row.location))).toBe(false)
  })
})
