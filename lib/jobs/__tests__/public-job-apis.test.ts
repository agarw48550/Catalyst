import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearJobSourceCache } from '../source-cache'
import {
  fetchAiDevJobsCandidates,
  fetchAiJobsCandidates,
  fetchCareerjetCandidates,
  fetchDevitjobsCandidates,
  fetchFindworkCandidates,
  fetchJobs2CareersCandidates,
  fetchReedCandidates,
  fetchRemoteOkCandidates,
  fetchRoutedPublicApiCandidates,
  fetchUsaJobsCandidates,
} from '../public-job-apis'
import type { JobPoll } from '../poll'
import type { ResolvedLocation } from '../location-context'

const fixtures = path.join(__dirname, 'fixtures')

function readFixture(name: string): string {
  return readFileSync(path.join(fixtures, name), 'utf8')
}

function jsonResponse(name: string): Response {
  return new Response(readFixture(name), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

const internPoll: JobPoll = {
  kind: 'internship',
  field: 'software engineering',
  location: 'Singapore',
  workplace: 'any',
  skills: '',
  language: 'en',
}

const marketingPoll: JobPoll = {
  kind: 'job',
  field: 'marketing',
  location: 'London',
  workplace: 'any',
  skills: '',
  language: 'en',
}

const singapore: ResolvedLocation = {
  raw: 'Singapore',
  label: 'Singapore',
  city: 'Singapore',
  country: 'Singapore',
  countryCode: 'SG',
  currency: 'SGD',
  currencySymbol: 'S$',
  source: 'user',
}

const london: ResolvedLocation = {
  raw: 'London',
  label: 'London',
  city: 'London',
  country: 'United Kingdom',
  countryCode: 'GB',
  currency: 'GBP',
  currencySymbol: '£',
  source: 'user',
}

const washington: ResolvedLocation = {
  raw: 'Washington',
  label: 'Washington',
  city: 'Washington',
  country: 'United States',
  countryCode: 'US',
  currency: 'USD',
  currencySymbol: '$',
  source: 'user',
}

describe('public job API fixtures', () => {
  beforeEach(() => {
    clearJobSourceCache()
  })

  it('normalises Remote OK jobs and skips the legal notice row', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse('remoteok.json'))
    const jobs = await fetchRemoteOkCandidates(internPoll, { fetchImpl })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(jobs).toHaveLength(1)
    expect(jobs[0]).toMatchObject({
      title: 'Software Engineer Intern',
      company: 'SkyCell AG',
      source: 'remoteok',
      verifiedRemote: true,
    })
    expect(jobs[0].description).not.toMatch(/</)
  })

  it('reuses the Remote OK cache instead of calling the feed twice', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse('remoteok.json'))
    await fetchRemoteOkCandidates(internPoll, { fetchImpl, now: 1_000 })
    await fetchRemoteOkCandidates(internPoll, { fetchImpl, now: 2_000 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('keeps Singapore AI listings for a software internship search', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse('aijobs-singapore.json'))
    const jobs = await fetchAiJobsCandidates(internPoll, singapore, { fetchImpl })
    expect(jobs.map((job) => job.company)).toEqual(['HeyGen'])
    expect(jobs[0].location).toBe('Singapore')
  })

  it('filters DevITjobs UK feed down to London software titles', async () => {
    const fetchImpl = vi.fn(async () => new Response(readFixture('devitjobs.xml'), { status: 200 }))
    const jobs = await fetchDevitjobsCandidates(
      { ...internPoll, kind: 'job', location: 'London' },
      london,
      { fetchImpl }
    )
    expect(jobs.map((job) => job.company)).toEqual(['Thames Soft'])
    expect(jobs[0].source).toBe('devitjobs')
  })

  it('skips Reed, Findwork, USAJOBS, Careerjet, and Jobs2Careers when keys are missing', async () => {
    const fetchImpl = vi.fn()
    const env = {
      reedApiKey: '',
      findworkApiKey: '',
      usajobsApiKey: '',
      usajobsUserAgent: '',
      careerjetApiKey: '',
      jobs2careersId: '',
      jobs2careersPass: '',
    }
    await expect(fetchReedCandidates(marketingPoll, london, { fetchImpl, env })).resolves.toEqual([])
    await expect(fetchFindworkCandidates(internPoll, singapore, { fetchImpl, env })).resolves.toEqual([])
    await expect(fetchUsaJobsCandidates(marketingPoll, washington, { fetchImpl, env })).resolves.toEqual([])
    await expect(fetchCareerjetCandidates(marketingPoll, london, { fetchImpl, env })).resolves.toEqual([])
    await expect(fetchJobs2CareersCandidates(marketingPoll, washington, { fetchImpl, env })).resolves.toEqual([])
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('maps keyed Reed, Findwork, USAJOBS, Careerjet, and Jobs2Careers fixtures', async () => {
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const href = String(input)
      if (href.includes('reed.co.uk')) return jsonResponse('reed-london-marketing.json')
      if (href.includes('findwork.dev')) return jsonResponse('findwork.json')
      if (href.includes('usajobs.gov')) return jsonResponse('usajobs.json')
      if (href.includes('careerjet')) return jsonResponse('careerjet.json')
      if (href.includes('jobs2careers')) return jsonResponse('jobs2careers.json')
      if (href.includes('aidevboard')) return jsonResponse('aidevjobs.json')
      return new Response('missing', { status: 404 })
    })

    const reed = await fetchReedCandidates(marketingPoll, london, {
      fetchImpl,
      env: { reedApiKey: 'reed-test' },
    })
    expect(reed.map((job) => job.title)).toEqual(['Marketing Executive', 'Senior Marketing Director'])

    const findwork = await fetchFindworkCandidates(internPoll, singapore, {
      fetchImpl,
      env: { findworkApiKey: 'fw-test' },
    })
    expect(findwork[0]?.company).toBe('Findwork Labs')

    const usa = await fetchUsaJobsCandidates(
      { ...marketingPoll, field: 'government software', location: 'Washington' },
      washington,
      { fetchImpl, env: { usajobsApiKey: 'usa-test', usajobsUserAgent: 'dev@example.com' } }
    )
    expect(usa[0]?.company).toMatch(/General Services Administration/)

    const careerjet = await fetchCareerjetCandidates(marketingPoll, london, {
      fetchImpl,
      env: { careerjetApiKey: 'cj-test' },
    })
    expect(careerjet[0]?.source).toBe('careerjet')

    const j2c = await fetchJobs2CareersCandidates(
      { ...marketingPoll, field: 'IT specialist', location: 'Washington' },
      washington,
      { fetchImpl, env: { jobs2careersId: '12', jobs2careersPass: 'pw' } }
    )
    expect(j2c[0]?.location).toBe('Washington, DC')

    const aidev = await fetchAiDevJobsCandidates(
      { ...internPoll, field: 'machine learning' },
      singapore,
      { fetchImpl }
    )
    expect(aidev[0]?.title).toMatch(/Machine Learning Intern/)
  })

  it('does not call Reed or DevITjobs for a Singapore software search', async () => {
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const href = String(input)
      if (href.includes('remoteok.com')) return jsonResponse('remoteok.json')
      if (href.includes('artificialintelligencejobs.co')) return jsonResponse('aijobs-singapore.json')
      if (href.includes('reed.co.uk') || href.includes('devitjobs.uk') || href.includes('usajobs.gov')) {
        throw new Error(`unexpected source ${href}`)
      }
      return new Response('{}', { status: 200 })
    })
    const jobs = await fetchRoutedPublicApiCandidates(internPoll, singapore, {
      fetchImpl,
      env: {
        adzunaAppId: '',
        adzunaApiKey: '',
        joobleApiKey: '',
        reedApiKey: 'should-not-run',
        findworkApiKey: '',
        usajobsApiKey: '',
        usajobsUserAgent: '',
        careerjetApiKey: '',
        jobs2careersId: '',
        jobs2careersPass: '',
      },
    })
    expect(jobs.some((job) => job.source === 'remoteok' || job.source === 'aijobs')).toBe(true)
    expect(fetchImpl.mock.calls.some((call) => String(call[0]).includes('reed.co.uk'))).toBe(false)
    expect(fetchImpl.mock.calls.some((call) => String(call[0]).includes('devitjobs.uk'))).toBe(false)
  })
})
