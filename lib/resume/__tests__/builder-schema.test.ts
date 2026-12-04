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
    expect(result).toContain('• Mentored two junior designers.')
    expect(result).toContain('EDUCATION')
    expect(result).toContain('B.Des. Interaction Design — National Institute of Design')
    expect(result).toContain('2019 | Ahmedabad')
    expect(result).toContain('SKILLS')
    expect(result).toContain('Product strategy, Figma, User research')
  })

  it('validates a complete wizard payload', () => {
    expect(resumeBuilderSchema.safeParse(completeResume).success).toBe(true)
  })

  it('rejects missing required section content', () => {
    const result = resumeBuilderSchema.safeParse({
      ...completeResume,
      summary: '',
    })

    expect(result.success).toBe(false)
  })
})
