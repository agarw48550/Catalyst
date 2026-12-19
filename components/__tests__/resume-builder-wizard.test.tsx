import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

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
  it('does not advance when the contact email is invalid', () => {
    render(<ResumeBuilderWizard onComplete={vi.fn()} onUseExisting={vi.fn()} />)

    fill('Full name', 'Ananya Rao')
    fill('Email', 'not-an-email')
    fill('Phone', '+91 98765 43210')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Complete all required fields before continuing.')
  })

  it('guides users through every section and returns serialized resume text', () => {
    const onComplete = vi.fn()
    render(<ResumeBuilderWizard onComplete={onComplete} onUseExisting={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByText('Example: Ananya Rao · ananya@example.com · +91 98765 43210')).toBeInTheDocument()
    fill('Full name', 'Ananya Rao')
    fill('Email', 'ananya@example.com')
    fill('Phone', '+91 98765 43210')
    fill('Location', 'Bengaluru, India')
    fill('LinkedIn', 'linkedin.com/in/ananyarao')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument()
    expect(screen.getByText(/Product designer with five years/)).toBeInTheDocument()
    fill('Professional summary', 'Product designer focused on accessible fintech products.')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Experience' })).toBeInTheDocument()
    expect(screen.getByText(/Increased checkout completion by 18%/)).toBeInTheDocument()
    fill('Job title', 'Senior Product Designer')
    fill('Company', 'Acme Fintech')
    fill('Experience location', 'Bengaluru')
    fill('Start date', 'January 2022')
    fill('End date', 'Present')
    fill('Highlights', 'Led checkout redesign.\nMentored two designers.')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Education' })).toBeInTheDocument()
    expect(screen.getByText(/B.Des. Interaction Design/)).toBeInTheDocument()
    fill('Qualification', 'B.Des. Interaction Design')
    fill('Institution', 'National Institute of Design')
    fill('Education location', 'Ahmedabad')
    fill('Graduation year', '2019')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument()
    expect(screen.getByText('Example: Product strategy, Figma, User research')).toBeInTheDocument()
    fill('Skills', 'Product strategy, Figma, User research')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument()
    expect(screen.getByText('Example: Check that dates, contact details, and achievements are accurate.')).toBeInTheDocument()
    expect(screen.getByText(/ANANYA RAO/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Use this resume' }))

    expect(onComplete).toHaveBeenCalledOnce()
    expect(onComplete.mock.calls[0][0]).toContain('PROFESSIONAL SUMMARY')
    expect(onComplete.mock.calls[0][0]).toContain('Senior Product Designer — Acme Fintech')
    expect(onComplete.mock.calls[0][0]).toContain('Product strategy, Figma, User research')
  })
})
