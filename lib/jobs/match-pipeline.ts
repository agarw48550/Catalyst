import { capGlassdoorCandidates, filterCandidatesWithStats, type JobCandidate } from './aggregate'
import { dedupeMatchCards } from './card-copy'
import { shouldDropForYouthOrInternship } from './filters'
import { isClosedOrStaleListing, isPreferredAtsHost } from './listing-extract'
import { canonicalizeListingUrl } from './listing-url'
import { normalizeUrl, type JobMatchItem } from './match-schema'
import { explainCandidateFates, mergeSparseMatches, type CandidateFate } from './match-select'
import type { JobPoll } from './poll'
import { clearUrlValidationCache, validateListingUrl, validateListingUrls } from './url-validate'

export type PipelineFate = {
  title: string
  company: string
  url: string
  reason: string
}

export type MatchPipelineResult = {
  matches: JobMatchItem[]
  fates: PipelineFate[]
  filtered: JobCandidate[]
}

function toMatch(candidate: JobCandidate, poll: JobPoll): JobMatchItem {
  return {
    url: candidate.url,
    title: candidate.title,
    company: candidate.company,
    companyDomain: candidate.companyDomain,
    location: candidate.location || '',
    jobType: candidate.jobType || poll.kind,
    source: candidate.source,
    details: candidate.description,
    datePosted: candidate.datePosted,
    whySuggested: `Matches your ${poll.field} search.`,
    steps: ['Open the listing link.'],
  }
}

function isMatchClosedOrStale(match: JobMatchItem): boolean {
  const input = {
    title: match.title,
    description: match.details,
    datePosted: match.datePosted,
  }
  if (!isClosedOrStaleListing(input)) return false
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

async function finalizeMatches(
  matches: JobMatchItem[],
  fetchImpl: typeof fetch
): Promise<{ kept: JobMatchItem[]; dead: Map<string, string>; unverified: Set<string> }> {
  const normalized = dedupeMatchCards(
    matches.map((match) => ({
      ...match,
      url: canonicalizeListingUrl(match.url) || match.url,
    }))
  )
  const dead = new Map<string, string>()
  const unverified = new Set<string>()
  for (const match of normalized) {
    const check = await validateListingUrl(match.url, { fetchImpl, timeoutMs: 2_800 })
    if (check.status === 'dead') dead.set(normalizeUrl(match.url), check.reason || 'dead')
    if (check.status === 'unverified') unverified.add(normalizeUrl(match.url))
  }

  const validated = await validateListingUrls(normalized, {
    fetchImpl,
    budgetMs: 4_000,
    minKeep: Math.min(6, Math.max(3, normalized.length)),
    timeoutMs: 2_800,
  })

  let open = validated
    .map((match) => ({
      ...match,
      url: canonicalizeListingUrl(match.url) || match.url,
    }))
    .filter((match) => !isMatchClosedOrStale(match))

  if (open.length === 0 && validated.length > 0) {
    open = validated
      .filter((match) => !isMatchClosedOrStale(match))
      .map((match) => ({ ...match, linkUnverified: true }))
  }
  if (open.length === 0 && normalized.length > 0) {
    open = normalized
      .filter((match) => !isMatchClosedOrStale(match))
      .map((match) => ({ ...match, linkUnverified: true }))
  }

  return {
    kept: capGlassdoorCandidates(dedupeMatchCards(open), 2),
    dead,
    unverified,
  }
}

/**
 * Deterministic filter → verify → merge path used by volume regression tests.
 * Failed URL checks stay as unverified cards; only proven-dead links drop.
 */
export async function runMatchPipeline(options: {
  candidates: JobCandidate[]
  poll: JobPoll
  age: number | null
  fetchImpl: typeof fetch
  /** Sparse AI set (by company). When omitted, heuristic verified cards are the result. */
  aiCompanies?: string[]
  label?: string
}): Promise<MatchPipelineResult> {
  clearUrlValidationCache()
  const label = options.label || 'pipeline'
  const { kept: filtered, stats } = filterCandidatesWithStats(
    options.candidates,
    options.poll,
    options.age,
    label
  )

  const heuristicSource = filtered
    .filter(
      (candidate) =>
        !shouldDropForYouthOrInternship(candidate, {
          age: options.age,
          kind: options.poll.kind,
          experience: options.poll.experience,
        })
    )
    .slice(0, 12)

  const heuristicMatches = heuristicSource.map((candidate) => toMatch(candidate, options.poll))
  const heuristicFinal = await finalizeMatches(heuristicMatches, options.fetchImpl)

  const aiCompanies = new Set((options.aiCompanies || []).map((name) => name.toLowerCase()))
  const aiSource =
    aiCompanies.size > 0
      ? heuristicSource.filter((candidate) => aiCompanies.has((candidate.company || '').toLowerCase()))
      : []
  const aiFinal =
    aiSource.length > 0
      ? await finalizeMatches(
          aiSource.map((candidate) => toMatch(candidate, options.poll)),
          options.fetchImpl
        )
      : { kept: [] as JobMatchItem[], dead: new Map<string, string>(), unverified: new Set<string>() }

  const matches =
    aiFinal.kept.length > 0
      ? mergeSparseMatches(aiFinal.kept, heuristicFinal.kept)
      : heuristicFinal.kept

  const dropByUrl = new Map(stats.drops.map((drop) => [drop.url, drop.reason]))
  const heuristicUrls = new Set(heuristicFinal.kept.map((item) => normalizeUrl(item.url)))
  const aiUrls = new Set(aiFinal.kept.map((item) => normalizeUrl(item.url)))
  const mergeFates = explainCandidateFates(options.candidates, matches, { heuristicUrls, aiUrls })
  const finalUrls = new Set(matches.map((item) => normalizeUrl(item.url)))

  const fates: PipelineFate[] = options.candidates.map((candidate) => {
    const filterDrop = dropByUrl.get(candidate.url)
    if (filterDrop) {
      return {
        title: candidate.title,
        company: candidate.company,
        url: candidate.url,
        reason: `filter:${filterDrop}`,
      }
    }
    const key = normalizeUrl(canonicalizeListingUrl(candidate.url) || candidate.url)
    const deadReason = heuristicFinal.dead.get(key) || heuristicFinal.dead.get(normalizeUrl(candidate.url))
    if (deadReason && !finalUrls.has(key) && !finalUrls.has(normalizeUrl(candidate.url))) {
      return {
        title: candidate.title,
        company: candidate.company,
        url: candidate.url,
        reason: `verify:dead:${deadReason}`,
      }
    }
    if (finalUrls.has(key) || finalUrls.has(normalizeUrl(candidate.url))) {
      const unverified =
        heuristicFinal.unverified.has(key) || heuristicFinal.unverified.has(normalizeUrl(candidate.url))
      return {
        title: candidate.title,
        company: candidate.company,
        url: candidate.url,
        reason: unverified ? 'kept:unverified' : 'kept',
      }
    }
    const merge = mergeFates.find((row: CandidateFate) => row.url === candidate.url)
    return {
      title: candidate.title,
      company: candidate.company,
      url: candidate.url,
      reason: merge ? `merge:${merge.reason}` : 'not-in-final',
    }
  })

  console.info(`[jobs.pipeline] ${label} candidate fates`, fates)

  return { matches, fates, filtered }
}
