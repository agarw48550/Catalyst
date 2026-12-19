import { describe, expect, it } from 'vitest'
import { buildJobAdvicePrompt } from '../advice'

const job = {
  title: 'Product designer',
  company: 'Paper Studio',
  location: 'Remote, India',
  description: '<p>Design the onboarding flow. Salary is ₹18,00,000.</p>',
  salary: '₹18,00,000',
}

describe('buildJobAdvicePrompt', () => {
  it('asks for fit, gaps, and tailoring in the selected language', () => {
    const prompt = buildJobAdvicePrompt({
      job,
      language: 'hi',
      preferences: {
        query: 'product designer',
        location: 'India',
        workplace: 'remote',
        jobType: 'full_time',
        experience: 'mid',
        salaryMin: 1200000,
        salaryMax: null,
        postedWithin: '30',
        page: 1,
      },
      resumeText: 'Led a design system at Northwind. Figma, research, Hindi workshops.',
    })

    expect(prompt.systemInstruction).toContain('Hindi')
    expect(prompt.systemInstruction).toContain('Fit')
    expect(prompt.systemInstruction).toContain('Gaps to close')
    expect(prompt.systemInstruction).toContain('How to tailor the application')
    expect(prompt.systemInstruction).toContain('Do not invent')
    expect(prompt.prompt).toContain('Paper Studio')
    expect(prompt.prompt).toContain('Design the onboarding flow')
    expect(prompt.prompt).not.toContain('<p>')
    expect(prompt.prompt).toContain('Led a design system at Northwind')
    expect(prompt.prompt).toContain('Workplace: remote')
    expect(prompt.prompt).toContain('1200000')
  })

  it('refuses an invented work history when no resume is available', () => {
    const prompt = buildJobAdvicePrompt({
      job,
      language: 'en',
    })

    expect(prompt.systemInstruction).toContain('English')
    expect(prompt.prompt).toContain('No resume was provided')
    expect(prompt.prompt).toContain('Do not invent a work history')
    expect(prompt.prompt).toContain('No saved search preferences')
  })
})
