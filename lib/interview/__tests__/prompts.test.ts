import { describe, expect, it } from 'vitest'
import { buildInterviewReportPrompt, buildInterviewSystemInstruction } from '../prompts'

describe('buildInterviewSystemInstruction', () => {
  it('tells the interviewer to respect normal candidate pace and wait for complete answers', () => {
    const prompt = buildInterviewSystemInstruction({
      jobTitle: 'Software Engineer',
      company: 'Acme',
      jobDescription: 'Build reliable products.',
      resumeText: 'Experienced engineer.',
      language: 'en',
      difficulty: 'normal',
      pace: 'normal',
      companyResearch: null,
    })

    expect(prompt).toContain('PACE: NORMAL')
    expect(prompt).toContain('Do not advance until the candidate finishes')
  })
})

describe('buildInterviewReportPrompt', () => {
  it('asks for the report in the requested language while keeping skill terms literal', () => {
    const prompt = buildInterviewReportPrompt({
      jobTitle: 'Software Engineer',
      company: 'Acme',
      difficulty: 'normal',
      languageName: 'Odia',
      transcript: [{ role: 'user', text: 'Hello' }],
    })

    expect(prompt).toContain('REPORT LANGUAGE:')
    expect(prompt).toContain('Odia')
    expect(prompt).toContain('Keep skill names, tools, and proper nouns literal')
  })
})
