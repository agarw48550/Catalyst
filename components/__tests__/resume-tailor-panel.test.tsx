import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/i18n/context', async () => {
  const actual = await vi.importActual<typeof import('@/lib/i18n/context')>('@/lib/i18n/context')
  const { translations } = await import('@/lib/i18n/translations')
  return {
    ...actual,
    useLanguage: () => ({
      lang: 'en',
      t: (key: string) => (translations.en as Record<string, string>)[key] || key,
    }),
  }
})

import { ResumeTailorPanel } from '@/components/resume-tailor-panel'

const reviewResult = {
  offTopic: false,
  summary: 'Clear student resume with a few gaps.',
  lookNotes: ['Add more space between sections'],
  lengthNotes: ['Aim for one page'],
  wordingNotes: ['Start bullets with verbs'],
  missingFromJob: ['GraphQL'],
  priorityFixes: [
    { priority: 1, title: 'Add measurable outcomes', detail: 'Quantify the supported project results.' },
  ],
  suggestions: ['Use one column'],
  metrics: { pageCount: 2, wordCount: 620, tooLong: true, lengthNote: 'This resume is 2 pages.' },
}

const checkerResult = {
  offTopic: false,
  tailoredResume: 'TAILORED RESUME',
  atsScore: 82,
  scoreBreakdown: {
    keywords: 76,
    impact: 81,
    structure: 90,
    relevance: 84,
  },
  matchedSkills: ['React', 'TypeScript'],
  missingSkills: ['GraphQL'],
  priorityFixes: [
    { priority: 1, title: 'Add measurable outcomes', detail: 'Quantify the supported project results.' },
  ],
  bulletRewrites: [
    {
      before: 'Built a customer dashboard',
      after: 'Built a React dashboard used by 12 customer teams',
      why: 'Adds supported scope and a stronger action.',
    },
  ],
  suggestions: [],
  summary: 'Strong structure with a few high-impact opportunities.',
}

describe('ResumeTailorPanel', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/resume/tailor/latest')) {
        return { ok: true, status: 204, json: async () => ({}) } as Response
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows first-run guidance before a result exists', () => {
    render(
      <ResumeTailorPanel
        applicationId="app-1"
        initialResumeText="Existing resume"
        jobTitle="Frontend Engineer"
        company="Catalyst"
      />,
    )

    expect(screen.getByText('Before you start')).toBeInTheDocument()
  })

  it('restores the latest completed tailor job from the server when localStorage is empty', async () => {
    const resumeText = `Priya Shah
priya@example.com
Experience
Built a customer dashboard
Education
B.Tech Computer Science
Skills
React, TypeScript`
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/resume/tailor/latest')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            jobId: '11111111-1111-1111-1111-111111111111',
            status: 'complete',
            sourceResumeText: resumeText,
            result: checkerResult,
          }),
        } as Response
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response
    })

    render(
      <ResumeTailorPanel
        applicationId="11111111-1111-1111-1111-111111111111"
        initialResumeText={resumeText}
        jobTitle="Frontend Engineer"
        company="Catalyst"
      />,
    )

    await waitFor(() => expect(screen.getByLabelText(/editable|draft/i)).toBeInTheDocument())
    const draft = screen.getByLabelText(/editable|draft/i) as HTMLTextAreaElement
    expect(draft.value).toContain('Built a customer dashboard')
    expect(draft.value).not.toContain('TAILORED RESUME')
  })

  it('reviews first, then offers resubmit or a consent-gated rewrite', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/resume/review')) {
        return { ok: true, json: async () => reviewResult } as Response
      }
      if (url.includes('/api/resume/tailor/latest')) {
        return { ok: true, status: 204, json: async () => ({}) } as Response
      }
      if (url.includes('/api/resume/tailor')) {
        return { ok: true, json: async () => checkerResult } as Response
      }
      return { ok: true, json: async () => ({}) } as Response
    })

    render(
      <ResumeTailorPanel
        applicationId="app-review"
        initialResumeText={`Priya Shah
priya@example.com
Experience
Built a customer dashboard
Education
B.Tech Computer Science
Skills
React, TypeScript`}
        jobTitle="Frontend Engineer"
        company="Catalyst"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Review my resume' }))

    await waitFor(() => expect(screen.getByText('How to improve this resume')).toBeInTheDocument())
    expect(screen.getByText(/2 pages/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: "I'll work on it and resubmit" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I want the AI to improve it' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Improve my resume' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'I want the AI to improve it' }))
    const improve = screen.getByRole('button', { name: 'Improve my resume' })
    expect(improve).toBeDisabled()

    fireEvent.click(screen.getByRole('checkbox'))
    expect(improve).not.toBeDisabled()
    fireEvent.click(improve)

    await waitFor(() => expect(screen.getByLabelText(/editable|draft/i)).toBeInTheDocument())
    const draft = screen.getByLabelText(/editable|draft/i) as HTMLTextAreaElement
    expect(draft.value).toContain('Built a customer dashboard')
    expect(draft.value).not.toContain('12 customer teams')
    for (const button of screen.getAllByRole('button', { name: 'Accept' })) {
      fireEvent.click(button)
    }
    await waitFor(() => expect(draft.value).toContain('Built a React dashboard used by 12 customer teams'))
    expect(fetchMock).toHaveBeenCalledWith('/api/resume/tailor', expect.objectContaining({
      method: 'POST',
    }))
  })

  it('labels the previous tailored resume when a later tailor fails', async () => {
    const resumeText = `Priya Shah
priya@example.com
Experience
Built a customer dashboard
Education
B.Tech Computer Science
Skills
React, TypeScript`

    let tailorCalls = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/resume/tailor/latest')) {
        return { ok: true, status: 204, json: async () => ({}) } as Response
      }
      if (url.includes('/api/resume/review')) {
        return { ok: true, json: async () => reviewResult } as Response
      }
      if (url.includes('/api/resume/tailor')) {
        tailorCalls += 1
        if (tailorCalls === 1) {
          return { ok: true, json: async () => checkerResult } as Response
        }
        return {
          ok: false,
          status: 503,
          json: async () => ({ errorCode: 'AI_BUSY', error: 'AI is busy, try again later.' }),
        } as Response
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response
    })

    render(
      <ResumeTailorPanel
        applicationId="app-stale"
        initialResumeText={resumeText}
        jobTitle="Frontend Engineer"
        company="Catalyst"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Review my resume' }))
    await waitFor(() => expect(screen.getByText('How to improve this resume')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'I want the AI to improve it' }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Improve my resume' }))
    await waitFor(() => expect(screen.getByLabelText(/editable|draft/i)).toBeInTheDocument())
    expect(screen.queryByText('Previous result')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Improve my resume' }))
    await waitFor(() => expect(screen.getByText(/AI is busy/i)).toBeInTheDocument())
    expect(screen.getByText('Previous result')).toBeInTheDocument()
    expect(screen.getByText('Tailored Resume').closest('[data-stale-tailor="true"]')).toBeTruthy()
    expect(screen.getByLabelText(/editable|draft/i)).toBeInTheDocument()
  })
})
