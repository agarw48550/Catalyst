import { describe, expect, it } from 'vitest'
import { applyTailorChanges, changesFromBulletRewrites } from '@/lib/resume/tailor-changes'

describe('tailor change helpers', () => {
  it('builds pending changes and applies accept/reject', () => {
    const changes = changesFromBulletRewrites([
      { before: 'Built APIs', after: 'Built TypeScript APIs', why: 'Adds stack' },
    ])
    expect(changes[0].status).toBe('pending')

    const accepted = [{ ...changes[0], status: 'accepted' as const }]
    expect(applyTailorChanges('Intro\nBuilt APIs\nEnd', accepted)).toContain('Built TypeScript APIs')

    const rejected = [{ ...changes[0], status: 'rejected' as const }]
    expect(applyTailorChanges('Intro\nBuilt APIs\nEnd', rejected)).toContain('Built APIs')
    expect(applyTailorChanges('Intro\nBuilt APIs\nEnd', changes)).toContain('Built APIs')
  })
})
