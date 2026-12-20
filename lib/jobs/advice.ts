import type { JobSearchFilters } from './filters'
import { stripHtml } from './filters'

export interface AdviceJob {
  title: string
  company: string
  location?: string | null
  description: string
  salary?: string | null
}

export interface JobAdvicePrompt {
  systemInstruction: string
  prompt: string
}

const LANGUAGE_NAMES = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
  or: 'Odia',
  zh: 'Chinese',
  ta: 'Tamil',
  ms: 'Malay',
  es: 'Spanish',
  fr: 'French',
  ar: 'Arabic',
  sw: 'Swahili',
} as const

export type AdviceLanguage = keyof typeof LANGUAGE_NAMES

function preferenceLines(filters: Partial<JobSearchFilters> | undefined): string {
  if (!filters) return 'No saved search preferences were provided.'
  const lines = [
    filters.query ? `Keywords: ${filters.query}` : '',
    filters.location ? `Location: ${filters.location}` : '',
    filters.workplace && filters.workplace !== 'any' ? `Workplace: ${filters.workplace}` : '',
    filters.jobType && filters.jobType !== 'any' ? `Job type: ${filters.jobType}` : '',
    filters.experience && filters.experience !== 'any' ? `Experience: ${filters.experience}` : '',
    filters.salaryMin != null || filters.salaryMax != null
      ? `Yearly pay range: ${filters.salaryMin ?? 'open'} to ${filters.salaryMax ?? 'open'}`
      : '',
    filters.postedWithin && filters.postedWithin !== 'any' ? `Posted within days: ${filters.postedWithin}` : '',
  ].filter(Boolean)
  return lines.length ? lines.join('\n') : 'No saved search preferences were provided.'
}

export function buildJobAdvicePrompt(input: {
  job: AdviceJob
  preferences?: Partial<JobSearchFilters>
  resumeText?: string | null
  language: AdviceLanguage
}): JobAdvicePrompt {
  const languageName = LANGUAGE_NAMES[input.language]
  const resume = input.resumeText?.trim()
  const listing = stripHtml(input.job.description).slice(0, 4000)
  const resumeBlock = resume
    ? `Candidate resume:\n${resume.slice(0, 6000)}`
    : 'No resume was provided. Base the advice only on the search preferences and the listing. Say that a resume would make the gaps more specific. Do not invent a work history, an employer, or a skill.'

  return {
    systemInstruction: [
      'You are a career coach helping a job seeker in India decide whether to apply.',
      `Write in ${languageName}.`,
      'Use four short sections with these headings: Fit, Why it suits them, Gaps to close, How to tailor the application.',
      'Be specific to this listing and these preferences.',
      'Do not invent employers, salaries, years of experience, or skills the candidate did not provide.',
      'Do not claim a numeric match score.',
    ].join(' '),
    prompt: [
      `Role: ${input.job.title}`,
      `Company: ${input.job.company}`,
      `Location: ${input.job.location || 'Not listed'}`,
      `Pay: ${input.job.salary || 'Not listed'}`,
      '',
      'Listing:',
      listing || 'No description was provided.',
      '',
      'Search preferences:',
      preferenceLines(input.preferences),
      '',
      resumeBlock,
    ].join('\n'),
  }
}
