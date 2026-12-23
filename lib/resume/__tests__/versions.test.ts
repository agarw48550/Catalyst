import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearResumeDraft,
  listResumeVersions,
  loadResumeDraft,
  persistResumeDraft,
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
})
