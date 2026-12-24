import { describe, expect, it } from 'vitest'
import { ensureOutreachVolume } from '../outreach-companies'
import { adultizeEvidenceText, seedToOutreachCompany, type OutreachSeed } from '../outreach-seeds'

const sampleSeed: OutreachSeed = {
  company: 'DSTA',
  companyDomain: 'dsta.gov.sg',
  fields: ['software', 'engineering'],
  whyFits: 'Hosts school students for defence technology work.',
  evidence: {
    title: 'Student attachment',
    url: 'https://www.dsta.gov.sg/careers',
    snippet:
      'DSTA provides student attachment opportunities that introduce secondary and JC students to defence technology work.',
    scope: 'high_school',
  },
  contact: { kind: 'page', value: 'https://www.dsta.gov.sg/careers' },
}

describe('adult outreach evidence copy', () => {
  it('rewrites school/JC wording for adults', () => {
    const text = adultizeEvidenceText(
      'DSTA provides student attachment opportunities that introduce secondary and JC students to defence technology work.',
    )
    expect(text).not.toMatch(/school students|secondary and JC students/i)
    expect(text).toMatch(/intern|early-career/i)
  })

  it('seed cards for adults omit school-student evidence', () => {
    const youth = seedToOutreachCompany(sampleSeed, 'software', { age: 16 })
    const adult = seedToOutreachCompany(sampleSeed, 'software', { age: 22 })
    expect(youth.evidence.snippet).toMatch(/secondary and JC students/i)
    expect(adult.evidence.snippet).not.toMatch(/school students|JC students/i)
    expect(adult.evidence.snippet).toMatch(/intern|early-career/i)
  })

  it('ensureOutreachVolume keeps adult wording when padding seeds', () => {
    const padded = ensureOutreachVolume([], 'software', 'software', 8, 'Singapore', { age: 22 })
    expect(padded.length).toBeGreaterThan(0)
    for (const card of padded) {
      expect(`${card.whyFits} ${card.evidence.snippet}`).not.toMatch(
        /school students|secondary and JC students/i,
      )
    }
  })
})
