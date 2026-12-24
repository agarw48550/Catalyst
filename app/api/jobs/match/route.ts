import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { callOpenRouter, cleanAIResponse, JOBS_LIGHTNING_MODEL } from '@/lib/ai/openrouter'
import {
  emptyMatchSuggestions,
  gatherJobCandidatesDetailed,
  type JobCandidate,
} from '@/lib/jobs/aggregate'
import { geoHeadersFromRequest, type ResolvedLocation } from '@/lib/jobs/location-context'
import { listingDisplayTitle } from '@/lib/jobs/company-from-title'
import { cleanListingText, shouldDropForYouthOrInternship } from '@/lib/jobs/filters'
import {
  extractKnownPlace,
  extractListingContent,
  extractPostedDateIso,
  formatPostedAgo,
  isClosedOrStaleListing,
  isPlausibleLocation,
  looksLikeAuthWall,
} from '@/lib/jobs/listing-extract'
import { extractWhyFacts, fallbackApplySteps, fallbackWhySuggested } from '@/lib/jobs/match-copy'
import { jobMatchResultSchema, keepKnownMatches, normalizeUrl, type JobMatchItem } from '@/lib/jobs/match-schema'
import { jobPollSchema, type JobPoll } from '@/lib/jobs/poll'
import { LANGUAGE_NAMES } from '@/lib/i18n/languages'
import { requireClerkUserId } from '@/lib/supabase-clerk'
import { clerkClient } from '@clerk/nextjs/server'
import { ageFromMetadata, canUseListingKind, eligibilityForAge } from '@/lib/jobs/eligibility'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { config } from '@/config'
import { dedupeMatchCards } from '@/lib/jobs/card-copy'
import { validateListingUrls } from '@/lib/jobs/url-validate'
import { resolveCompanyName } from '@/lib/jobs/company-from-title'
import { employerFromGlassdoorUrl, employerFromInternSgUrl } from '@/lib/jobs/employer-extract'
import { canonicalizeListingUrl } from '@/lib/jobs/listing-url'
import { capGlassdoorCandidates } from '@/lib/jobs/aggregate'
import { explainCandidateFates, mergeSparseMatches } from '@/lib/jobs/match-select'
import {
  matchResultCacheKey,
  readMatchResultCache,
  stabilizeMatchResults,
  writeMatchResultCache,
} from '@/lib/jobs/match-result-cache'
import { buildCardCopy } from '@/lib/jobs/card-copy'
import { isPreferredAtsHost } from '@/lib/jobs/listing-extract'

function resolveMatchCompany(match: { company?: string; title?: string; url?: string }): string {
  const structured = resolveCompanyName({
    company: match.company,
    title: match.title,
    url: match.url,
  })
  if (structured) return structured
  for (const guess of [
    employerFromGlassdoorUrl(match.url || ''),
    employerFromInternSgUrl(match.url || ''),
  ]) {
    if (!guess) continue
    const cleaned = resolveCompanyName({ company: guess, title: match.title })
    if (cleaned) return cleaned
  }
  return ''
}

export const maxDuration = 30

const OPENROUTER_MATCH_TIMEOUT_MS = 2_500
const MATCH_IP_LIMIT = 8

function wantsNdjson(request: Request): boolean {
  return (request.headers.get('accept') || '').includes('application/x-ndjson')
}

async function callOpenRouterWithTimeout(
  request: Parameters<typeof callOpenRouter>[0],
): Promise<Awaited<ReturnType<typeof callOpenRouter>>> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('OpenRouter request timed out')), OPENROUTER_MATCH_TIMEOUT_MS)
  })
  try {
    return await Promise.race([callOpenRouter(request), timeout])
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
}

function isMatchClosedOrStale(match: JobMatchItem): boolean {
  const input = {
    title: match.title,
    description: `${match.details || ''} ${match.whySuggested || ''}`,
    datePosted: match.datePosted,
  }
  if (!isClosedOrStaleListing(input)) return false
  // Verified live ATS (Lever/Greenhouse): keep even when createdAt/updated_at is old so
  // Posted labels can show without Round 30 stale rules wiping evergreen CSIT cards.
  if (
    !match.linkUnverified &&
    isPreferredAtsHost(match.url) &&
    match.datePosted &&
    !isClosedOrStaleListing({ ...input, datePosted: undefined })
  ) {
    return false
  }
  return true
}

async function finalizeMatches(matches: JobMatchItem[]): Promise<JobMatchItem[]> {
  const normalized = dedupeMatchCards(
    matches.map((match) => ({
      ...match,
      url: canonicalizeListingUrl(match.url) || match.url,
      datePosted:
        match.datePosted ||
        extractPostedDateIso({
          description: match.details,
          title: match.title,
        }),
    }))
  )
  const validated = await validateListingUrls(normalized, {
    budgetMs: 4_000,
    minKeep: Math.min(6, Math.max(3, normalized.length)),
    timeoutMs: 2_800,
  })
  const closedDropped: Array<{ title: string; url: string }> = []
  let open = validated
    .map((match) => ({
      ...match,
      url: canonicalizeListingUrl(match.url) || match.url,
    }))
    .filter((match) => {
      if (isMatchClosedOrStale(match)) {
        closedDropped.push({ title: match.title, url: match.url })
        return false
      }
      return true
    })

  // Never wipe a non-empty candidate set to zero — adults searching common roles must see cards.
  // Do not salvage listings that are already known closed/stale (e.g. InternSG June 2025).
  if (open.length === 0 && validated.length > 0) {
    const salvage = validated.filter((match) => !isMatchClosedOrStale(match))
    console.warn('[jobs.match] finalize closed/stale wiped set; salvaging validated', {
      validated: validated.length,
      salvage: salvage.length,
      sample: closedDropped.slice(0, 6),
    })
    open = salvage.map((match) => ({
      ...match,
      url: canonicalizeListingUrl(match.url) || match.url,
      linkUnverified: true,
    }))
  }
  if (open.length === 0 && normalized.length > 0) {
    const salvage = normalized.filter((match) => !isMatchClosedOrStale(match))
    console.warn('[jobs.match] finalize empty after validate; salvaging input as unverified', {
      input: normalized.length,
      salvage: salvage.length,
    })
    open = salvage.map((match) => ({ ...match, linkUnverified: true }))
  }

  console.info('[jobs.match] finalize', {
    input: matches.length,
    afterValidate: validated.length,
    afterExpired: open.length,
    droppedExpired: closedDropped.length,
    unverifiedLink: open.filter((match) => match.linkUnverified).length,
    closedSample: closedDropped.slice(0, 6),
  })
  return capGlassdoorCandidates(dedupeMatchCards(open), 2)
}

function sanitizeMatchItem(
  match: JobMatchItem,
  poll?: JobPoll,
  profile: { age?: number | null } = {}
): JobMatchItem {
  let location = cleanListingText(match.location || '')
  // Repair bad locations — never drop the card for a prose location crumb.
  if (location && !isPlausibleLocation(location)) {
    location = extractKnownPlace(location) || ''
  }
  if (
    poll &&
    /\bsingapore\b|\bsg\b/i.test(poll.location || '') &&
    (!location || /^see listing$/i.test(location) || !isPlausibleLocation(location))
  ) {
    location = 'Singapore'
  }
  const copy = buildCardCopy({
    title: match.title,
    details: match.details,
    location,
  })
  const details =
    copy.summary ||
    extractListingContent(match.details || '', {
      snippet: match.details || '',
      title: match.title,
    }).description ||
    cleanListingText(match.details || '')
  const company = cleanListingText(resolveMatchCompany(match))
  let whySuggested = cleanListingText(match.whySuggested || '')
  if (poll) {
    const facts = extractWhyFacts(
      poll,
      {
        title: match.title,
        description: details,
        location,
        verifiedRemote:
          /\bremote\b/i.test(location) &&
          (poll.workplace === 'remote' || /\bremote\b/i.test(poll.location.trim())),
      },
      { age: profile.age ?? null, interests: poll.field }
    )
    facts.company = company || null
    facts.title = match.title || facts.title
    whySuggested = fallbackWhySuggested(poll, facts)
  }
  let datePosted =
    match.datePosted ||
    extractPostedDateIso({ description: `${match.details || ''} ${details}`, title: match.title })
  // Never keep evergreen dates that would render as "Posted N years ago".
  if (datePosted && !formatPostedAgo({ datePosted })) {
    datePosted = undefined
  }
  const linkedInView = /linkedin\.com\/jobs\/view\//i.test(match.url)
  return {
    ...match,
    title: listingDisplayTitle(cleanListingText(match.title)),
    company,
    companyDomain: match.companyDomain,
    location,
    details,
    whySuggested,
    datePosted,
    linkUnverified: linkedInView ? false : match.linkUnverified,
    steps: (match.steps || []).map((step) => cleanListingText(step)).filter(Boolean),
  }
}

function mergeCandidateMeta(matches: JobMatchItem[], candidates: JobCandidate[]): JobMatchItem[] {
  const byUrl = new Map(
    candidates.map((candidate) => [normalizeUrl(candidate.url), candidate] as const)
  )
  return matches.map((match) => {
    const candidate = byUrl.get(normalizeUrl(match.url))
    if (!candidate) return match
    const datePosted =
      match.datePosted ||
      candidate.datePosted ||
      extractPostedDateIso({
        description: candidate.description || match.details,
        title: candidate.title || match.title,
      })
    let location = match.location || candidate.location || ''
    if (location && !isPlausibleLocation(location)) {
      location = extractKnownPlace(location) || ''
    }
    return {
      ...match,
      company: match.company || candidate.company || '',
      companyDomain: match.companyDomain || candidate.companyDomain,
      location,
      datePosted,
      jobType: match.jobType || candidate.jobType || '',
      source: match.source || candidate.source || '',
    }
  })
}

function fallbackMatchesFromCandidates(
  candidates: JobCandidate[],
  poll: JobPoll,
  age: number | null
): JobMatchItem[] {
  // Internship needs a deeper heuristic pool so the ≥6 floor can backfill.
  const slice = poll.kind === 'internship' ? 16 : 12
  return candidates
    .filter(
      (candidate) =>
        !shouldDropForYouthOrInternship(candidate, {
          age,
          kind: poll.kind,
          experience: poll.experience,
        })
    )
    .slice(0, slice)
    .map((candidate) =>
      sanitizeMatchItem(
        {
          url: candidate.url,
          title: candidate.title,
          company: candidate.company,
          companyDomain: candidate.companyDomain,
          location: candidate.location || '',
          jobType: candidate.jobType || poll.kind,
          source: candidate.source,
          details: candidate.description,
          datePosted: candidate.datePosted,
          whySuggested: fallbackWhySuggested(
            poll,
            extractWhyFacts(
              poll,
              {
                title: candidate.title,
                description: candidate.description,
                location: candidate.location,
                verifiedRemote: Boolean(candidate.verifiedRemote),
                salary: candidate.salary,
              },
              { age, interests: poll.field, title: candidate.title, company: candidate.company }
            )
          ),
          steps: fallbackApplySteps(poll),
        },
        poll,
        { age }
      )
    )
}

async function matchWithAi(
  candidates: JobCandidate[],
  poll: JobPoll,
  age: number | null = null,
): Promise<{ matches: JobMatchItem[]; model: string } | null> {
  const apiKey = process.env.OPENROUTER_API_KEY || config.optional.openrouter.apiKey
  if (!apiKey) return null

  const languageName = LANGUAGE_NAMES[poll.language]
  const prompt = `You match students to real jobs and internships.
Use ONLY the candidate listings below. Do not invent jobs, companies, or URLs.
Pick the best matches for this poll and explain why in easy language.
Give numbered steps to apply.
Prefer employer/ATS URLs (Greenhouse, Lever, Workday, MyCareersFuture) over aggregator spam.
If the poll asks for Remote, prefer candidates with verifiedRemote true. Never claim a listing is in Remote unless verifiedRemote is true or the listing location is clearly remote.
Keep location as the listing's real location (or its "Not remote: …" label). Do not copy the poll location onto the listing.
Keep details to 2–3 clean sentences about the role — no nav, login, FAQ, course upsell, or related-jobs dumps.
whySuggested must be one short sentence about this role and the student's search. Do not copy the raw page title.

POLL:
${JSON.stringify(poll)}

CANDIDATES:
${JSON.stringify(candidates.slice(0, 12))}

Write whySuggested, details, and steps in ${languageName}.
Return ONLY JSON:
{ "matches": [{ "url": "https://...", "title": "", "company": "", "location": "", "jobType": "", "source": "", "details": "", "datePosted": "", "whySuggested": "", "steps": ["step"] }] }
Copy datePosted from the candidate when present (ISO or board date). Leave it empty when unknown.`

  try {
    const result = await callOpenRouterWithTimeout({
      prompt,
      model: JOBS_LIGHTNING_MODEL,
      maxTokens: 2048,
    })

    let json: unknown
    try {
      json = JSON.parse(cleanAIResponse(result.text))
    } catch {
      return null
    }

    const validation = jobMatchResultSchema.safeParse(json)
    if (!validation.success) return null

    const allowed = new Set(candidates.map((candidate) => normalizeUrl(candidate.url)))
    const matches = mergeCandidateMeta(keepKnownMatches(validation.data.matches, allowed), candidates)
      .map((match) => sanitizeMatchItem(match, poll, { age }))
      .filter(
        (match) =>
          !looksLikeAuthWall(match.details || '') &&
          !isClosedOrStaleListing({
            title: match.title,
            description: match.details,
            datePosted: match.datePosted,
          }) &&
          !shouldDropForYouthOrInternship(match, {
            age,
            kind: poll.kind,
            experience: poll.experience,
          })
      )
    if (matches.length === 0) return null

    return { matches, model: result.model }
  } catch {
    return null
  }
}

type MatchPayload = {
  matches: JobMatchItem[]
  candidates: number
  model?: string
  suggestions?: string[]
  location?: ResolvedLocation
  sourceHealth?: Record<string, { ok: boolean; hits: number; ms: number; role: string }>
}

async function runMatch(
  poll: JobPoll,
  age: number | null,
  options: {
    onPartial?: (matches: JobMatchItem[]) => void
    geo?: ReturnType<typeof geoHeadersFromRequest>
  } = {}
): Promise<MatchPayload> {
  const cacheKey = matchResultCacheKey(poll)
  const cached = readMatchResultCache(cacheKey)
  const geo = options.geo
  const onPartial = options.onPartial

  let detailed = await gatherJobCandidatesDetailed(poll, {
    age,
    geo,
    onPrimary: (early) => {
      // Fast first paint from structured sources while gap-filler / enrich continue.
      const earlyMatches = fallbackMatchesFromCandidates(early, poll, age)
      void finalizeMatches(earlyMatches).then((ready) => {
        if (ready.length > 0) onPartial?.(ready)
      })
    },
  })
  let candidates = detailed.candidates
  if (candidates.length === 0) {
    detailed = await gatherJobCandidatesDetailed(poll, { age, geo })
    candidates = detailed.candidates
  }
  if (candidates.length === 0) {
    if (cached && cached.length > 0) {
      onPartial?.(cached)
      return { matches: cached, candidates: 0, location: detailed.location, sourceHealth: detailed.sourceHealth }
    }
    return {
      matches: [],
      candidates: 0,
      suggestions: emptyMatchSuggestions(poll),
      location: detailed.location,
      sourceHealth: detailed.sourceHealth,
    }
  }

  const heuristic = fallbackMatchesFromCandidates(candidates, poll, age)

  // Validate before any streamed cards so closed/blog/spam never flash in the UI.
  const [ai, validatedHeuristic] = await Promise.all([
    matchWithAi(candidates, poll, age),
    finalizeMatches(heuristic),
  ])
  if (validatedHeuristic.length > 0) onPartial?.(validatedHeuristic)

  const heuristicUrls = new Set(validatedHeuristic.map((item) => normalizeUrl(item.url)))

  const finish = (live: JobMatchItem[], model?: string): MatchPayload => {
    // Jobs aim for 8; Internships use the same ≥6 quality floor + cache merge.
    const target = poll.kind === 'job' ? 8 : 6
    const matches = stabilizeMatchResults(live, cached, {
      target,
      cap: 10,
      minQuality: 6,
    })
    writeMatchResultCache(cacheKey, matches)
    const fates = explainCandidateFates(candidates, matches, { heuristicUrls })
    console.info('[jobs.match] candidate fates', {
      candidates: candidates.length,
      live: live.length,
      cached: cached?.length || 0,
      final: matches.length,
      sample: fates.filter((row) => row.reason !== 'kept').slice(0, 16),
    })
    return {
      matches,
      candidates: candidates.length,
      model,
      location: detailed.location,
      sourceHealth: detailed.sourceHealth,
    }
  }

  if (ai) {
    const aiFinal = await finalizeMatches(
      ai.matches.filter(
        (match) =>
          !shouldDropForYouthOrInternship(match, {
            age,
            kind: poll.kind,
            experience: poll.experience,
          })
      )
    )
    if (aiFinal.length > 0) {
      const live = mergeSparseMatches(aiFinal, validatedHeuristic, {
        target: poll.kind === 'job' ? 8 : 6,
        cap: 10,
      })
      return finish(live, ai.model)
    }
  }

  if (validatedHeuristic.length === 0) {
    if (cached && cached.length > 0) {
      return {
        matches: cached,
        candidates: candidates.length,
        location: detailed.location,
        sourceHealth: detailed.sourceHealth,
      }
    }
    return {
      matches: [],
      candidates: candidates.length,
      suggestions: emptyMatchSuggestions(poll),
      location: detailed.location,
      sourceHealth: detailed.sourceHealth,
    }
  }
  return finish(validatedHeuristic)
}

function ndjsonStream(run: (emit: (event: Record<string, unknown>) => void) => Promise<void>): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
      }
      try {
        await run(emit)
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Job match failed'
        emit({ type: 'error', error: message })
      } finally {
        controller.close()
      }
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const { clientIpFromRequest } = await import('@/lib/security/request-ip')
    const { enforceRateLimit, rateLimitHeaders } = await import('@/lib/security/rate-limit')
    const ip = clientIpFromRequest(request)
    const limited = await enforceRateLimit({
      key: `jobs:match:ip:${ip}`,
      limit: MATCH_IP_LIMIT,
      windowMs: 60_000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('JOB_MATCH_FAILED', 'Too many job searches. Wait a minute and try again.'),
        { status: 429, headers: rateLimitHeaders(limited, MATCH_IP_LIMIT) },
      )
    }

    const parsed = jobPollSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid poll'), { status: 400 })
    }

    const poll = parsed.data
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const { userAgeFromClerkUser } = await import('@/lib/jobs/user-age')
    const age = userAgeFromClerkUser(user)
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', eligibility.reason === 'too_young' ? 'You need to be at least 12 to look for jobs or internships.' : 'Add your age before searching for jobs or internships.'),
        { status: 403 }
      )
    }
    if (!canUseListingKind(age, poll.kind)) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'You need to be at least 12 to look for jobs or internships.'), { status: 403 })
    }

    const geo = geoHeadersFromRequest(request)

    if (wantsNdjson(request)) {
      return ndjsonStream(async (emit) => {
        emit({ type: 'progress', stage: 'sources' })
        const payload = await runMatch(poll, age, {
          geo,
          onPartial: (matches) => {
            emit({ type: 'partial', matches, candidates: matches.length })
          },
        })
        emit({ type: 'done', ...payload })
      })
    }

    const payload = await runMatch(poll, age, { geo })
    return NextResponse.json(payload)
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Job match failed'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'JOB_MATCH_FAILED', message), { status })
  }
}
