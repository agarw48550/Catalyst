import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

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
    expect(screen.getByText('❓ What is ATS?')).toBeInTheDocument()
    expect(screen.getByText(/Applicant Tracking System/)).toBeInTheDocument()
  })

  it('renders rich checker feedback and keeps the tailored draft actions', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => checkerResult,
    } as Response)

    render(
      <ResumeTailorPanel
        applicationId="app-1"
        initialResumeText="Existing resume"
        jobTitle="Frontend Engineer"
        company="Catalyst"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tailor My Resume' }))

    await waitFor(() => expect(screen.getByText('82%')).toBeInTheDocument())
    expect(screen.getByText('Keywords')).toBeInTheDocument()
    expect(screen.getByText('Impact')).toBeInTheDocument()
    expect(screen.getByText('Structure')).toBeInTheDocument()
    expect(screen.getByText('Relevance')).toBeInTheDocument()
    expect(screen.getByText('Add measurable outcomes')).toBeInTheDocument()
    expect(screen.getByText('Built a customer dashboard')).toBeInTheDocument()
    expect(screen.getByText('Built a React dashboard used by 12 customer teams')).toBeInTheDocument()
    expect(screen.getByText('React')).toBeInTheDocument()
    expect(screen.getByText('GraphQL')).toBeInTheDocument()
    expect(screen.getByText('TAILORED RESUME')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'PDF' })).toBeInTheDocument()
  })
})
