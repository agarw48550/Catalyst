import removeMarkdown from 'remove-markdown'

export function stripHtml(value: string, options: { preserveBreaks?: boolean } = {}): string {
  let text = value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits)))
  if (options.preserveBreaks) {
    text = text.replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n')
  } else {
    text = text.replace(/\s+/g, ' ')
  }
  return text.trim()
}

const EMAIL =
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const PHONE = /\+?\d[\d\s().-]{6,}\d/g

const BOILERPLATE_PATTERNS: RegExp[] = [
  /\bLoading[….]*\s*/gi,
  // Orphan confirmation left after "Loading…" / skeleton strip
  /\bYes\.\s+/gi,
  /\b(?:Upskill|Recommended courses?|Build the skills for this role)\b[\s\S]*?(?:Enrol|Enroll)\s*(?:→|->)?/gi,
  // Course cards often omit the Coursera label: "…Certificate· Enrol Duke … Beginner· Enrol"
  /\b(?:[A-Z][A-Za-z0-9&+]+\s+){0,8}(?:Full[\s-]?Stack\s+)?[A-Za-z0-9&+\s/-]{0,80}?(?:Professional\s+)?Certificate(?:\s+Professional\s+Certificate)?/gi,
  /[^.!?\n]*(?:Enrol|Enroll)\b[^.!?\n]*[.!?]?/gi,
  /\b(?:Beginner|Intermediate|Advanced)\s*[·•|]?\s*/gi,
  /\bCoursera\b[^\n]*/gi,
  /\bUdemy\b[^\n]*/gi,
  /\bLinkedIn Learning\b[^\n]*/gi,
  // Round 9 page chrome phrases (structural extract also drops these)
  /\bSign in to tailor your resume\b/gi,
  /\b\d+\s+Visits\s*\|\s*\d+\s+Applicants\b/gi,
  /\bRegister or Login to apply\b/gi,
  /\b\d+[dhwmy]\s+ago(?:,?\s*from\s+[A-Za-z0-9]+)?/gi,
  /\b\d+\s+(?:year|yr|month|mo|week|wk|day)s?\s+ago\b/gi,
  /\bView or apply(?: for(?: this)? job)?\b/gi,
  /\bfrom Prosple\b/gi,
  /\bHome\s+(?:Internship|Apprenticeship|Graduate(?:\s+job)?|Companies|Jobs|Work)\b(?:\s+(?:Internship|Apprenticeship|Graduate(?:\s+job)?|Companies|Jobs|Work|…|\.\.\.))*/gi,
  /\bWork\s*>\s*Internships?\s*>\s*/gi,
  /\bFrequently asked questions\b/gi,
  /\bJava Programming and Software Engineering Fundamentals\b/gi,
  /\b(?:Seniority level|Employment type|Job function|Industries)\b[^.]*(?:[.!]|$)/gi,
  /\b(?:How long is the internship|What (?:is|are) the (?:role|hours|requirements))\b[:?.!\s·|]*/gi,
  // Orphaned FAQ answer fragments left after the question was stripped
  /(?:^|[.!?]\s*):+\s+/g,
  /^\s*[·•]+\s*/g,
]

/** Social networks and teen-unsafe personal-post hosts (jobs paths on LinkedIn stay allowed). */
const BLOCKED_HOST =
  /(?:^|\.)(?:facebook|fb|instagram|twitter|x|tiktok|threads|snapchat)\.com\b|(?:^|\.)(?:facebook|fb)\.com\b|(?:^|\.)t\.co\b|(?:^|\.)barristery\.in\b|(?:^|\.)(?:apply\.)?jobnewspost\.com\b|(?:^|\.)papercutsg\.com\b/i

const BLOCKED_PATH =
  /linkedin\.com\/(?:posts|feed|pulse|in\/|recent-activity)/i

/** Search-results / index pages that are not a single job posting. */
const SEARCH_INDEX_URL =
  /indeed\.[^/]+\/q-[^/]*jobs\.html|\/jobs\?[^#]*\bq=|linkedin\.com\/jobs\/search|glassdoor\.[^/]+\/(?:Job\/)?(?:jobs-)?SRCH_|indeed\.[^/]+\/jobs\b|glassdoor\.[^/]+\/Job\/jobs\.htm|\/jobsearch\b|\/search\/?\?(?:[^#]*\b(?:q|query|keywords)=)|jobstreet\.[^/]+\/(?:[^/?#]+-)?jobs(?:\/|$)|jobstreet\.[^/]+\/(?:en\/)?job-search|\/jobs-in-[^/?#]+/i

/** Dedicated posting URLs — never treat these as SERP / aggregator indexes. */
export function isDedicatedJobPostingUrl(url: string): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    const path = parsed.pathname.replace(/\/+$/, '') || '/'
    if (/linkedin\.com$/i.test(host) && /\/jobs\/view\//i.test(path)) return true
    if (/jobs\.lever\.co$/i.test(host) && path.split('/').filter(Boolean).length >= 2) return true
    if (/jobs\.smartrecruiters\.com$/i.test(host) && path.split('/').filter(Boolean).length >= 2) {
      return true
    }
    if (/jobs\.ashbyhq\.com$/i.test(host) && path.split('/').filter(Boolean).length >= 2) return true
    if (/himalayas\.app$/i.test(host) && /\/companies\/[^/]+\/jobs\//i.test(path)) return true
    if (/(?:boards|job-boards)\.greenhouse\.io$/i.test(host)) {
      if (/\/jobs\/\d+/i.test(path)) return true
      if (/\/embed\/job_app/i.test(path) && parsed.searchParams.get('token')) return true
    }
    // Squarepoint careers deep-link with gh_jid is a real posting, not a board root.
    if (
      /squarepoint-capital\.com$/i.test(host) &&
      /\/open-opportunities\/?$/i.test(path) &&
      (parsed.searchParams.get('gh_jid') || parsed.searchParams.get('id'))
    ) {
      return true
    }
    if (/mycareersfuture\.gov\.sg$/i.test(host) && /\/job\//i.test(path)) return true
    if (/jobstreet\./i.test(host) && /\/job\//i.test(path) && !/-jobs(?:\/|$)/i.test(path)) return true
    if (/internsg\.com$/i.test(host) && /\/job\//i.test(path)) return true
    if (/internshala\.com$/i.test(host) && /\/(?:internship|job)\/detail\//i.test(path)) return true
    return false
  } catch {
    return /linkedin\.com\/jobs\/view\//i.test(url)
  }
}

/** Board roots / marketing homes that are not a single job posting. */
export function isBoardHomepageUrl(url: string): boolean {
  if (!url) return false
  if (isDedicatedJobPostingUrl(url)) return false
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    const path = parsed.pathname.replace(/\/+$/, '') || '/'
    const bare = path === '/' || path === ''
    if (/mycareersfuture\.gov\.sg$/i.test(host) && (bare || /^\/(?:home|search)?$/i.test(path))) {
      return true
    }
    if (/jobstreet\./i.test(host) && (bare || /^\/(?:en|sg)?$/i.test(path))) return true
    if (/linkedin\.com$/i.test(host) && (bare || /^\/(?:jobs)?$/i.test(path))) return true
    if (/indeed\./i.test(host) && bare) return true
    if (/internsg\.com$/i.test(host) && (bare || /^\/(?:jobs)?$/i.test(path))) return true
    if (/glassdoor\./i.test(host) && bare) return true
    return false
  } catch {
    return false
  }
}

const SPAM_TITLE =
  /\bhiring\s+alert\b|[»>]\s*apply\s+today\b|\bapply\s+now!\s*$/i

const COURSE_AGGREGATOR_TITLE =
  /\b(?:launched\s+free|free\s+(?:data|online)\s+.*?internship|online\s+internship.*?course|-\s*course\s*jo)\b/i

/**
 * Convert scraped markdown/HTML into plain text safe for job cards.
 * Uses remove-markdown, then fixes mid-string headings, escapes, and page junk
 * that ATX parsers miss when `#` appears mid-line.
 */
export function cleanListingText(value: string): string {
  if (!value) return ''
  let text = stripHtml(value, { preserveBreaks: true })
  text = text.replace(/\r\n?/g, '\n')
  // Protect C# / F# before markdown strippers treat `#` as a heading marker.
  text = text.replace(/\b([CF])#(?=[\s),./-]|$)/gi, '§§$1SHARP§§')
  text = removeMarkdown(text, { stripListLeaders: true, useImgAltText: true, gfm: true })
  // Unescape markdown backslashes: "\ Squarepoint" / "\# heading"
  text = text.replace(/\\([\\`*_{}[\]()#+.!|>-])/g, '$1')
  text = text.replace(/\\+/g, ' ')
  // Mid-string or leftover heading markers / list junk
  text = text.replace(/#+\s*/g, ' ')
  text = text.replace(/§§([CF])SHARP§§/gi, '$1#')
  // Repair titles that lost `#` from earlier sanitizers: "Software Engineer (C )"
  text = text.replace(/\(([CF])\s*\)/gi, '($1#)')
  text = text.replace(/\[\.{0,3}\]/g, ' ')
  text = text.replace(/[*_]{1,2}/g, '')
  text = text.replace(/(^|\n)\s*[-*+]\s+/g, '$1')
  text = text.replace(/[→⟶]/g, ' ')
  for (const pattern of BOILERPLATE_PATTERNS) {
    text = text.replace(pattern, ' ')
  }
  text = redactContactDetails(text)
  // Repair glued InternSG headings such as "About UsInnovate".
  text = repairGluedWords(text)
  return text.replace(/\s+/g, ' ').trim()
}

/** Fix camelCase joins and common lowercase glue such as "ourlow latency". */
export function repairGluedWords(value: string): string {
  let text = value.replace(/([a-z])([A-Z])/g, '$1 $2')
  text = text.replace(
    /\b(our|the|a|an|to|for|with|from|and|or|in|on|of|its|their)(low|high|new|next|best|first|last|own|full|real)\b/gi,
    '$1 $2'
  )
  text = text.replace(
    /\b([a-z]{2,})(latency|throughput|internship|attachment|shadowing|bandwidth|availability)\b/gi,
    '$1 $2'
  )
  return text
}

export function redactContactDetails(value: string): string {
  return value
    .replace(EMAIL, '[email hidden]')
    .replace(PHONE, (match) => {
      const digits = match.replace(/\D/g, '')
      // Avoid eating years / salaries / IDs with few digits
      if (digits.length < 8) return match
      return '[phone hidden]'
    })
}

export function isBlockedListingHost(url: string): boolean {
  if (!url) return true
  let host = ''
  let path = ''
  try {
    const parsed = new URL(url)
    host = parsed.hostname.replace(/^www\./i, '')
    path = `${parsed.hostname}${parsed.pathname}`
  } catch {
    return BLOCKED_HOST.test(url) || BLOCKED_PATH.test(url)
  }
  if (BLOCKED_HOST.test(host)) return true
  if (BLOCKED_PATH.test(path)) return true
  return false
}

export function isSearchIndexUrl(url: string): boolean {
  if (!url) return false
  // LinkedIn /jobs/view/… is a real posting, not a SERP.
  if (isDedicatedJobPostingUrl(url)) return false
  if (isBoardHomepageUrl(url)) return true
  try {
    const parsed = new URL(url)
    const target = `${parsed.hostname}${parsed.pathname}${parsed.search}`
    return SEARCH_INDEX_URL.test(target) || SEARCH_INDEX_URL.test(url)
  } catch {
    return SEARCH_INDEX_URL.test(url)
  }
}

export function looksLikeUnsafeOrNonListing(input: {
  title: string
  url: string
  description?: string
}): boolean {
  const title = input.title || ''
  const description = input.description || ''
  const url = input.url || ''
  if (isBlockedListingHost(url)) return true
  if (isSearchIndexUrl(url)) return true
  if (SPAM_TITLE.test(title)) return true
  if (COURSE_AGGREGATOR_TITLE.test(title)) return true
  if (/\bon\s+facebook\b/i.test(title) || /\bon\s+instagram\b/i.test(title)) return true
  if (/\bREMOTE\s+RECRUITMENT\b/i.test(title) && /facebook/i.test(title)) return true
  if (/apply\s+online/i.test(title) && /job\s*20\d{2}/i.test(title)) return true
  if (/\/(?:blog|guides?|articles?|videos?|playlist|course|courses)\b/i.test(url)) return true
  const haystack = `${title} ${url} ${description}`
  if (
    /\b(guide|round[- ]?up|playlist|how\s+to|top\s+\d+|best\s+\d+|newsletter|webinar|podcast|career\s+advice)\b/i.test(
      haystack
    )
  ) {
    return true
  }
  if (EMAIL.test(description) && /facebook|recruitment|gmail/i.test(`${title} ${description}`)) {
    EMAIL.lastIndex = 0
    return true
  }
  EMAIL.lastIndex = 0
  return false
}
