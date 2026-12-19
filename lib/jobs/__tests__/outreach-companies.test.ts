import { describe, expect, it } from 'vitest'
import {
  extractPublicContact,
  isFabricatedOrPersonalEmail,
} from '../outreach-companies'

describe('outreach contact safety', () => {
  it('keeps public careers emails and rejects personal inboxes', () => {
    expect(isFabricatedOrPersonalEmail('careers@acme.com')).toBe(false)
    expect(isFabricatedOrPersonalEmail('hr@example.com')).toBe(true)
    expect(isFabricatedOrPersonalEmail('jane.doe@gmail.com')).toBe(true)
    expect(isFabricatedOrPersonalEmail('internships@gov.sg')).toBe(false)
  })

  it('extracts a public email or contact page — never invents one', () => {
    expect(
      extractPublicContact(
        'Email careers@designco.sg for work attachment enquiries. Also see https://designco.sg/contact'
      )
    ).toEqual({ kind: 'email', value: 'careers@designco.sg' })

    expect(
      extractPublicContact('Write to alex@gmail.com about shadowing', 'https://firm.sg/careers')
    ).toEqual({ kind: 'page', value: 'https://firm.sg/careers' })

    expect(extractPublicContact('No contact listed', 'https://firm.sg/high-school-internship')).toEqual({
      kind: 'page',
      value: 'https://firm.sg/high-school-internship',
    })
  })

  it('requires evidence URLs to be present on outreach cards (contract)', () => {
    const card = {
      company: 'DesignCo',
      whyFits: 'Runs school holiday design attachments.',
      evidence: {
        title: 'Work attachment page',
        url: 'https://designco.sg/students',
        snippet: 'We host secondary school work attachments each June.',
      },
      contact: { kind: 'page' as const, value: 'https://designco.sg/contact' },
      interests: 'design',
    }
    expect(card.evidence.url).toMatch(/^https?:\/\//)
    expect(isFabricatedOrPersonalEmail(card.contact.value)).toBe(false)
  })
})
