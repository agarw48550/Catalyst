import { parseStructuredResume } from '@/lib/resume/parse-structured'

const MIN_VIABLE_TEXT_LENGTH = 40
const SECTION_HEADING =
  /\b(EXPERIENCE|EDUCATION|SKILLS|PROJECTS|CONTACT|LANGUAGES|SUMMARY|EMPLOYMENT)\b/i

export type LocalParseQuality = {
  poor: boolean
  reasons: Array<'little-text' | 'mixed-columns' | 'no-jobs-or-skills'>
  mixedColumnLines: number
}

export function countMixedColumnLines(text: string): number {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => {
      if (line.length < 10) return false
      const heading = line.match(SECTION_HEADING)
      if (heading && heading.index && heading.index > 0) return true
      if (heading && heading.index === 0) {
        const rest = line.slice(heading[0].length).trim()
        if (rest.length >= 8 && /[A-Za-z]/.test(rest)) return true
      }
      if (/\S+@\S+\.\S+/.test(line) && line.replace(/\S+@\S+\.\S+/, '').trim().split(/\s+/).length >= 2) {
        return true
      }
      return false
    }).length
}

export function assessLocalResumeParse(text: string): LocalParseQuality {
  const trimmed = text.trim()
  const reasons: LocalParseQuality['reasons'] = []
  const mixedColumnLines = countMixedColumnLines(trimmed)
  const structured = parseStructuredResume(trimmed)
  const hasJobs = structured.experience.some((item) => item.jobTitle.trim())
  const hasSkills = structured.skills.length > 0

  if (trimmed.length < MIN_VIABLE_TEXT_LENGTH) reasons.push('little-text')
  if (mixedColumnLines >= 2) reasons.push('mixed-columns')
  if (!hasJobs && !hasSkills) reasons.push('no-jobs-or-skills')

  return {
    poor: reasons.length > 0,
    reasons,
    mixedColumnLines,
  }
}
