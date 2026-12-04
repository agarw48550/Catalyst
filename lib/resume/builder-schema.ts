import { z } from 'zod'

const requiredText = z.string().trim().min(1)
const optionalText = z.string().trim()

export const resumeBuilderSchema = z.object({
  contact: z.object({
    fullName: requiredText,
    email: z.string().trim().email(),
    phone: requiredText,
    location: optionalText,
    linkedin: optionalText,
  }),
  summary: requiredText,
  experience: z.array(z.object({
    jobTitle: requiredText,
    company: requiredText,
    location: optionalText,
    startDate: requiredText,
    endDate: requiredText,
    highlights: requiredText,
  })).min(1),
  education: z.array(z.object({
    qualification: requiredText,
    institution: requiredText,
    location: optionalText,
    graduationYear: requiredText,
  })).min(1),
  skills: z.array(requiredText).min(1),
})

export type ResumeBuilderData = z.infer<typeof resumeBuilderSchema>

function compactLine(parts: string[], separator = ' | ') {
  return parts.map((part) => part.trim()).filter(Boolean).join(separator)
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

  lines.push('', 'PROFESSIONAL SUMMARY', resume.summary, '', 'EXPERIENCE')
  resume.experience.forEach((role, index) => {
    if (index > 0) lines.push('')
    lines.push(
      `${role.jobTitle} — ${role.company}`,
      compactLine([
        `${role.startDate} – ${role.endDate}`,
        role.location,
      ]),
      ...role.highlights
        .split('\n')
        .map((highlight) => highlight.trim().replace(/^[-•]\s*/, ''))
        .filter(Boolean)
        .map((highlight) => `• ${highlight}`),
    )
  })

  lines.push('', 'EDUCATION')
  resume.education.forEach((school, index) => {
    if (index > 0) lines.push('')
    lines.push(
      `${school.qualification} — ${school.institution}`,
      compactLine([school.graduationYear, school.location]),
    )
  })

  lines.push('', 'SKILLS', resume.skills.join(', '))
  return lines.join('\n')
}
