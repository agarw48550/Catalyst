import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearMatchResultCache,
  matchResultCacheKey,
  readMatchResultCache,
  stabilizeMatchResults,
  writeMatchResultCache,
} from '../match-result-cache'
import type { JobMatchItem } from '../match-schema'

function match(partial: Partial<JobMatchItem> & { url: string; title: string; company: string }): JobMatchItem {
  return {
    location: 'Singapore',
    jobType: 'full_time',
    source: 'web',
    details: 'Build software in Singapore.',
    whySuggested: 'Matches your search.',
    steps: ['Open the listing link.'],
    ...partial,
  }
}

describe('match result cache', () => {
  beforeEach(() => {
    clearMatchResultCache()
  })

  it('pads a thin live set with cached reputable employers', () => {
    const key = matchResultCacheKey({
      kind: 'job',
      field: 'software engineering',
      location: 'Singapore',
      workplace: 'any',
    })
    writeMatchResultCache(key, [
      match({ url: 'https://jobs.lever.co/grab/1', title: 'Software Engineer', company: 'Grab' }),
      match({ url: 'https://jobs.lever.co/hcltech/1', title: 'Software Engineer', company: 'HCLTech' }),
      match({ url: 'https://jobs.lever.co/telus/1', title: 'Software Engineer', company: 'TELUS' }),
      match({ url: 'https://jobs.lever.co/shopee/1', title: 'Backend Engineer', company: 'Shopee' }),
      match({ url: 'https://jobs.lever.co/sea/1', title: 'Platform Engineer', company: 'Sea' }),
      match({ url: 'https://jobs.lever.co/govtech/1', title: 'Full Stack Developer', company: 'GovTech' }),
      match({ url: 'https://jobs.lever.co/dbs/1', title: 'Junior Software Engineer', company: 'DBS' }),
      match({ url: 'https://jobs.lever.co/carousell/1', title: 'Frontend Developer', company: 'Carousell' }),
    ])

    const live = [
      match({ url: 'https://jobs.example/snaphunt', title: 'Software Engineer', company: 'Snaphunt' }),
      match({ url: 'https://jobs.example/yipit', title: 'Software Engineer', company: 'Yipitdata' }),
      match({ url: 'https://jobs.lever.co/manulife/1', title: 'Software Engineer', company: 'Manulife' }),
    ]
    const cached = readMatchResultCache(key)
    const stabilized = stabilizeMatchResults(live, cached, { target: 8, cap: 10, minQuality: 6 })
    expect(stabilized.length).toBeGreaterThanOrEqual(8)
    expect(stabilized.map((item) => item.company)).toEqual(
      expect.arrayContaining(['Grab', 'HCLTech', 'TELUS', 'Manulife'])
    )
    expect(stabilized.map((item) => item.company)).not.toEqual(expect.arrayContaining(['Snaphunt']))
  })

  it('seeds an internship cache from 5 cards so the next thin run can pad to 6', () => {
    const key = matchResultCacheKey({
      kind: 'internship',
      field: 'software engineering',
      location: 'Singapore',
      workplace: 'any',
    })
    writeMatchResultCache(key, [
      match({ url: 'https://jobs.lever.co/csit/1', title: 'Software Engineer Intern', company: 'CSIT' }),
      match({ url: 'https://jobs.lever.co/grab/1', title: 'Software Engineer Intern', company: 'Grab' }),
      match({ url: 'https://jobs.lever.co/govtech/1', title: 'Software Engineer Intern', company: 'GovTech' }),
      match({ url: 'https://boards.greenhouse.io/sea/jobs/1', title: 'Backend Intern', company: 'Sea' }),
      match({
        url: 'https://job-boards.greenhouse.io/embed/job_app?for=squarepointcapital&token=1',
        title: 'Software Intern',
        company: 'Squarepoint Capital',
      }),
      match({ url: 'https://jobs.lever.co/dbs/1', title: 'Technology Intern', company: 'DBS' }),
    ])
    // 5 was enough to seed; a sixth preferred employer lets stabilize hit the floor.
    const cached = readMatchResultCache(key)
    expect(cached?.length).toBeGreaterThanOrEqual(5)

    const live = [
      match({ url: 'https://jobs.lever.co/csit/1', title: 'Software Engineer Intern', company: 'CSIT' }),
      match({ url: 'https://jobs.lever.co/grab/1', title: 'Software Engineer Intern', company: 'Grab' }),
      match({ url: 'https://jobs.example/snaphunt', title: 'Intern', company: 'Snaphunt' }),
    ]
    const stabilized = stabilizeMatchResults(live, cached, { target: 6, cap: 10, minQuality: 6 })
    expect(stabilized.length).toBeGreaterThanOrEqual(6)
    expect(stabilized.map((item) => item.company)).toEqual(
      expect.arrayContaining(['CSIT', 'Grab', 'GovTech'])
    )
  })
})
