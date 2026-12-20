import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const push = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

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

import { JobApplicationForm } from '@/components/job-application-form'

describe('JobApplicationForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    push.mockReset()
  })

  it('asks job questions without requiring a resume', () => {
    render(<JobApplicationForm />)

    expect(screen.getByText('Add a job or internship')).toBeInTheDocument()
    expect(screen.getByLabelText('Job Title *')).toBeInTheDocument()
    expect(screen.getByLabelText('Company *')).toBeInTheDocument()
    expect(screen.getByLabelText('Job Description *')).toBeInTheDocument()
    expect(screen.queryByLabelText('Resume text *')).not.toBeInTheDocument()
  })

  it('saves the job and opens the resume step', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ application: { id: 'job-1' } }),
    })
    global.fetch = fetchMock as typeof fetch

    render(<JobApplicationForm />)
    fireEvent.change(screen.getByLabelText('Job Title *'), { target: { value: 'Product intern' } })
    fireEvent.change(screen.getByLabelText('Company *'), { target: { value: 'Paperfold' } })
    fireEvent.change(screen.getByLabelText('Job Description *'), { target: { value: 'Help design the student app.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save this job' }))

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/applications/job-1')
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/applications',
      expect.objectContaining({ method: 'POST' }),
    )
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.resumeText).toBe('')
    expect(body.listingKind).toBe('internship')
  })

  it('shows a calm DATA_UNAVAILABLE notice without an Error: prefix', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        errorCode: 'DATA_UNAVAILABLE',
        error: 'Saved jobs, resumes, and interviews are temporarily unavailable. Please try again later.',
      }),
    }) as typeof fetch

    render(<JobApplicationForm />)
    fireEvent.change(screen.getByLabelText('Job Title *'), { target: { value: 'Product intern' } })
    fireEvent.change(screen.getByLabelText('Company *'), { target: { value: 'Paperfold' } })
    fireEvent.change(screen.getByLabelText('Job Description *'), { target: { value: 'Help design the student app.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save this job' }))

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent(/paused in this preview|temporarily unavailable|cloud storage/i)
    expect(notice.textContent).not.toMatch(/^Error:/)
    expect(notice.className).toMatch(/notice/)
  })
})
