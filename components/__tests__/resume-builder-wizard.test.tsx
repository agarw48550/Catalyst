import { fireEvent, render, screen } from '@testing-library/react'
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

import { ResumeBuilderWizard } from '@/components/resume-builder-wizard'

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('ResumeBuilderWizard', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('does not advance when the contact email is invalid', () => {
    render(<ResumeBuilderWizard onComplete={vi.fn()} onUseExisting={vi.fn()} />)

    fill('Full name', 'Ananya Rao')
    fill('Email', 'not-an-email')
    fill('Phone', '+91 98765 43210')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Contact' })).toBeInTheDocument()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toMatch(/Enter a valid email|Fix the highlighted field/)
  })

  it('does not advance when phone omits a country code', () => {
    render(<ResumeBuilderWizard onComplete={vi.fn()} onUseExisting={vi.fn()} />)

    fill('Full name', 'Ananya Rao')
    fill('Email', 'ananya@example.com')
    fill('Phone', '98765 43210')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Include a country code')
  })

  it('names and highlights incomplete experience fields', () => {
    render(<ResumeBuilderWizard onComplete={vi.fn()} onUseExisting={vi.fn()} userAge={22} />)

    fill('Full name', 'Ananya Rao')
    fill('Email', 'ananya@example.com')
    fill('Phone', '+91 98765 43210')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fill('Professional summary', 'Recent graduate interested in product design internships.')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    fill('Job title', 'Intern')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('alert').textContent).toMatch(
      /Fix (Company|Job title|Start date|End date|Highlights)/i,
    )
    expect(document.querySelector('[aria-invalid="true"]')).toBeTruthy()
  })

  it('guides users through sections, shows live preview, and allows skipping experience', () => {
    const onComplete = vi.fn()
    render(<ResumeBuilderWizard onComplete={onComplete} onUseExisting={vi.fn()} userAge={22} />)

    expect(screen.getByRole('heading', { name: 'Contact' })).toBeInTheDocument()
    fill('Full name', 'Ananya Rao')
    fill('Email', 'ananya@example.com')
    fill('Phone', '+91 98765 43210')
    fill('Location', 'Bengaluru, India')
    expect(screen.getByTestId('resume-live-preview').textContent).toContain('ANANYA RAO')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument()
    fill('Professional summary', 'Recent graduate interested in product design internships.')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Experience' })).toBeInTheDocument()
    expect(screen.getByText(/Experience is optional\./)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Education' })).toBeInTheDocument()
    fill('Qualification', 'B.Des. Interaction Design')
    fill('Institution', 'National Institute of Design')
    fill('Graduation year', '2024')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument()
    fill('Skills', 'Figma, User research, Prototyping')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Additional sections' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument()
    const preview = screen.getByTestId('resume-live-preview')
    expect(preview.textContent).toContain('ANANYA RAO')
    expect(preview.textContent).toContain('PROFESSIONAL SUMMARY')
    expect(preview.textContent).not.toContain('EXPERIENCE')

    fireEvent.click(screen.getByRole('button', { name: 'Use this resume' }))

    expect(onComplete).toHaveBeenCalledOnce()
    expect(onComplete.mock.calls[0][0]).toContain('Figma, User research, Prototyping')
  })
})