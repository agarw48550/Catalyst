import { describe, expect, it } from 'vitest'
import { classifyJobCategory, selectJobSources } from '../source-router'
import type { JobPoll } from '../poll'

const emptyKeys = {
  adzunaAppId: '',
  adzunaApiKey: '',
  joobleApiKey: '',
  joobleApiKeys: {},
  reedApiKey: '',
  findworkApiKey: '',
  usajobsApiKey: '',
  usajobsUserAgent: '',
  careerjetApiKey: '',
  jobs2careersId: '',
  jobs2careersPass: '',
}

function poll(partial: Partial<JobPoll> & Pick<JobPoll, 'field' | 'location'>): JobPoll {
  return {
    kind: 'job',
    workplace: 'any',
    skills: '',
    language: 'en',
    ...partial,
  }
}

describe('classifyJobCategory', () => {
  it('routes software, marketing, and government fields', () => {
    expect(classifyJobCategory('software engineering')).toBe('tech')
    expect(classifyJobCategory('marketing')).toBe('marketing')
    expect(classifyJobCategory('government policy')).toBe('government')
    expect(classifyJobCategory('machine learning')).toBe('ai')
  })
})

describe('selectJobSources', () => {
  it('sends a Singapore software internship to tech and remote boards, not UK or US boards', () => {
    const sources = selectJobSources({
      poll: poll({
        kind: 'internship',
        field: 'software engineering',
        location: 'Singapore',
      }),
      location: { countryCode: 'SG', city: 'Singapore', label: 'Singapore', country: 'Singapore' },
      env: emptyKeys,
    })
    expect(sources).toEqual(expect.arrayContaining(['remotive', 'himalayas', 'remoteok', 'aijobs']))
    expect(sources).not.toContain('reed')
    expect(sources).not.toContain('devitjobs')
    expect(sources).not.toContain('usajobs')
    expect(sources).not.toContain('findwork')
    expect(sources).not.toContain('adzuna')
  })

  it('sends a London marketing job to Reed when the key exists, and skips tech-only boards', () => {
    const sources = selectJobSources({
      poll: poll({ field: 'marketing', location: 'London' }),
      location: { countryCode: 'GB', city: 'London', label: 'London', country: 'United Kingdom' },
      env: { ...emptyKeys, reedApiKey: 'reed-test' },
    })
    expect(sources).toContain('reed')
    expect(sources).toContain('arbeitnow')
    expect(sources).not.toContain('devitjobs')
    expect(sources).not.toContain('findwork')
    expect(sources).not.toContain('usajobs')
  })

  it('skips keyed boards cleanly when keys are missing', () => {
    const sources = selectJobSources({
      poll: poll({ field: 'marketing', location: 'London' }),
      location: { countryCode: 'GB', city: 'London', label: 'London', country: 'United Kingdom' },
      env: emptyKeys,
    })
    expect(sources).not.toContain('reed')
    expect(sources).not.toContain('adzuna')
    expect(sources).not.toContain('jooble')
    expect(sources).not.toContain('careerjet')
  })

  it('routes US government searches to USAJOBS only when both credentials exist', () => {
    const without = selectJobSources({
      poll: poll({ field: 'government policy', location: 'Washington' }),
      location: { countryCode: 'US', city: 'Washington', label: 'Washington', country: 'United States' },
      env: emptyKeys,
    })
    expect(without).not.toContain('usajobs')

    const withKeys = selectJobSources({
      poll: poll({ field: 'government policy', location: 'Washington' }),
      location: { countryCode: 'US', city: 'Washington', label: 'Washington', country: 'United States' },
      env: { ...emptyKeys, usajobsApiKey: 'key', usajobsUserAgent: 'dev@example.com' },
    })
    expect(withKeys).toContain('usajobs')
  })
})
