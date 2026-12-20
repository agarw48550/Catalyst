import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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

vi.mock('@/components/resume-tailor-panel', () => ({
  ResumeTailorPanel: ({ initialResumeText }: { initialResumeText: string }) => <div>Tailor {initialResumeText}</div>,
}))

vi.mock('@/components/resume-builder-wizard', () => ({
  ResumeBuilderWizard: () => <div>Builder</div>,
}))

import { JobResumeStep } from '@/components/job-resume-step'

describe('JobResumeStep', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('lets the user reuse a previously saved resume', async () => {
    const onResumeSaved = vi.fn()
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === '/api/jobs/resume') {
        return { ok: true, json: async () => ({ resumeText: 'Saved resume text' }) } as Response
      }
      if (url === '/api/applications/job-1' && init?.method === 'PATCH') {
        return { ok: true, json: async () => ({ application: { resume_text: 'Saved resume text' } }) } as Response
      }
      return { ok: false, json: async () => ({}) } as Response
    }) as typeof fetch

    render(
      <JobResumeStep
        applicationId="job-1"
        initialResumeText=""
        jobTitle="Product intern"
        company="Paperfold"
        language="en"
        onResumeSaved={onResumeSaved}
      />,
    )

    const reuse = await screen.findByRole('button', { name: 'Use a resume I already saved' })
    fireEvent.click(reuse)

    await waitFor(() => {
      expect(onResumeSaved).toHaveBeenCalledWith('Saved resume text')
      expect(screen.getByText('Tailor Saved resume text')).toBeInTheDocument()
    })
  })
})
