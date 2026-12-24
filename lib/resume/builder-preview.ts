import type { ResumeBuilderData } from '@/lib/resume/builder-schema'

function compactLine(parts: string[], separator = ' | ') {
  return parts.map((part) => part.trim()).filter(Boolean).join(separator)
}

function pushNamedSection(
  lines: string[],
  heading: string,
  entries: { title: string; detail?: string }[],
) {
  const usable = entries.filter((entry) => entry.title.trim())
  if (!usable.length) return
  lines.push('', heading)
  usable.forEach((entry, index) => {
    if (index > 0) lines.push('')
    lines.push(entry.title.trim())
    if (entry.detail?.trim()) lines.push(entry.detail.trim())
  })
}

/** Live preview while the builder is still incomplete. Empty extra titles are skipped. */
export function serializeResumeBuilderPreview(data: ResumeBuilderData): string {
  const lines: string[] = []
  const name = data.contact.fullName.trim()
  if (name) lines.push(name.toUpperCase())

  const contact = compactLine([
    data.contact.email,
    data.contact.phone,
    data.contact.location,
  ])
  if (contact || data.contact.linkedin.trim()) {
    lines.push('', 'CONTACT')
    if (contact) lines.push(contact)
    if (data.contact.linkedin.trim()) lines.push(data.contact.linkedin.trim())
  }

  const writers: Record<string, () => void> = {
    summary: () => {
      if (!data.summary.trim()) return
      lines.push('', 'PROFESSIONAL SUMMARY', data.summary.trim())
    },
    experience: () => {
      const rows = data.experience.filter(
        (role) => role.jobTitle.trim() || role.company.trim() || role.highlights.trim(),
      )
      if (!rows.length) return
      lines.push('', 'EXPERIENCE')
      rows.forEach((role, index) => {
        if (index > 0) lines.push('')
        const heading = compactLine([role.jobTitle, role.company], ' — ')
        if (heading) lines.push(heading)
        const meta = compactLine([
          role.startDate || role.endDate ? `${role.startDate} – ${role.endDate}` : '',
          role.location,
        ])
        if (meta) lines.push(meta)
        role.highlights
          .split('\n')
          .map((highlight) => highlight.trim().replace(/^[-•]\s*/, ''))
          .filter(Boolean)
          .forEach((highlight) => lines.push(`• ${highlight}`))
      })
    },
    education: () => {
      const rows = data.education.filter(
        (school) => school.qualification.trim() || school.institution.trim(),
      )
      if (!rows.length) return
      lines.push('', 'EDUCATION')
      rows.forEach((school, index) => {
        if (index > 0) lines.push('')
        const heading = compactLine([school.qualification, school.institution], ' — ')
        if (heading) lines.push(heading)
        const meta = compactLine([school.graduationYear, school.location])
        if (meta) lines.push(meta)
      })
    },
    skills: () => {
      if (!data.skills.length) return
      lines.push('', 'SKILLS', data.skills.join(', '))
    },
    projects: () => pushNamedSection(lines, 'PROJECTS', data.projects),
    volunteering: () => pushNamedSection(lines, 'VOLUNTEERING', data.volunteering),
    awards: () => pushNamedSection(lines, 'AWARDS', data.awards),
    activities: () => pushNamedSection(lines, 'ACTIVITIES / LEADERSHIP', data.activities),
    certifications: () => pushNamedSection(lines, 'CERTIFICATIONS', data.certifications),
    languages: () => {
      if (!data.languages.length) return
      lines.push('', 'LANGUAGES', data.languages.join(', '))
    },
  }

  for (const key of data.sectionOrder) writers[key]?.()
  return lines.join('\n').trim()
}

export const BUILDER_DRAFT_KEY = 'catalyst-resume-builder-draft'
export const RESUME_TEMPLATE_KEY = 'catalyst-resume-template'

export function readStoredTemplate(): 'classic' | 'compact' | 'modern' {
  if (typeof window === 'undefined') return 'classic'
  const value = window.localStorage.getItem(RESUME_TEMPLATE_KEY)
  return value === 'compact' || value === 'modern' ? value : 'classic'
}

export function storeTemplate(template: 'classic' | 'compact' | 'modern') {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(RESUME_TEMPLATE_KEY, template)
}

/** Remove the in-progress builder draft from device storage (call on sign-out). */
export function clearResumeBuilderLocalDraft(storage?: Storage | null): void {
  if (!storage) return
  storage.removeItem(BUILDER_DRAFT_KEY)
}
