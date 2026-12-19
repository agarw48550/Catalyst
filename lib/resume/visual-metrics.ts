export interface ResumeVisualMetrics {
  pageCount: number | null
  wordCount: number
  tooLong: boolean
  lengthNote: string
}

const STUDENT_WORD_LIMIT = 550

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

export function buildResumeVisualMetrics(input: {
  resumeText: string
  pageCount?: number | null
}): ResumeVisualMetrics {
  const wordCount = countWords(input.resumeText)
  const pageCount = input.pageCount ?? null
  const tooLong = (pageCount != null && pageCount > 1) || wordCount > STUDENT_WORD_LIMIT
  let lengthNote = 'This looks like a one-page student resume.'
  if (pageCount != null && pageCount > 1) {
    lengthNote = `This resume is ${pageCount} pages. For most student and internship roles, aim for one page.`
  } else if (wordCount > STUDENT_WORD_LIMIT) {
    lengthNote = `This resume is about ${wordCount} words. Shorten it so a recruiter can scan it quickly.`
  }
  return { pageCount, wordCount, tooLong, lengthNote }
}
