import { describe, expect, it } from 'vitest'
import { buildFollowUpTemplate } from '../follow-up-draft'

describe('buildFollowUpTemplate', () => {
  it('keeps under-18 outreach tone without inventing facts', () => {
    const draft = buildFollowUpTemplate({
      company: 'Acme',
      firstName: 'Riya',
      age: 16,
      kind: 'outreach',
    })
    expect(draft.subject).toMatch(/school attachment/i)
    expect(draft.body).toContain('Riya')
    expect(draft.body).not.toMatch(/GPA|award|referred/i)
  })

  it('builds a job application follow-up', () => {
    const draft = buildFollowUpTemplate({
      company: 'Freshworks',
      firstName: 'Aanya',
      age: 22,
      kind: 'job',
      jobTitle: 'Software Intern',
    })
    expect(draft.subject).toContain('Software Intern')
    expect(draft.body).toContain('Freshworks')
  })
})
