/** Guess employer name from common title patterns when JSON-LD is missing. */

const SEE_LISTING = /^see listing$/i
const PLACEHOLDER_COMPANY =
  /^(?:company|unknown|n\/?a|employer on listing|\[phone hidden\]|\[email hidden\]|phone hidden|email hidden)$/i

const JOB_BOARD_NAME =
  /^(?:linked\s*in(?:\s+jobs?)?|glassdoor(?:\s+jobs?)?|indeed(?:\s+jobs?)?|jobstreet(?:\s+singapore)?|naukri|internsg|intern\s*sg|my\s*careers?\s*future(?:\s+singapore)?|mycareersfuture|jobicy|adzuna|jooble|seek(?:\s+singapore)?)$/i

const TEAM_OR_DEPARTMENT =
  /^(?:it(?:\s+applications?)?|hr|human resources|engineering|marketing|sales|finance|operations|design|product(?:\s+management)?|legal|admin|administration|recruiting|talent|software(?:\s+engineering)?)$/i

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

/** Lowercase + strip spaces so "My Careers Future" / "MyCareersFuture" match alike. */
export function normalizeBoardNameKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

const JOB_BOARD_NAME_KEYS = new Set(
  [
    'linkedin',
    'linkedinjobs',
    'glassdoor',
    'glassdoorjobs',
    'indeed',
    'indeedjobs',
    'jobstreet',
    'jobstreetsingapore',
    'naukri',
    'internsg',
    'mycareersfuture',
    'mycareersfuturesingapore',
    'jobicy',
    'adzuna',
    'jooble',
    'seek',
    'seeksingapore',
  ].map((key) => key)
)

export function isJobBoardName(value: string | null | undefined): boolean {
  const trimmed = (value || '').replace(/\s+/g, ' ').trim()
  if (!trimmed) return false
  if (JOB_BOARD_NAME.test(trimmed)) return true
  const key = normalizeBoardNameKey(trimmed)
  if (JOB_BOARD_NAME_KEYS.has(key)) return true
  if (
    key.startsWith('mycareersfuture') ||
    key.startsWith('linkedin') ||
    key.startsWith('jobstreet') ||
    key.startsWith('indeed') ||
    key.startsWith('glassdoor') ||
    key.startsWith('internsg')
  ) {
    return true
  }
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
  // Normalize Jobster/ATS underscore glue before any other title parsing.
  // Underscores that abut a dotted tech token are glue, not separators
  // (e.g. "_DC_.NET" → "DC.NET", not "DC .NET").
  let cleaned = stripBoardSuffix(
    String(title || '')
      .replace(/_+(?=\.)/g, '')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
  cleaned = cleaned.replace(/^Job Application for\s+/i, '')
  // "Doctor Anywhere hiring …" / "Block Tech (Netherlands) hiring …"
  cleaned = cleaned.replace(
    /^[A-Z][\w&.'’\-]+(?:\s+[A-Z][\w&.'’\-]+){0,5}(?:\s*\([^)]{2,40}\))?\s+hiring\s+/u,
    ''
  )
  cleaned = cleaned.replace(/\[(?:SG|Singapore|Remote|HYBRID|On[\s-]?site|Full[\s-]?time)\]\s*/gi, '')
  cleaned = cleaned.replace(/\s+Job\s+in\s+[A-Z][A-Za-z .'-]{1,48}\s*$/i, '')
  // "Online Data Analyst … at TELUS Digital ..." → drop trailing ellipsis before employer strip.
  cleaned = cleaned.replace(/\s*(?:\.{2,}|…)\s*$/u, '')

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

  // "Online Data Analyst (English Language) at TELUS Digital"
  cleaned = cleaned.replace(
    /\s+at\s+[A-Z][\w&.'’\-]+(?:\s+[A-Z][\w&.'’\-]+){0,6}(?:\s*[|\-–—·]\s*[A-Za-z][A-Za-z ,.'-]{0,40})?\s*$/u,
    ''
  )
  cleaned = cleaned.replace(/\s*(?:\.{2,}|…)\s*$/u, '')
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
  // Jobster / ATS req ids: "#1878", "Req 12345", trailing bare job numbers.
  cleaned = cleaned.replace(/\s*#\s*\d{2,}\b/g, '')
  cleaned = cleaned.replace(/\b(?:req(?:uisition)?|job)\s*#?\s*\d{3,}\b/gi, '')
  // "… Angular 7 to 8 yrs" / "… 5+ years" experience tails (after underscore→space).
  cleaned = cleaned.replace(/\b\d+\s*(?:to|[-–])\s*\d+\s*(?:years?|yrs?)\b/gi, '')
  cleaned = cleaned.replace(/\b\d+\s*\+?\s*(?:years?|yrs?)\b/gi, '')
  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim()
  cleaned = cleaned.replace(/[\s|·–—-]+$/g, '').trim()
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
  // Scrape artifacts: "Zscaler Back" / "Twilio Back" from a leftover Back link label.
  name = name.replace(/\s+Back$/i, '').trim()
  name = name
    .replace(
      /\s+(?:(?:senior|junior|entry[\s-]?level)\s+)?(?:software\s+)?(?:engineer(?:ing)?|developer|designer|analyst|intern(?:ship)?|graduate|marketing|backend|frontend|fullstack)\s*(?:intern)?$/i,
      ''
    )
    .trim()
  // Catch leftover "Back" after stripping "Backend Engineer"
  name = name.replace(/\s+Back$/i, '').trim()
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
  [/^gov\s*tech(?:\s+singapore)?$/i, 'GovTech'],
  [/^git\s*lab$/i, 'GitLab'],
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
  [/^advanced\s+energy$/i, 'Advanced Energy'],
  [/^razorpay(?:softwareprivatelimited)?$/i, 'Razorpay'],
  [/^zscaler$/i, 'Zscaler'],
  [/^twilio$/i, 'Twilio'],
  [/^freshworks$/i, 'Freshworks'],
  [/^bosch(?:\s+group)?$/i, 'Bosch'],
  [/^databricks$/i, 'Databricks'],
  [/^mongodb$/i, 'MongoDB'],
  [/^stripe\.?\s*we$/i, 'Stripe'],
  [/^j\.?\s*p\.?\s*morgan(?:\s+chase)?(?:\s+bank)?(?:\s+n\.?\s*a\.?)?$/i, 'JPMorgan Chase'],
  [/^jpmorgan(?:\s+chase)?(?:\s+bank)?(?:\s+n\.?\s*a\.?)?$/i, 'JPMorgan Chase'],
  [/^jobster(?:\s+private(?:\s+limited)?)?$/i, 'Jobster'],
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
  // All-lowercase multi-word brands from ATS slugs (advanced energy → Advanced Energy).
  if (letters.length >= 3 && letters === letters.toLowerCase() && /\s/.test(trimmed)) {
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

/** Prefer Greenhouse / Lever / Workday board slugs when the scrape truncated the brand. */
export function employerFromAtsUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    if (/advancedenergy\.com$/i.test(host) || /advanced-energy\.com$/i.test(host)) {
      return 'Advanced Energy'
    }
    if (/squarepoint-capital\.com$/i.test(host)) {
      return 'Squarepoint Capital'
    }
    let slug = ''
    if (host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io') {
      slug = parsed.searchParams.get('for') || parsed.pathname.match(/^\/([^/]+)\//)?.[1] || ''
    } else if (/lever\.co$/i.test(host)) {
      slug = parsed.pathname.match(/^\/([^/]+)\//)?.[1] || ''
    } else if (/myworkdayjobs\.com$/i.test(host)) {
      slug = parsed.pathname.match(/^\/([^/]+)\//)?.[1] || ''
    }
    slug = slug.trim()
    if (!slug || /^(?:embed|jobs?|postings?|v0)$/i.test(slug)) return null
    if (isJobBoardName(slug)) return null
    // squarepointcapital → Squarepoint Capital; advancedenergy → Advanced Energy
    let spaced = slug
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ')
      .replace(/([a-z])(\d)/gi, '$1 $2')
    if (!/\s/.test(spaced)) {
      spaced = spaced.replace(
        /^(advanced|squarepoint|byte|meta|open|general|pacific|global|united|digital|national|sea|grab|razor?)(energy|capital|systems?|technologies|technology|solutions|dynamics|networks?|labs?|group|corp|company|point)$/i,
        '$1 $2'
      )
    }
    spaced = spaced.replace(/\s+/g, ' ').trim()
    if (!spaced || spaced.length < 2) return null
    return normalizeKnownEmployer(spaced)
  } catch {
    return null
  }
}

export function resolveCompanyName(input: {
  company?: string | null
  title?: string | null
  extracted?: string | null
  url?: string | null
}): string {
  const title = input.title || ''
  const fromExtracted = usableEmployer(input.extracted, title)
  const fromCompany = usableEmployer(input.company, title)
  const fromTitle = companyFromTitle(title) || ''
  const fromUrl = usableEmployer(employerFromAtsUrl(input.url), title)
  const haystack = `${title} ${input.url || ''} ${input.extracted || ''} ${fromUrl || ''}`

  // Truncated scrape ("Energy") vs ATS slug / careers host ("Advanced Energy").
  if (/^energy$/i.test(fromCompany || fromExtracted || '')) {
    if (/advanced\s*energy|advancedenergy/i.test(haystack) || /^advanced\s+energy$/i.test(fromUrl || '')) {
      return 'Advanced Energy'
    }
  }

  // Truncated scrape ("Energy") vs ATS slug ("Advanced Energy") — trust the longer URL brand.
  if (fromUrl) {
    const companyKey = normalizeBoardNameKey(fromCompany || fromExtracted || '')
    const urlKey = normalizeBoardNameKey(fromUrl)
    if (
      !companyKey ||
      (companyKey.length <= 8 && urlKey.includes(companyKey) && urlKey.length > companyKey.length + 2)
    ) {
      return fromUrl
    }
  }

  return fromExtracted || fromCompany || fromTitle || fromUrl || ''
}
