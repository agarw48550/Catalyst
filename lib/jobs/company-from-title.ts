/** Guess employer name from common title patterns when JSON-LD is missing. */

const SEE_LISTING = /^see listing$/i
const PLACEHOLDER_COMPANY = /^(?:company|unknown|n\/?a|employer on listing)$/i

const JOB_BOARD_NAME =
  /^(?:linked\s*in(?:\s+jobs?)?|glassdoor(?:\s+jobs?)?|indeed(?:\s+jobs?)?|jobstreet|naukri|internsg|mycareersfuture|jobicy|adzuna|jooble)$/i

const TEAM_OR_DEPARTMENT =
  /^(?:it(?:\s+applications?)?|hr|human resources|engineering|marketing|sales|finance|operations|design|product|legal|admin|administration|recruiting|talent)$/i

const ROLE_IN_PARENS =
  /^(?:intern(?:ship)?|graduate|remote|full[\s-]?time|part[\s-]?time|contract|singapore|india)$/i

export function isUnknownCompany(value: string | null | undefined): boolean {
  const trimmed = (value || '').trim()
  return !trimmed || SEE_LISTING.test(trimmed) || PLACEHOLDER_COMPANY.test(trimmed)
}

export function isJobBoardName(value: string | null | undefined): boolean {
  const trimmed = (value || '').replace(/\s+/g, ' ').trim()
  if (!trimmed) return false
  if (JOB_BOARD_NAME.test(trimmed)) return true
  return /^(?:linked\s*in|glassdoor|indeed)\b/i.test(trimmed)
}

function stripBoardSuffix(title: string): string {
  return title
    .replace(
      /\s*[|\-–—·]\s*(?:Linked\s*In(?:\s+Jobs?)?|Glassdoor|Indeed|InternSG|JobStreet|MyCareersFuture).*$/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim()
}

function parentheticalTeam(title: string): string | null {
  const match = title.match(/\(([^)]{2,60})\)\s*$/)
  return match?.[1]?.trim() || null
}

export function isTeamOrDepartmentName(value: string | null | undefined, title?: string | null): boolean {
  const name = (value || '').replace(/\s+/g, ' ').trim()
  if (!name) return false
  if (TEAM_OR_DEPARTMENT.test(name)) return true
  const paren = parentheticalTeam(stripBoardSuffix(title || ''))
  if (paren && paren.toLowerCase() === name.toLowerCase()) {
    const before = stripBoardSuffix(title || '').replace(/\s*\([^)]+\)\s*$/, '').trim()
    if (before.length >= 8 && !ROLE_IN_PARENS.test(paren)) return true
  }
  return false
}

export function companyFromTitle(title: string): string | null {
  const cleaned = stripBoardSuffix(title)
  if (!cleaned) return null

  const orgParen = cleaned.match(/^(.+?)\s*\(([^)]{2,60})\)\s*$/)
  if (orgParen) {
    const org = orgParen[1].trim()
    const paren = orgParen[2].trim()
    if (
      org.length >= 4 &&
      !ROLE_IN_PARENS.test(paren) &&
      (TEAM_OR_DEPARTMENT.test(paren) || isTeamOrDepartmentName(paren, cleaned) || org.split(/\s+/).length >= 2)
    ) {
      return org
    }
  }

  const patterns = [
    /\bat\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\s*$/,
    /\s[-–—|·]\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\s*$/,
  ]
  for (const pattern of patterns) {
    const match = cleaned.match(pattern)
    const candidate = match?.[1]?.trim()
    if (!candidate) continue
    if (/internship|graduate|software|engineering|analyst|intern|remote|full[\s-]?time/i.test(candidate)) {
      continue
    }
    if (isJobBoardName(candidate) || isTeamOrDepartmentName(candidate, cleaned)) continue
    if (candidate.length >= 2) return candidate
  }
  return null
}

function usableEmployer(value: string | null | undefined, title?: string | null): string {
  const trimmed = String(value || '').replace(/\s+/g, ' ').trim()
  if (isUnknownCompany(trimmed) || isJobBoardName(trimmed) || isTeamOrDepartmentName(trimmed, title)) {
    return ''
  }
  return trimmed
}

export function resolveCompanyName(input: {
  company?: string | null
  title?: string | null
  extracted?: string | null
}): string {
  const title = input.title || ''
  return (
    usableEmployer(input.extracted, title) ||
    usableEmployer(input.company, title) ||
    companyFromTitle(title) ||
    ''
  )
}
