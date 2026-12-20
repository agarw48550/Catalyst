/** Guess employer name from common title patterns when JSON-LD is missing. */

const SEE_LISTING = /^see listing$/i
const PLACEHOLDER_COMPANY = /^(?:company|unknown|n\/?a|employer on listing)$/i

const JOB_BOARD_NAME =
  /^(?:linked\s*in(?:\s+jobs?)?|glassdoor(?:\s+jobs?)?|indeed(?:\s+jobs?)?|jobstreet|naukri|internsg|mycareersfuture|jobicy|adzuna|jooble)$/i

const TEAM_OR_DEPARTMENT =
  /^(?:it(?:\s+applications?)?|hr|human resources|engineering|marketing|sales|finance|operations|design|product|legal|admin|administration|recruiting|talent)$/i

const ROLE_IN_PARENS =
  /^(?:intern(?:ship)?|graduate|remote|full[\s-]?time|part[\s-]?time|contract|singapore|india)$/i

const ROLE_PHRASE =
  /\b(?:intern(?:ship)?|engineer(?:ing)?|developer|designer|analyst|marketing|software|graduate|assistant|associate|manager|specialist|coordinator|executive)\b/i

const ROLE_SUFFIX =
  /\s*[-–—|·]\s*(?:(?:senior|junior|entry[\s-]?level)\s+)?(?:software\s+)?(?:engineer(?:ing)?|developer|designer|analyst|intern(?:ship)?|graduate|marketing|manager|assistant|associate|specialist|coordinator|executive).*$/i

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

/** Strip job-board suffixes from listing titles for display and parsing. */
export function stripBoardSuffix(title: string): string {
  return title
    .replace(
      /\s*[|\-–—·]\s*(?:Linked\s*In(?:\s+Jobs?)?|Glassdoor(?:\s+Jobs?)?|Indeed(?:\s+Jobs?)?|InternSG|JobStreet|MyCareersFuture|eFinancialCareers).*$/i,
      ''
    )
    .replace(/\s+[|\-–—·]\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Strip Greenhouse/ATS chrome and repeated location suffixes from card titles. */
export function listingDisplayTitle(title: string): string {
  let cleaned = stripBoardSuffix(String(title || '').replace(/\s+/g, ' ').trim())
  cleaned = cleaned.replace(/^Job Application for\s+/i, '')
  // "Intern Software Developer – Singapore – 2027 at Squarepoint Capital"
  cleaned = cleaned.replace(/\s+at\s+[A-Z][\w&.'’\-]+(?:\s+[A-Z][\w&.'’\-]+){0,6}\s*$/u, '')
  // "Role — Singapore, Singapore" / "Role - Singapore - Singapore"
  cleaned = cleaned.replace(
    /\s*[|\-–—·,]\s*([A-Za-z][A-Za-z .']{1,40})\s*[|\-–—·,]\s*\1\s*$/i,
    ' – $1'
  )
  cleaned = cleaned.replace(/\s*[|\-–—·]\s*Singapore\s*,\s*Singapore\s*$/i, ' – Singapore')
  return cleaned.replace(/\s+/g, ' ').trim()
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

function looksLikeRole(value: string): boolean {
  return ROLE_PHRASE.test(value)
}

/** Drop trailing or leading job-title fragments stuck onto an employer name. */
export function stripRoleFromCompany(value: string): string {
  let name = value.replace(/\s+/g, ' ').trim()
  if (!name) return ''
  name = name.replace(ROLE_SUFFIX, '').trim()
  name = name
    .replace(
      /\s+(?:(?:senior|junior|entry[\s-]?level)\s+)?(?:software\s+)?(?:engineer(?:ing)?|developer|designer|analyst|intern(?:ship)?|graduate|marketing)\s*(?:intern)?$/i,
      ''
    )
    .trim()
  // "Information Dso National Laboratories" → drop leading role word(s).
  name = name
    .replace(
      /^(?:(?:senior|junior|entry[\s-]?level|information|systems?|software|data|digital|cyber|security|research|product|marketing|business)\s+)+(?=[A-Z])/i,
      ''
    )
    .trim()
  return normalizeKnownEmployer(name)
}

const KNOWN_EMPLOYER_FIXES: Array<[RegExp, string]> = [
  [/^dso(?:\s+national(?:\s+laborator(?:y|ies))?)?$/i, 'DSO National Laboratories'],
  [/^micro\s*agility(?:\s+services?)?$/i, 'Micro Agility Services'],
  [/^a\s*\*?\s*star$/i, 'A*STAR'],
  [/^gov\s*tech$/i, 'GovTech'],
]

export function normalizeKnownEmployer(value: string): string {
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (!trimmed) return ''
  for (const [pattern, label] of KNOWN_EMPLOYER_FIXES) {
    if (pattern.test(trimmed)) return label
  }
  // MicroagilityServices / Microagility Services
  if (/^microagility\b/i.test(trimmed)) {
    return trimmed.replace(/^microagility/i, 'Micro Agility')
  }
  if (/^dso\b/i.test(trimmed) && /lab/i.test(trimmed)) {
    return 'DSO National Laboratories'
  }
  return trimmed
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
      return stripRoleFromCompany(org)
    }
  }

  const dashed = cleaned.match(/^(.+?)\s*[-–—|·]\s+(.+)$/)
  if (dashed) {
    const left = dashed[1].trim()
    const right = dashed[2].trim()
    if (looksLikeRole(right) && !looksLikeRole(left) && left.length >= 2) {
      return stripRoleFromCompany(left)
    }
    if (looksLikeRole(left) && !looksLikeRole(right) && right.length >= 2 && !isJobBoardName(right)) {
      return stripRoleFromCompany(right)
    }
  }

  // Leading employer before a role phrase: "NCS Marketing Intern"
  const leading = cleaned.match(
    /^([A-Z][A-Za-z0-9&.\'-]{1,40}(?:\s+[A-Z][A-Za-z0-9&.\'-]{1,30}){0,3})\s+(?=(?:software|marketing|data|product|design|full[\s-]?stack|frontend|backend|graphic).*\b(?:intern|engineer|analyst|developer|designer)\b|\b(?:intern|internship|engineer|analyst|developer|designer)\b)/
  )
  if (leading?.[1] && !looksLikeRole(leading[1]) && !isJobBoardName(leading[1])) {
    return stripRoleFromCompany(leading[1])
  }

  const hiring = cleaned.match(
    /^([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,5})\s+hiring\b/i
  )
  if (hiring?.[1] && !looksLikeRole(hiring[1]) && !isJobBoardName(hiring[1])) {
    return stripRoleFromCompany(hiring[1])
  }

  const patterns = [
    /\bat\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\s*$/,
    /\s[-–—|·]\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\s*$/,
  ]
  for (const pattern of patterns) {
    const match = cleaned.match(pattern)
    const candidate = match?.[1]?.trim()
    if (!candidate) continue
    if (looksLikeRole(candidate)) continue
    if (isJobBoardName(candidate) || isTeamOrDepartmentName(candidate, cleaned)) continue
    if (candidate.length >= 2) return stripRoleFromCompany(candidate)
  }
  return null
}

function usableEmployer(value: string | null | undefined, title?: string | null): string {
  const trimmed = stripRoleFromCompany(String(value || '').replace(/\s+/g, ' ').trim())
  if (isUnknownCompany(trimmed) || isJobBoardName(trimmed) || isTeamOrDepartmentName(trimmed, title)) {
    return ''
  }
  if (looksLikeRole(trimmed) && trimmed.split(/\s+/).length <= 4) return ''
  return trimmed
}

export function resolveCompanyName(input: {
  company?: string | null
  title?: string | null
  extracted?: string | null
  url?: string | null
}): string {
  const title = input.title || ''
  return (
    usableEmployer(input.extracted, title) ||
    usableEmployer(input.company, title) ||
    companyFromTitle(title) ||
    ''
  )
}
