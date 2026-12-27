import type { ResumeBuilderData } from '@/lib/resume/builder-schema'
import { looksLikePersonName } from '@/lib/resume/markdown-resume'

const SECTION_ALIASES: Record<string, keyof ResumeBuilderData | 'contact'> = {
  contact: 'contact',
  summary: 'summary',
  'professional summary': 'summary',
  profile: 'summary',
  objective: 'summary',
  experience: 'experience',
  'work experience': 'experience',
  employment: 'experience',
  education: 'education',
  skills: 'skills',
  projects: 'projects',
  volunteering: 'volunteering',
  volunteer: 'volunteering',
  awards: 'awards',
  activities: 'activities',
  leadership: 'activities',
  'activities / leadership': 'activities',
  certifications: 'certifications',
  certificates: 'certifications',
  languages: 'languages',
}

const DEFAULT_ORDER = [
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
] as const

function emptyBuilder(): ResumeBuilderData {
  return {
    contact: { fullName: '', email: '', phone: '', location: '', linkedin: '' },
    summary: '',
    experience: [],
    education: [],
    skills: [],
    projects: [],
    volunteering: [],
    awards: [],
    activities: [],
    certifications: [],
    languages: [],
    sectionOrder: [...DEFAULT_ORDER],
    templateId: 'classic',
  }
}

function isSectionHeading(line: string): string | null {
  const cleaned = line
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/[:：]\s*$/, '')
  if (!cleaned || cleaned.length > 48) return null
  const key = SECTION_ALIASES[cleaned.toLowerCase()]
  return key || null
}

function splitBullets(block: string): string[] {
  return block
    .split(/\n/)
    .map((line) => line.trim().replace(/^[-•●▪]\s*/, ''))
    .filter(Boolean)
}

/**
 * Best-effort mapping of plain resume text into builder fields.
 * Imperfect headings still land in summary so nothing is dropped.
 */
export function parseStructuredResume(text: string): ResumeBuilderData {
  const data = emptyBuilder()
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  if (!lines.length) return data

  const first = lines.find((line) => line.trim())?.trim() || ''
  if (first && !first.includes('@') && !isSectionHeading(first)) {
    data.contact.fullName = first.replace(/^#+\s*/, '').slice(0, 120)
  }

  let current: string | null = null
  const buckets: Record<string, string[]> = {}

  for (const raw of lines) {
    const heading = isSectionHeading(raw)
    if (heading) {
      current = heading
      buckets[current] = buckets[current] || []
      continue
    }
    if (!current) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      if (trimmed.includes('@')) data.contact.email = trimmed.match(/\S+@\S+\.\S+/)?.[0] || data.contact.email
      if (/\+\d/.test(trimmed)) data.contact.phone = trimmed.match(/\+\d[\d\s()-]{6,}/)?.[0]?.trim() || data.contact.phone
      if (/linkedin\.com/i.test(trimmed)) data.contact.linkedin = trimmed
      else if (!data.contact.location && /,\s*[A-Za-z]/.test(trimmed) && !trimmed.includes('@')) {
        data.contact.location = trimmed.slice(0, 80)
      }
      continue
    }
    buckets[current].push(raw)
  }

  if (buckets.summary?.length) {
    data.summary = buckets.summary.join('\n').trim()
  }

  if (buckets.contact?.length) {
    const contactText = buckets.contact.join('\n')
    data.contact.email = data.contact.email || contactText.match(/\S+@\S+\.\S+/)?.[0] || ''
    data.contact.phone = data.contact.phone || contactText.match(/\+\d[\d\s()-]{6,}/)?.[0]?.trim() || ''
  }

  if (!data.contact.email) {
    data.contact.email = text.match(/\S+@\S+\.\S+/)?.[0] || ''
  }
  if (!data.contact.phone) {
    data.contact.phone = text.match(/\+\d[\d\s()-]{6,}/)?.[0]?.trim() || ''
  }
  if (!data.contact.fullName || /^(contact|resume)$/i.test(data.contact.fullName)) {
    const nameLine = lines
      .map((line) => line.trim())
      .find((line) => looksLikePersonName(line))
    if (nameLine) data.contact.fullName = nameLine
  }

  if (buckets.skills?.length) {
    data.skills = buckets.skills
      .join('\n')
      .split(/[,;\n|]/)
      .map((skill) => skill.trim())
      .filter(Boolean)
  }

  if (buckets.languages?.length) {
    data.languages = buckets.languages
      .join('\n')
      .split(/[,;\n|]/)
      .map((lang) => lang.trim())
      .filter(Boolean)
      .filter((lang) => !looksLikePersonName(lang) && !/^student\b/i.test(lang))
  }

  if (buckets.experience?.length) {
    const block = buckets.experience.join('\n').trim()
    const chunks = block.split(/\n{2,}/).filter(Boolean)
    data.experience = chunks.map((chunk) => {
      const chunkLines = chunk.split('\n').map((line) => line.trim()).filter(Boolean)
      const titleLine = chunkLines[0] || ''
      const [jobTitle, company] = titleLine.split(/\s+[—–-]\s+/)
      const dateLine = chunkLines.find((line) => /\d{4}|present|current/i.test(line)) || ''
      const dates = dateLine.match(/([\w\s/.-]+)\s*[–—-]\s*([\w\s/.-]+)/)
      const highlights = chunkLines
        .filter((line) => line !== titleLine && line !== dateLine)
        .map((line) => line.replace(/^[-•]\s*/, ''))
        .join('\n')
      return {
        jobTitle: (jobTitle || titleLine).trim(),
        company: (company || '').trim() || '—',
        location: '',
        startDate: dates?.[1]?.trim() || '',
        endDate: dates?.[2]?.trim() || '',
        highlights,
      }
    })
  }

  if (buckets.education?.length) {
    const chunks = buckets.education.join('\n').trim().split(/\n{2,}/).filter(Boolean)
    data.education = chunks.map((chunk) => {
      const chunkLines = chunk.split('\n').map((line) => line.trim()).filter(Boolean)
      const titleLine = chunkLines[0] || ''
      const [qualification, institution] = titleLine.split(/\s+[—–-]\s+/)
      const year = chunkLines.find((line) => /\b(19|20)\d{2}\b/.test(line)) || ''
      return {
        qualification: (qualification || titleLine).trim(),
        institution: (institution || '').trim() || '—',
        location: '',
        graduationYear: year.match(/\b(19|20)\d{2}\b/)?.[0] || year,
      }
    })
  }

  for (const key of ['projects', 'volunteering', 'awards', 'activities', 'certifications'] as const) {
    if (!buckets[key]?.length) continue
    const chunks = buckets[key].join('\n').trim().split(/\n{2,}/).filter(Boolean)
    data[key] = chunks.map((chunk) => {
      const chunkLines = splitBullets(chunk)
      return { title: chunkLines[0] || key, detail: chunkLines.slice(1).join('\n') }
    })
  }

  if (!data.education.length) {
    data.education = [{ qualification: '', institution: '', location: '', graduationYear: '' }]
  }

  return data
}
