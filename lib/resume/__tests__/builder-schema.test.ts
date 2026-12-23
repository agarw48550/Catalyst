import { describe, expect, it } from 'vitest'

import {
  resumeBuilderSchema,
  serializeResumeBuilderData,
  type ResumeBuilderData,
} from '@/lib/resume/builder-schema'

const completeResume: ResumeBuilderData = {
  contact: {
    fullName: 'Ananya Rao',
    email: 'ananya@example.com',
    phone: '+91 98765 43210',
    location: 'Bengaluru, India',
    linkedin: 'linkedin.com/in/ananyarao',
  },
  summary: 'Product designer with five years of experience building accessible fintech products.',
  experience: [
    {
      jobTitle: 'Senior Product Designer',
      company: 'Acme Fintech',
      location: 'Bengaluru',
      startDate: 'January 2022',
      endDate: 'Present',
      highlights: 'Led checkout redesign that increased completion by 18%.\nMentored two junior designers.',
    },
  ],
  education: [
    {
      qualification: 'B.Des. Interaction Design',
      institution: 'National Institute of Design',
      location: 'Ahmedabad',
      graduationYear: '2019',
    },
  ],
  skills: ['Product strategy', 'Figma', 'User research'],
  projects: [{ title: 'Portfolio site', detail: 'Shipped a case-study hub for campus recruiting.' }],
  volunteering: [],
  awards: [],
  activities: [],
  certifications: [],
  languages: ['English', 'Hindi'],
  sectionOrder: [
    'summary',
    'experience',
    'education',
    'skills',
    'projects',
    'volunteering',
    'awards',
    'activities',
    'certifications',
    'languages',
  ],
  templateId: 'classic',
}

describe('resume builder serialization', () => {
  it('includes every section and entered value in a plain-text English resume', () => {
    const result = serializeResumeBuilderData(completeResume)

    expect(result).toContain('ANANYA RAO')
    expect(result).toContain('CONTACT')
    expect(result).toContain('ananya@example.com | +91 98765 43210 | Bengaluru, India')
    expect(result).toContain('linkedin.com/in/ananyarao')
    expect(result).toContain('PROFESSIONAL SUMMARY')
    expect(result).toContain(completeResume.summary)
    expect(result).toContain('EXPERIENCE')
    expect(result).toContain('Senior Product Designer — Acme Fintech')
    expect(result).toContain('January 2022 – Present | Bengaluru')
    expect(result).toContain('• Led checkout redesign that increased completion by 18%.')
    expect(result).toContain('EDUCATION')
    expect(result).toContain('B.Des. Interaction Design — National Institute of Design')
    expect(result).toContain('SKILLS')
    expect(result).toContain('Product strategy, Figma, User research')
    expect(result).toContain('PROJECTS')
    expect(result).toContain('Portfolio site')
    expect(result).toContain('LANGUAGES')
    expect(result).toContain('English, Hindi')
  })

  it('validates a complete wizard payload', () => {
    expect(resumeBuilderSchema.safeParse(completeResume).success).toBe(true)
  })

  it('applies defaults for optional sections and template', () => {
    const parsed = resumeBuilderSchema.parse({
      contact: completeResume.contact,
      summary: completeResume.summary,
      education: completeResume.education,
      skills: completeResume.skills,
    })
    expect(parsed.experience).toEqual([])
    expect(parsed.projects).toEqual([])
    expect(parsed.templateId).toBe('classic')
    expect(parsed.sectionOrder.length).toBeGreaterThan(5)
  })

  it('rejects missing required section content', () => {
    const result = resumeBuilderSchema.safeParse({
      ...completeResume,
      summary: '',
    })

    expect(result.success).toBe(false)
  })

  it('rejects invalid email addresses', () => {
    const result = resumeBuilderSchema.safeParse({
      ...completeResume,
      contact: { ...completeResume.contact, email: 'not-an-email' },
    })
    expect(result.success).toBe(false)
  })

  it('rejects phone numbers without a country code', () => {
    const result = resumeBuilderSchema.safeParse({
      ...completeResume,
      contact: { ...completeResume.contact, phone: '98765 43210' },
    })
    expect(result.success).toBe(false)
  })
})