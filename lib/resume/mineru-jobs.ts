import { supabaseAdmin } from '@/config/supabase'
import { generateGeminiOnlyWithContents, RESUME_MODEL_CANDIDATES } from '@/lib/ai/gemini'
import { isResumeAiJobsUnavailableError, type ResumeAiJobRow } from '@/lib/resume/ai-jobs'
import { mergeLocalNameIntoMineruText } from '@/lib/resume/merge-mineru-local'
import { extractResumeWithMineru, getMineruConfig } from '@/lib/resume/mineru'
import { parseStructuredResume } from '@/lib/resume/parse-structured'
import { sanitizeResumeContacts } from '@/lib/resume/sanitize-resume-contacts'
import { stripExtractPreamble } from '@/lib/resume/strip-extract-preamble'

export type PdfParseJobInput = {
  fileName: string
  language?: string
  localText: string
  pdfBase64: string
  ocr?: boolean
}

export type PdfParseJobResult = {
  text: string
  markdown: string
  structured: ReturnType<typeof parseStructuredResume>
  extractionMethod: 'mineru' | 'vision-model' | 'local'
  upgraded: boolean
}

async function extractViaVisionModel(pdfBase64: string): Promise<string> {
  const result = await generateGeminiOnlyWithContents({
    modelCandidates: [...RESUME_MODEL_CANDIDATES],
    temperature: 0,
    maxTokens: 4096,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: 'application/pdf', data: pdfBase64 } },
          {
            text: 'Extract the resume text only. Reply with plain resume text and nothing else: no reasoning, no bullets about the image, no preamble, no markdown fences. Keep headings, bullet points, email, and phone numbers exactly as printed.',
          },
        ],
      },
    ],
  })
  const cleaned = sanitizeResumeContacts(stripExtractPreamble((result.text || '').trim()))
  if (!cleaned || cleaned.length < 40 || /^(input:|output:|\*\s*input)/i.test(cleaned)) {
    throw new Error('Vision extract did not return resume text')
  }
  return cleaned
}

export async function createPdfParseJob(opts: {
  userId: string
  input: PdfParseJobInput
}): Promise<{ job: ResumeAiJobRow } | { unavailable: true } | { error: string }> {
  if (!supabaseAdmin) return { unavailable: true }

  const { data, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .insert({
      user_id: opts.userId,
      kind: 'resume_pdf_parse',
      status: 'pending',
      input: opts.input,
    })
    .select('*')
    .single()

  if (error) {
    if (isResumeAiJobsUnavailableError(error) || /resume_ai_jobs_kind_check/i.test(error.message || '')) {
      return { unavailable: true }
    }
    return { error: error.message }
  }
  return { job: data as unknown as ResumeAiJobRow }
}

async function markJob(jobId: string, patch: Record<string, unknown>): Promise<void> {
  if (!supabaseAdmin) return
  await supabaseAdmin.from('resume_ai_jobs').update(patch).eq('id', jobId)
}

export async function processPdfParseJob(jobId: string): Promise<void> {
  if (!supabaseAdmin) return

  const { data: row, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .select('*')
    .eq('id', jobId)
    .maybeSingle()

  if (error || !row) return
  const job = row as unknown as ResumeAiJobRow
  if (job.status === 'complete' || job.status === 'failed') return

  await markJob(jobId, {
    status: 'processing',
    started_at: new Date().toISOString(),
    attempt: (job.attempt || 0) + 1,
  })

  const input = job.input as unknown as PdfParseJobInput
  const localText = String(input.localText || '').trim()
  const pdfBase64 = String(input.pdfBase64 || '')

  try {
    if (!getMineruConfig().enabled) {
      throw new Error('MinerU is not configured')
    }
    const pdfBytes = Uint8Array.from(Buffer.from(pdfBase64, 'base64'))
    if (pdfBytes.byteLength < 30) {
      throw new Error('Stored PDF was empty')
    }
    const extracted = await extractResumeWithMineru({
      bytes: pdfBytes,
      fileName: input.fileName || 'resume.pdf',
      language: input.language || 'en',
      ocr: input.ocr ?? localText.length < 40,
    })
    const text = sanitizeResumeContacts(mergeLocalNameIntoMineruText(extracted.text, localText))
    const result: PdfParseJobResult = {
      text,
      markdown: extracted.markdown,
      structured: parseStructuredResume(text),
      extractionMethod: 'mineru',
      upgraded: true,
    }
    await markJob(jobId, {
      status: 'complete',
      result,
      model: 'mineru',
      error_code: null,
      error_message: null,
      input: { ...input, pdfBase64: '' },
      completed_at: new Date().toISOString(),
    })
    return
  } catch (mineruError) {
    if (localText.length >= 40) {
      await markJob(jobId, {
        status: 'complete',
        result: {
          text: localText,
          markdown: localText,
          structured: parseStructuredResume(localText),
          extractionMethod: 'local',
          upgraded: false,
        } satisfies PdfParseJobResult,
        model: 'local',
        error_code: null,
        error_message: null,
        input: { ...input, pdfBase64: '' },
        completed_at: new Date().toISOString(),
      })
      return
    }

    try {
      const visionText = await extractViaVisionModel(pdfBase64)
      if (visionText.length >= 40) {
        await markJob(jobId, {
          status: 'complete',
          result: {
            text: visionText,
            markdown: visionText,
            structured: parseStructuredResume(visionText),
            extractionMethod: 'vision-model',
            upgraded: true,
          } satisfies PdfParseJobResult,
          model: 'vision-model',
          input: { ...input, pdfBase64: '' },
          completed_at: new Date().toISOString(),
        })
        return
      }
    } catch {
      // Keep the quiet failure path below.
    }

    await markJob(jobId, {
      status: 'failed',
      error_code: 'PDF_EXTRACT_FAILED',
      error_message: mineruError instanceof Error ? mineruError.message : 'MinerU failed',
      input: { ...input, pdfBase64: '' },
      completed_at: new Date().toISOString(),
    })
  }
}
