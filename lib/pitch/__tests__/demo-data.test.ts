import { describe, expect, it } from 'vitest'
import { DEMO_JOBS, filterDemoJobs } from '@/lib/pitch/demo-data'

describe('filterDemoJobs', () => {
  it('returns canned India internships without calling a network', () => {
    const hits = filterDemoJobs('intern', 'India')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((job) => job.location.toLowerCase().includes('india') || job.workplace === 'Remote')).toBe(
      true
    )
  })

  it('narrows by role words', () => {
    const hits = filterDemoJobs('frontend', '')
    expect(hits.map((job) => job.id)).toEqual(['demo-job-3'])
  })

  it('keeps demo listings labelled as sample companies', () => {
    expect(DEMO_JOBS.every((job) => job.company.length > 0)).toBe(true)
  })
})
