/**
 * Client-side resume file downloads with a short debounce so double-clicks
 * do not spawn duplicate files.
 */

import { resumeDocxBlob } from '@/lib/resume-docx'
import { readStoredTemplate } from '@/lib/resume/builder-preview'
import { resumePdfBlob, type ResumePdfTemplate } from '@/lib/resume-pdf'

let downloadLockUntil = 0

function canStartDownload(cooldownMs = 800): boolean {
  const now = Date.now()
  if (now < downloadLockUntil) return false
  downloadLockUntil = now + cooldownMs
  return true
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

export function downloadResumeDocx(text: string, filename = 'resume.docx'): boolean {
  if (!canStartDownload()) return false
  triggerBlobDownload(resumeDocxBlob(text), filename)
  return true
}

export async function downloadResumePdf(
  text: string,
  filename = 'Resume-Resume.pdf',
  template?: ResumePdfTemplate,
): Promise<boolean> {
  if (!canStartDownload()) return false
  const blob = await resumePdfBlob(text, template || readStoredTemplate())
  triggerBlobDownload(blob, filename)
  return true
}
