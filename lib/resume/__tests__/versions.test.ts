import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearResumeDraft,
  clearResumeReview,
  clearTailorSession,
  listResumeVersions,
  loadResumeDraft,
  loadResumeReview,
  loadTailorSession,
  persistResumeDraft,
  persistResumeReview,
  persistTailorSession,
  pushResumeVersion,
} from '@/lib/resume/versions'

describe('resume versions storage', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('pushes unique versions and restores drafts', () => {
    const first = pushResumeVersion('app-1', 'Version A', 'saved')
    expect(first).toHaveLength(1)
    expect(listResumeVersions('app-1')[0].text).toBe('Version A')

    pushResumeVersion('app-1', 'Version B', 'tailored')
    expect(listResumeVersions('app-1')).toHaveLength(2)

    // Duplicate of head is ignored.
    pushResumeVersion('app-1', 'Version B', 'again')
    expect(listResumeVersions('app-1')).toHaveLength(2)

    persistResumeDraft('app-1', 'draft text')
    expect(loadResumeDraft('app-1')).toBe('draft text')
    clearResumeDraft('app-1')
    expect(loadResumeDraft('app-1')).toBeNull()
  })

  it('persists the last review per application', () => {
    persistResumeReview('app-1', { summary: 'Looks clear', lookNotes: ['Spacing'] })
    expect(loadResumeReview('app-1')).toEqual({ summary: 'Looks clear', lookNotes: ['Spacing'] })
    expect(loadResumeReview('app-2')).toBeNull()
    clearResumeReview('app-1')
    expect(loadResumeReview('app-1')).toBeNull()
  })

  it('persists pending tailor session and card choices', () => {
    persistTailorSession('app-1', {
      jobId: '11111111-1111-4111-8111-111111111111',
      sourceResumeText: 'Original',
      result: { atsScore: 80 },
      changes: [{ id: 'c1', before: 'a', after: 'b', why: 'w', status: 'pending' }],
      tailoredDraft: 'Draft',
      savedAt: '2026-12-25T00:00:00.000Z',
    })
    expect(loadTailorSession('app-1')).toMatchObject({
      tailoredDraft: 'Draft',
      result: { atsScore: 80 },
    })
    clearTailorSession('app-1')
    expect(loadTailorSession('app-1')).toBeNull()
  })
})
