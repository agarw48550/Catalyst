const NUMBER_RE = /\b\d+(?:[.,]\d+)?%?\+?\b/g
const DATE_RE =
  /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}\s*[–-]\s*(?:\d{4}|present|now|current))\b/gi
const EMPLOYER_HINT_RE =
  /\b(?:at|for|with)\s+([A-Z][A-Za-z0-9&.''-]{2,}(?:\s+[A-Z][A-Za-z0-9&.''-]{1,}){0,4})\b/g

const TOOL_RE =
  /(?:(?<![A-Za-z0-9])c\+\+(?![A-Za-z0-9+])|(?<![A-Za-z0-9])(?:c#|f#)(?![A-Za-z0-9])|\b(?:arduino(?:\s+ide)?|vs\s*code|visual studio code|python|java(?:script)?|typescript|react(?:\s*native)?|next\.?js|node\.?js|docker|kubernetes|aws|azure|gcp|figma|sql|mysql|postgres(?:ql)?|mongodb|html|css|git|github|linux|excel|tableau|power\s*bi|kotlin|swift|golang|rust|pytorch|tensorflow|spark|hadoop|jira|notion|canva)\b)/gi

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function sourceHas(source: string, token: string): boolean {
  const needle = normalize(token)
  if (!needle) return true
  return normalize(source).includes(needle)
}

function numbersIn(text: string): string[] {
  return text.match(NUMBER_RE) || []
}

function toolsIn(text: string): string[] {
  return text.match(TOOL_RE) || []
}

function datesIn(text: string): string[] {
  return text.match(DATE_RE) || []
}

function employersIn(text: string): string[] {
  const found: string[] = []
  for (const match of text.matchAll(EMPLOYER_HINT_RE)) {
    const name = (match[1] || '').trim()
    if (name.length >= 3) found.push(name)
  }
  return found
}

function lineIsGrounded(source: string, line: string): boolean {
  const inventedNumbers = numbersIn(line).filter(
    (num) => !source.includes(num) && !normalize(source).includes(normalize(num)),
  )
  if (inventedNumbers.length > 0) return false
  const inventedTools = toolsIn(line).filter((tool) => !sourceHas(source, tool))
  if (inventedTools.length > 0) return false
  const inventedDates = datesIn(line).filter((date) => !sourceHas(source, date))
  if (inventedDates.length > 0) return false
  const inventedEmployers = employersIn(line).filter((name) => !sourceHas(source, name))
  if (inventedEmployers.length > 0) return false
  return true
}

/**
 * Drop skills, tools, metrics, and project lines that are not grounded in the source resume.
 * Tailor may rephrase; it may not add facts.
 */
export function stripInventedResumeFacts(source: string, tailored: string): string {
  const lines = tailored.split('\n')
  const kept: string[] = []
  let inSkills = false

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) {
      kept.push(line)
      inSkills = false
      continue
    }

    const skillsHeading = trimmed.match(/^(?:technical\s+)?skills\b[:\s-]*/i)
    if (skillsHeading) {
      inSkills = true
      const rest = trimmed.slice(skillsHeading[0].length).trim()
      if (!rest) {
        kept.push(line)
        continue
      }
      const parts = rest.split(/,|•|\|/).map((part) => part.trim()).filter(Boolean)
      const grounded = parts.filter((part) => sourceHas(source, part) && lineIsGrounded(source, part))
      if (grounded.length === 0) continue
      kept.push(`Skills: ${grounded.join(', ')}`)
      continue
    }

    if (inSkills || (/[,•|]/.test(trimmed) && toolsIn(trimmed).length > 0)) {
      const parts = trimmed.split(/,|•|\|/).map((part) => part.trim()).filter(Boolean)
      if (parts.length >= 2) {
        const grounded = parts.filter((part) => sourceHas(source, part) && lineIsGrounded(source, part))
        if (grounded.length === 0) continue
        kept.push(grounded.join(', '))
        continue
      }
    }

    if (toolsIn(trimmed).some((tool) => !sourceHas(source, tool))) continue

    if (!lineIsGrounded(source, trimmed)) continue

    // Drop a project/experience line whose distinctive words are absent from the source.
    const words = normalize(trimmed)
      .split(' ')
      .filter((word) => word.length > 4 && !/^(built|using|with|from|that|this|their|about)$/.test(word))
    if (words.length >= 3) {
      const hits = words.filter((word) => sourceHas(source, word)).length
      if (hits / words.length < 0.34) continue
    }

    kept.push(line)
  }

  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function groundedSkills(source: string, skills: string[]): string[] {
  return skills.filter((skill) => sourceHas(source, skill) && lineIsGrounded(source, skill))
}
