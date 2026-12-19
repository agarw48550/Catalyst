import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { callOpenRouter, cleanAIResponse, JOBS_LIGHTNING_MODEL } from '@/lib/ai/openrouter'
import { emptyMatchSuggestions, gatherJobCandidates, type JobCandidate } from '@/lib/jobs/aggregate'
import { cleanListingText, shouldDropForYouthOrInternship } from '@/lib/jobs/filters'
import {
  extractListingContent,
  isClosedOrStaleListing,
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
import { canonicalizeListingUrl } from '@/lib/jobs/listing-url'
import { capGlassdoorCandidates } from '@/lib/jobs/aggregate'

export const maxDuration = 60

const hits = new Map<string, { count: number; resetAt: number }>()
const OPENROUTER_MATCH_TIMEOUT_MS = 5_000

function rateLimited(key: string) {
  const now = Date.now()
  const current = hits.get(key)
  if (!current || current.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + 60_000 })
    return false
  }
  current.count += 1
  return current.count > 8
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

async function finalizeMatches(matches: JobMatchItem[]): Promise<JobMatchItem[]> {
  const normalized = dedupeMatchCards(
    matches.map((match) => ({
      ...match,
      url: canonicalizeListingUrl(match.url) || match.url,
    }))
  )
  const validated = await validateListingUrls(normalized, {
    budgetMs: 12_000,
    minKeep: 5,
    timeoutMs: 6_000,
  })
  const open = validated.filter(
    (match) =>
      !isClosedOrStaleListing({
        title: match.title,
        description: `${match.details || ''} ${match.whySuggested || ''}`,
      })
  )
  console.info('[jobs.match] finalize', {
    input: matches.length,
    afterValidate: validated.length,
    afterExpired: open.length,
    droppedExpired: validated.length - open.length,
  })
  // Never restore expired / closed listings just to fill the set.
  return capGlassdoorCandidates(dedupeMatchCards(open), 2)
}

function sanitizeMatchItem(
  match: JobMatchItem,
  poll?: JobPoll,
  profile: { age?: number | null } = {}
): JobMatchItem {
  const details =
    extractListingContent(match.details || '', {
      snippet: match.details || '',
      title: match.title,
    }).description || cleanListingText(match.details || '')
  const location = cleanListingText(match.location || '')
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
    facts.company = match.company || null
    facts.title = match.title || facts.title
    const whyHay = whySuggested.toLowerCase()
    const titleBit = (match.title || '').trim().toLowerCase().slice(0, 18)
    const companyBit = (match.company || '').trim().toLowerCase()
    const mentionsListing =
      (titleBit.length >= 6 && whyHay.includes(titleBit)) ||
      (companyBit.length >= 3 && whyHay.includes(companyBit))
    const generic =
      !whySuggested ||
      /^this listing fits your search for /i.test(whySuggested) ||
      /^open .+ (?:role|listing)(?: that matched your search filters)?\.?$/i.test(whySuggested) ||
      /matched your search filters/i.test(whySuggested) ||
      /matches your .+ interest/i.test(whySuggested) ||
      !mentionsListing ||
      (facts.verifiedLocation &&
        !whyHay.includes(String(facts.verifiedLocation).split(',')[0].toLowerCase()))
    if (generic) {
      whySuggested = fallbackWhySuggested(poll, facts)
    }
  }
  const company = cleanListingText(
    resolveCompanyName({ company: match.company, title: match.title }) || match.company
  )
  return {
    ...match,
    title: cleanListingText(match.title),
    company: /^(?:glassdoor|indeed|linkedin)$/i.test(company) ? '' : company,
    companyDomain: match.companyDomain,
    location,
    details,
    whySuggested,
    steps: (match.steps || []).map((step) => cleanListingText(step)).filter(Boolean),
  }
}

function fallbackMatchesFromCandidates(
  candidates: JobCandidate[],
  poll: JobPoll,
  age: number | null
): JobMatchItem[] {
  return candidates
    .filter(
      (candidate) =>
        !shouldDropForYouthOrInternship(candidate, {
          age,
          kind: poll.kind,
          experience: poll.experience,
        })
    )
    .slice(0, 8)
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
Keep details to 2–3 clean sentences about the role — no nav, login, FAQ, or course upsell text.
When the listing location is verified (for example Singapore), mention that place in whySuggested.
In whySuggested, name concrete matched facts from the listing: verified remote, a skill or tool, pay, or duration — not only a generic “fits your search” line.

POLL:
${JSON.stringify(poll)}

CANDIDATES:
${JSON.stringify(candidates.slice(0, 20))}

Write whySuggested, details, and steps in ${languageName}.
Return ONLY JSON:
{ "matches": [{ "url": "https://...", "title": "", "company": "", "location": "", "jobType": "", "source": "", "details": "", "whySuggested": "", "steps": ["step"] }] }`

  try {
    const result = await callOpenRouterWithTimeout({
      prompt,
      model: JOBS_LIGHTNING_MODEL,
      maxTokens: 4096,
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
    const matches = keepKnownMatches(validation.data.matches, allowed)
      .map((match) => sanitizeMatchItem(match, poll, { age }))
      .filter(
        (match) =>
          !looksLikeAuthWall(match.details || '') &&
          !isClosedOrStaleListing({ title: match.title, description: match.details }) &&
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

export async function POST(request: Request) {
  try {
    await requireClerkUserId()
    const ip = request.headers.get('x-forwarded-for') || 'local'
    if (rateLimited(ip)) {
      return NextResponse.json(apiErrorBody('JOB_MATCH_FAILED', 'Too many job searches. Wait a minute and try again.'), { status: 429 })
    }

    const parsed = jobPollSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid poll'), { status: 400 })
    }

    const poll = parsed.data
    const userId = await requireClerkUserId()
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)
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

    let candidates = await gatherJobCandidates(poll, { age })
    if (candidates.length === 0) {
      candidates = await gatherJobCandidates(poll, { age })
    }
    if (candidates.length === 0) {
      return NextResponse.json({
        matches: [],
        candidates: 0,
        suggestions: emptyMatchSuggestions(poll),
      })
    }

    const ai = await matchWithAi(candidates, poll, age)
    if (ai) {
      const matches = await finalizeMatches(
        ai.matches.filter(
          (match) =>
            !shouldDropForYouthOrInternship(match, {
              age,
              kind: poll.kind,
              experience: poll.experience,
            })
        )
      )
      if (matches.length > 0) {
        return NextResponse.json({ matches, candidates: candidates.length, model: ai.model })
      }
    }

    const matches = await finalizeMatches(fallbackMatchesFromCandidates(candidates, poll, age))
    if (matches.length === 0) {
      return NextResponse.json({
        matches: [],
        candidates: candidates.length,
        suggestions: emptyMatchSuggestions(poll),
      })
    }
    return NextResponse.json({ matches, candidates: candidates.length })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Job match failed'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'JOB_MATCH_FAILED', message), { status })
  }
}