import { z } from 'zod'

const requiredText = z.string().trim().min(1)
const optionalText = z.string().trim()

const phoneWithCountryCode = z
  .string()
  .trim()
  .min(1)
  .refine((value) => value.includes('+') && (value.match(/\d/g) || []).length >= 8, {
    message: 'phone_country_code',
  })

const emailAddress = z
  .string()
  .trim()
  .email({ message: 'email_invalid' })
  .refine((value) => value.includes('@') && value.includes('.'), { message: 'email_invalid' })

const experienceEntry = z.object({
  jobTitle: requiredText,
  company: requiredText,
  location: optionalText,
  startDate: requiredText,
  endDate: requiredText,
  highlights: requiredText,
})

const educationEntry = z.object({
  qualification: requiredText,
  institution: requiredText,
  location: optionalText,
  graduationYear: requiredText,
})

const namedEntry = z.object({
  title: requiredText,
  detail: optionalText,
})

export const resumeBuilderSchema = z.object({
  contact: z.object({
    fullName: requiredText,
    email: emailAddress,
    phone: phoneWithCountryCode,
    location: optionalText,
    linkedin: optionalText,
  }),
  summary: requiredText,
  /** Optional for students / first-time applicants. */
  experience: z.array(experienceEntry).default([]),
  education: z.array(educationEntry).min(1),
  skills: z.array(requiredText).min(1),
  projects: z.array(namedEntry).default([]),
  volunteering: z.array(namedEntry).default([]),
  awards: z.array(namedEntry).default([]),
  activities: z.array(namedEntry).default([]),
  certifications: z.array(namedEntry).default([]),
  languages: z.array(requiredText).default([]),
  sectionOrder: z
    .array(
      z.enum([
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
      ]),
    )
    .default([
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
    ]),
  templateId: z.enum(['classic', 'compact', 'modern']).default('classic'),
})

export type ResumeBuilderData = z.infer<typeof resumeBuilderSchema>

function compactLine(parts: string[], separator = ' | ') {
  return parts.map((part) => part.trim()).filter(Boolean).join(separator)
}

function pushNamedSection(
  lines: string[],
  heading: string,
  entries: { title: string; detail?: string }[],
) {
  if (!entries.length) return
  lines.push('', heading)
  entries.forEach((entry, index) => {
    if (index > 0) lines.push('')
    lines.push(entry.title)
    if (entry.detail?.trim()) lines.push(entry.detail.trim())
  })
}

export function serializeResumeBuilderData(data: ResumeBuilderData): string {
  const resume = resumeBuilderSchema.parse(data)
  const lines: string[] = [
    resume.contact.fullName.toUpperCase(),
    '',
    'CONTACT',
    compactLine([resume.contact.email, resume.contact.phone, resume.contact.location]),
  ]

  if (resume.contact.linkedin) lines.push(resume.contact.linkedin)

  const sectionWriters: Record<string, () => void> = {
    summary: () => {
      lines.push('', 'PROFESSIONAL SUMMARY', resume.summary)
    },
    experience: () => {
      if (!resume.experience.length) return
      lines.push('', 'EXPERIENCE')
      resume.experience.forEach((role, index) => {
        if (index > 0) lines.push('')
        lines.push(
          `${role.jobTitle} — ${role.company}`,
          compactLine([`${role.startDate} – ${role.endDate}`, role.location]),
          ...role.highlights
            .split('\n')
            .map((highlight) => highlight.trim().replace(/^[-•]\s*/, ''))
            .filter(Boolean)
            .map((highlight) => `• ${highlight}`),
        )
      })
    },
    education: () => {
      lines.push('', 'EDUCATION')
      resume.education.forEach((school, index) => {
        if (index > 0) lines.push('')
        lines.push(
          `${school.qualification} — ${school.institution}`,
          compactLine([school.graduationYear, school.location]),
        )
      })
    },
    skills: () => {
      lines.push('', 'SKILLS', resume.skills.join(', '))
    },
    projects: () => pushNamedSection(lines, 'PROJECTS', resume.projects),
    volunteering: () => pushNamedSection(lines, 'VOLUNTEERING', resume.volunteering),
    awards: () => pushNamedSection(lines, 'AWARDS', resume.awards),
    activities: () => pushNamedSection(lines, 'ACTIVITIES / LEADERSHIP', resume.activities),
    certifications: () => pushNamedSection(lines, 'CERTIFICATIONS', resume.certifications),
    languages: () => {
      if (!resume.languages.length) return
      lines.push('', 'LANGUAGES', resume.languages.join(', '))
    },
  }

  for (const key of resume.sectionOrder) {
    sectionWriters[key]?.()
  }

  return lines.join('\n')
}

export function ageAwarePlaceholders(age: number | null | undefined): {
  summary: string
  experienceTitle: string
  experienceHighlight: string
  projectTitle: string
} {
  if (age != null && age < 18) {
    return {
      summary: 'Secondary student interested in design and coding club projects.',
      experienceTitle: 'Volunteer / school activity (optional)',
      experienceHighlight: '• Led a CCA project that helped 20 classmates learn Figma basics',
      projectTitle: 'School science fair app',
    }
  }
  if (age != null && age <= 24) {
    return {
      summary: 'Recent graduate seeking an internship or first full-time role in product design.',
      experienceTitle: 'Internship or part-time role',
      experienceHighlight: '• Shipped a campus project used by 100+ students during finals week',
      projectTitle: 'Capstone portfolio site',
    }
  }
  return {
    summary: 'Early-career candidate focused on clear product and collaboration skills.',
    experienceTitle: 'Most recent role',
    experienceHighlight: '• Delivered a feature that cut onboarding time for new teammates',
    projectTitle: 'Side project or open-source contribution',
  }
}
