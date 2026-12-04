import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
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

describe('JobApplicationForm resume path chooser', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('starts with a choice between having and building a resume', () => {
    render(<JobApplicationForm />)

    expect(screen.getByText('How would you like to start?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I have a resume' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I want to build one' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Job Title *')).not.toBeInTheDocument()
  })

  it('lets users paste and edit resume text on the have-resume path', () => {
    render(<JobApplicationForm />)
    fireEvent.click(screen.getByRole('button', { name: 'I have a resume' }))

    const resumeText = screen.getByLabelText('Resume text *')
    fireEvent.change(resumeText, { target: { value: 'Original resume' } })
    fireEvent.change(resumeText, { target: { value: 'Edited resume' } })

    expect(resumeText).toHaveValue('Edited resume')
    expect(screen.getByText('Extracted text preview')).toBeInTheDocument()
  })

  it('extracts PDF text into the editable preview', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Extracted PDF resume' }),
    })
    global.fetch = fetchMock as typeof fetch

    render(<JobApplicationForm />)
    fireEvent.click(screen.getByRole('button', { name: 'I have a resume' }))
    const pdf = new File(['pdf'], 'resume.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Upload PDF'), { target: { files: [pdf] } })

    await waitFor(() => {
      expect(screen.getByLabelText('Resume text *')).toHaveValue('Extracted PDF resume')
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/resume/parse-pdf',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('rejects PDFs larger than 5MB before upload', async () => {
    const fetchMock = vi.fn()
    global.fetch = fetchMock as typeof fetch

    render(<JobApplicationForm />)
    fireEvent.click(screen.getByRole('button', { name: 'I have a resume' }))
    const pdf = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.pdf', {
      type: 'application/pdf',
    })
    fireEvent.change(screen.getByLabelText('Upload PDF'), { target: { files: [pdf] } })

    expect(await screen.findByText('PDF must be under 5MB.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('opens the guided builder on the build-resume path', () => {
    render(<JobApplicationForm />)
    fireEvent.click(screen.getByRole('button', { name: 'I want to build one' }))

    expect(screen.getByRole('heading', { name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByText('Step 1 of 6')).toBeInTheDocument()
    expect(screen.getByText('Example: Ananya Rao · ananya@example.com · +91 98765 43210')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Use an existing resume instead' })).toBeInTheDocument()
  })
})
