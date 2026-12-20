/** Guess employer name from common title patterns when JSON-LD is missing. */

const SEE_LISTING = /^see listing$/i
const PLACEHOLDER_COMPANY =
  /^(?:company|unknown|n\/?a|employer on listing|\[phone hidden\]|\[email hidden\]|phone hidden|email hidden)$/i

const JOB_BOARD_NAME =
  /^(?:linked\s*in(?:\s+jobs?)?|glassdoor(?:\s+jobs?)?|indeed(?:\s+jobs?)?|jobstreet(?:\s+singapore)?|naukri|internsg|intern\s*sg|my\s*careers?\s*future(?:\s+singapore)?|mycareersfuture|jobicy|adzuna|jooble|seek(?:\s+singapore)?)$/i

const TEAM_OR_DEPARTMENT =
  /^(?:it(?:\s+applications?)?|hr|human resources|engineering|marketing|sales|finance|operations|design|product|legal|admin|administration|recruiting|talent)$/i

const ROLE_IN_PARENS =
  /^(?:intern(?:ship)?|graduate|remote|full[\s-]?time|part[\s-]?time|contract|singapore|india)$/i

const ROLE_PHRASE =
  /\b(?:intern(?:ship)?|engineer(?:ing)?|developer|designer|analyst|scientists?|marketing|software|data\s+scientists?|graduate|assistant|associate|manager|specialist|coordinator|executive)\b/i

const ROLE_SUFFIX =
  /\s*[-–—|·]\s*(?:(?:senior|junior|entry[\s-]?level)\s+)?(?:software\s+)?(?:engineer(?:ing)?|developer|designer|analyst|scientist|intern(?:ship)?|graduate|marketing|manager|assistant|associate|specialist|coordinator|executive).*$/i

const REDACTED_OR_HIDDEN = /\[(?:phone|email|contact)\s+hidden\]/i

export function isUnknownCompany(value: string | null | undefined): boolean {
  const trimmed = (value || '').replace(/\s+/g, ' ').trim()
  if (!trimmed) return true
  if (SEE_LISTING.test(trimmed) || PLACEHOLDER_COMPANY.test(trimmed)) return true
  if (REDACTED_OR_HIDDEN.test(trimmed)) return true
  // JobStreet SERP crumbs: employer parsed as "Dec 2026"
  if (/^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2}$/i.test(trimmed)) {
    return true
  }
  return false
}

export function isJobBoardName(value: string | null | undefined): boolean {
  const trimmed = (value || '').replace(/\s+/g, ' ').trim()
  if (!trimmed) return false
  if (JOB_BOARD_NAME.test(trimmed)) return true
  if (/^(?:linked\s*in|glassdoor|indeed|jobstreet|internsg|my\s*careers?\s*future)\b/i.test(trimmed)) {
    return true
  }
  return false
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

/** Strip Greenhouse/ATS/Glassdoor chrome and trailing location suffixes from card titles. */
export function listingDisplayTitle(title: string): string {
  let cleaned = stripBoardSuffix(String(title || '').replace(/\s+/g, ' ').trim())
  cleaned = cleaned.replace(/^Job Application for\s+/i, '')
  // "Doctor Anywhere hiring …" / "Block Tech (Netherlands) hiring …"
  cleaned = cleaned.replace(
    /^[A-Z][\w&.'’\-]+(?:\s+[A-Z][\w&.'’\-]+){0,5}(?:\s*\([^)]{2,40}\))?\s+hiring\s+/u,
    ''
  )
  cleaned = cleaned.replace(/\[(?:SG|Singapore|Remote|HYBRID|On[\s-]?site|Full[\s-]?time)\]\s*/gi, '')
  cleaned = cleaned.replace(/\s+Job\s+in\s+[A-Z][A-Za-z .'-]{1,48}\s*$/i, '')

  // "Centre for Strategic Infocomm Technologies - Software Engineer Intern (…)"
  // "Activate Interactive Pte Ltd - Intern - Software Engineering Intern"
  const employerDash = cleaned.match(/^(.+?)\s*[-–—]\s+(.+)$/)
  if (employerDash) {
    const left = employerDash[1].trim()
    const right = employerDash[2].trim()
    if (
      looksLikeRole(right) &&
      !looksLikeRole(left) &&
      left.length >= 3 &&
      right.length >= 6 &&
      !/^(?:intern(?:ship)?|junior|senior|entry)$/i.test(left)
    ) {
      cleaned = right
    }
  }

  // "Intern - Software Engineering Intern" → "Software Engineering Intern"
  cleaned = cleaned.replace(/^(?:intern(?:ship)?\s*[-–—·|:]\s*)+(?=.*\bintern)/i, '')
  cleaned = cleaned.replace(/\b(intern(?:ship)?)\s*[-–—·|:]\s+\1\b/gi, '$1')

  // "Internship - AI … at Infineon Technologies — Singapore"
  cleaned = cleaned.replace(
    /\s+at\s+[A-Z][\w&.'’\-]+(?:\s+[A-Z][\w&.'’\-]+){0,6}(?:\s*[|\-–—·]\s*[A-Za-z][A-Za-z ,.'-]{0,40})?\s*$/u,
    ''
  )
  cleaned = cleaned.replace(/\s*[|\-–—·]\s*20\d{2}\s*$/i, '')
  cleaned = cleaned.replace(
    /\s*[|\-–—·]\s*(?:Internship|Full[\s-]?time|Part[\s-]?time|Contract)(?:\s*[|\-–—·]\s*Summer\s*'?\d{2,4})?\s*$/i,
    ''
  )
  cleaned = cleaned.replace(/\s*[|\-–—·]\s*Summer\s*'?\d{2,4}\s*$/i, '')
  // Strip locations after year/season tails so "Role – Singapore – 2027" cleans fully.
  cleaned = cleaned.replace(
    /\s*[|\-–—·]\s*(?:Singapore|India|Remote|Hong Kong|United States|United Kingdom|APAC|EMEA|ASEAN)(?:\s*,\s*(?:Singapore|India))?\s*$/i,
    ''
  )
  cleaned = cleaned.replace(
    /\s*[|\-–—·,]\s*([A-Za-z][A-Za-z .']{1,40})\s*[|\-–—·,]\s*\1\s*$/i,
    ''
  )
  cleaned = cleaned.replace(/\s*[|\-–—·]\s*Singapore\s*,\s*Singapore\s*$/i, '')
  cleaned = cleaned.replace(/\s+in\s+Singapore(?:\s*,\s*Singapore)?\s*$/i, '')
  cleaned = cleaned.replace(
    /\s+in\s+(?:APAC|EMEA|ASEAN|Asia[\s-]?Pacific|SEA|Southeast Asia|Asia)\s*$/i,
    ''
  )
  // Keep team suffixes like "(IT Applications)" — they distinguish CSIT tracks.
  // Only strip location / employment-type parens.
  cleaned = cleaned.replace(/\s*\((?:Remote|Singapore|SG|Full[\s-]?time|Part[\s-]?time|Hybrid)\)\s*$/i, '')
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
  if (REDACTED_OR_HIDDEN.test(name)) return ''

  // "Singapore - 2027 at Squarepoint Capital · Singapore" → Squarepoint Capital
  const atEmployer = name.match(
    /\bat\s+([A-Z][\w&.'’\-]+(?:\s+[A-Z][\w&.'’\-]+){0,5})(?:\s*[·|].*)?$/u
  )
  if (atEmployer?.[1]) {
    name = atEmployer[1].trim()
  } else {
    name = name
      .replace(/^(?:singapore|india|remote)(?:\s*[-–—,·]\s*20\d{2})?\s*/i, '')
      .replace(/\s*[·|]\s*(?:singapore|india|remote)\s*$/i, '')
      .trim()
  }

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
  [/^squarepoint(?:\s+capital)?$/i, 'Squarepoint Capital'],
  [/^garena$/i, 'Garena'],
  [/^ez[\s-]?link(?:\s+pte\.?\s*ltd\.?)?$/i, 'EZ-Link'],
  [/^hcl\s*tech(?:nolog(?:y|ies))?$/i, 'HCLTech'],
  [/^dbs(?:\s+bank)?$/i, 'DBS Bank'],
  [/^telus$/i, 'TELUS'],
  [/^telus\s+digital$/i, 'TELUS Digital'],
  [/^csit$/i, 'CSIT'],
  [/^ncs$/i, 'NCS'],
  [/^grab$/i, 'Grab'],
  [/^visa$/i, 'Visa'],
  [/^ocbc(?:\s+bank)?$/i, 'OCBC'],
  [/^six(?:\s+group)?$/i, 'SIX'],
]

/** Token → display form for known acronyms (never title-cased). */
const EMPLOYER_TOKEN_ACRONYMS: Record<string, string> = {
  dso: 'DSO',
  csit: 'CSIT',
  ncs: 'NCS',
  ibm: 'IBM',
  aws: 'AWS',
  dbs: 'DBS',
  uob: 'UOB',
  ocbc: 'OCBC',
  sit: 'SIT',
  ntu: 'NTU',
  nus: 'NUS',
  smu: 'SMU',
  sutd: 'SUTD',
  imda: 'IMDA',
  mas: 'MAS',
  moe: 'MOE',
  hdb: 'HDB',
  lta: 'LTA',
  pub: 'PUB',
  sap: 'SAP',
  ey: 'EY',
  kpmg: 'KPMG',
  pwc: 'PwC',
  ai: 'AI',
  ml: 'ML',
  six: 'SIX',
  hcl: 'HCL',
  hcltech: 'HCLTech',
  ntt: 'NTT',
  telus: 'TELUS',
}

/** Short all-caps brands that should stay uppercase. */
const EMPLOYER_ACRONYMS = new Set(Object.values(EMPLOYER_TOKEN_ACRONYMS).map((v) => v.toUpperCase()))

function titleCaseWord(word: string): string {
  if (!word) return word
  if (/^(?:pte|ltd|llc|inc|co)\.?$/i.test(word)) {
    return word.replace(/\./g, '').replace(/^[a-z]/i, (c) => c.toUpperCase())
  }
  const key = word.replace(/[^A-Za-z0-9*]/g, '').toLowerCase()
  if (EMPLOYER_TOKEN_ACRONYMS[key]) return EMPLOYER_TOKEN_ACRONYMS[key]
  if (EMPLOYER_ACRONYMS.has(word.toUpperCase())) return word.toUpperCase()
  // Keep short all-caps tokens (NTT, IBM) — brand remaps like GRAB/VISA run earlier.
  if (/^[A-Z]{2,4}$/.test(word)) return word
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

function rewriteEmployerTokens(value: string, forceTitleCase: boolean): string {
  return value
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part)) return part
      const key = part.replace(/[^A-Za-z0-9*]/g, '').toLowerCase()
      if (EMPLOYER_TOKEN_ACRONYMS[key]) return EMPLOYER_TOKEN_ACRONYMS[key]
      if (forceTitleCase) return titleCaseWord(part)
      // Mixed/title input: still rewrite acronym tokens like Ai → AI, Dbs → DBS.
      if (/^[A-Za-z][a-z]*$/i.test(part) && EMPLOYER_TOKEN_ACRONYMS[part.toLowerCase()]) {
        return EMPLOYER_TOKEN_ACRONYMS[part.toLowerCase()]
      }
      return part
    })
    .join('')
}

/** Title-case shouting employers (GRAB → Grab) while keeping known acronyms. */
export function formatEmployerCasing(value: string): string {
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (!trimmed) return ''
  for (const [pattern, label] of KNOWN_EMPLOYER_FIXES) {
    if (pattern.test(trimmed)) return label
  }
  const letters = trimmed.replace(/[^A-Za-z]/g, '')
  const compact = trimmed.replace(/[\s.]/g, '').toUpperCase()
  if (EMPLOYER_TOKEN_ACRONYMS[trimmed.replace(/[\s.]/g, '').toLowerCase()]) {
    return EMPLOYER_TOKEN_ACRONYMS[trimmed.replace(/[\s.]/g, '').toLowerCase()]
  }
  if (EMPLOYER_ACRONYMS.has(compact) || EMPLOYER_ACRONYMS.has(trimmed.toUpperCase())) {
    return trimmed.toUpperCase() === 'A*STAR' ? 'A*STAR' : compact.length <= 6 ? compact : trimmed
  }
  // All-caps (or mostly caps) multi-letter names → Title Case + acronym tokens.
  if (letters.length >= 3 && letters === letters.toUpperCase()) {
    return rewriteEmployerTokens(trimmed, true)
  }
  return rewriteEmployerTokens(trimmed, false)
}

export function normalizeKnownEmployer(value: string): string {
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (!trimmed) return ''
  for (const [pattern, label] of KNOWN_EMPLOYER_FIXES) {
    if (pattern.test(trimmed)) return label
  }
  // MicroagilityServices / Microagility Services
  if (/^microagility\b/i.test(trimmed)) {
    return formatEmployerCasing(trimmed.replace(/^microagility/i, 'Micro Agility'))
  }
  if (/^dso\b/i.test(trimmed) && /lab/i.test(trimmed)) {
    return 'DSO National Laboratories'
  }
  return formatEmployerCasing(trimmed)
}

export function companyFromTitle(title: string): string | null {
  // Parse from board-stripped title only — do not use listingDisplayTitle here,
  // because that removes "at Employer" / "X hiring" clues we need for extraction.
  const cleaned = stripBoardSuffix(title)
  if (!cleaned) return null

  const hiring = cleaned.match(
    /^([A-Z][\w&.'’\-]+(?:\s+[A-Z][\w&.'’\-]+){0,5})(?:\s*\(([^)]{2,40})\))?\s+hiring\b/iu
  )
  if (hiring?.[1] && !looksLikeRole(hiring[1]) && !isJobBoardName(hiring[1])) {
    return stripRoleFromCompany(hiring[1])
  }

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

  const patterns = [
    /\bat\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})(?:\s*[|\-–—·].*)?$/,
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
  let trimmed = stripRoleFromCompany(String(value || '').replace(/\s+/g, ' ').trim())
  if (isUnknownCompany(trimmed) || isJobBoardName(trimmed) || isTeamOrDepartmentName(trimmed, title)) {
    return ''
  }
  if (REDACTED_OR_HIDDEN.test(trimmed)) return ''
  // Reject location/date / season fragments that leaked in as employer.
  if (/^(?:singapore|india|remote|netherlands|holland)(?:\s*[-–]\s*20\d{2})?$/i.test(trimmed)) return ''
  if (/^(?:summer|winter|spring|autumn|fall)\s+'?\d{2,4}\b/i.test(trimmed)) return ''
  if (/\b(?:summer|winter|spring|autumn|fall)\s+'?\d{2,4}\b/i.test(trimmed)) return ''
  if (looksLikeRole(trimmed) && trimmed.split(/\s+/).length <= 4) return ''

  // "Google Cloud Storage Google" → "Google" when the brand repeats around a product unit.
  const tokens = trimmed.split(/\s+/).filter(Boolean)
  if (
    tokens.length >= 3 &&
    tokens[0].toLowerCase() === tokens[tokens.length - 1].toLowerCase() &&
    tokens.slice(1, -1).every((token) =>
      /^(?:cloud|storage|platform|ads|labs?|research|group|services?)$/i.test(token)
    )
  ) {
    trimmed = tokens[0]
  }

  return normalizeKnownEmployer(trimmed)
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
