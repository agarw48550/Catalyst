import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/i18n/context', async () => {
  const { translations } = await import('@/lib/i18n/translations')
  return {
    useLanguage: () => ({
      lang: 'en',
      t: (key: string) => (translations.en as Record<string, string>)[key] || key,
    }),
  }
})

import { JobResumeStep } from '@/components/job-resume-step'

describe('JobResumeStep upload', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/jobs/resume')) {
        return { ok: true, json: async () => ({}) } as Response
      }
      if (url.includes('/api/resume/parse-pdf')) {
        return {
          ok: false,
          json: async () => ({ errorCode: 'PDF_EXTRACT_FAILED', error: 'Could not extract text from this PDF.' }),
        } as Response
      }
      return { ok: true, json: async () => ({}) } as Response
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('rejects a non-resume file and shows a parse error for a failed PDF read', async () => {
    render(
      <JobResumeStep
        applicationId="app-1"
        initialResumeText=""
        jobTitle="Intern"
        company="Catalyst"
        language="en"
        onResumeSaved={() => undefined}
        resumeOnly
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /I have a resume/i }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(input).toBeTruthy()

    const bad = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [bad] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/PDF or Word/i)

    const pdf = new File(['%PDF-1.4'], 'resume.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [pdf] } })
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/extract|parse|PDF/i)
    })
  })
})
