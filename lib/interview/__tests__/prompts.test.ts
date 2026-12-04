import { describe, expect, it } from 'vitest'
import { buildInterviewSystemInstruction } from '../prompts'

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
