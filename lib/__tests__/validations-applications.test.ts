import { describe, expect, it } from 'vitest'
import {
  jobApplicationCreateSchema,
  jobApplicationUpdateSchema,
  interviewSessionSchema,
} from '@/lib/validations'

describe('jobApplicationCreateSchema', () => {
  it('accepts valid application input', () => {
    const result = jobApplicationCreateSchema.safeParse({
      jobTitle: 'Engineer',
      company: 'Acme',
      jobDescription: 'Build things',
      resumeText: 'Experienced developer',
      language: 'hi',
    })
    expect(result.success).toBe(true)
  })

  it('accepts Tamil and rejects an unknown language code', () => {
    expect(jobApplicationCreateSchema.safeParse({
      jobTitle: 'Engineer',
      company: 'Acme',
      jobDescription: 'Build things',
      resumeText: 'Experienced developer',
      language: 'ta',
    }).success).toBe(true)
    expect(jobApplicationCreateSchema.safeParse({
      jobTitle: 'Engineer',
      company: 'Acme',
      jobDescription: 'Build things',
      resumeText: 'Experienced developer',
      language: 'xx',
    }).success).toBe(false)
  })

  it('accepts a saved job before a resume exists', () => {
    const result = jobApplicationCreateSchema.safeParse({
      jobTitle: 'Product intern',
      company: 'Paperfold',
      jobDescription: 'Help design the student app.',
      resumeText: '',
      listingKind: 'internship',
      sourceUrl: 'https://example.com/jobs/1',
    })
    expect(result.success).toBe(true)
  })

  it('rejects empty job title', () => {
    const result = jobApplicationCreateSchema.safeParse({
      jobTitle: '',
      company: 'Acme',
      jobDescription: 'Build things',
      resumeText: 'Experienced developer',
    })
    expect(result.success).toBe(false)
  })
})

describe('jobApplicationUpdateSchema tracker', () => {
  it('accepts tracker status and follow-up fields', () => {
    const result = jobApplicationUpdateSchema.safeParse({
      trackerStatus: 'applied',
      suggestFollowUp: true,
      followUpAt: '2026-12-31T12:00:00.000Z',
    })
    expect(result.success).toBe(true)
  })

  it('rejects an unknown tracker status', () => {
    expect(
      jobApplicationUpdateSchema.safeParse({ trackerStatus: 'ghosted' }).success,
    ).toBe(false)
  })
})

describe('interviewSessionSchema', () => {
  it('accepts valid session input', () => {
    const result = interviewSessionSchema.safeParse({
      applicationId: '550e8400-e29b-41d4-a716-446655440000',
      difficulty: 'hard',
    })
    expect(result.success).toBe(true)
  })

  it('defaults difficulty to normal', () => {
    const result = interviewSessionSchema.safeParse({
      applicationId: '550e8400-e29b-41d4-a716-446655440000',
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.difficulty).toBe('normal')
    }
  })

  it('accepts an optional language override', () => {
    const result = interviewSessionSchema.safeParse({
      applicationId: '550e8400-e29b-41d4-a716-446655440000',
      difficulty: 'easy',
      language: 'mr',
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.language).toBe('mr')
    }
  })
})
