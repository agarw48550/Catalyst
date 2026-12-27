const EMAIL_RE = /[^\s<>()]+@[^\s<>()]+/g
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>()]+/gi
const PHONE_RE = /\+?\d[\d\s().-]{6,}\d/g

function asciiOnly(value: string): string {
  return value.replace(/[^\x00-\x7F]/g, '')
}

function sanitizeEmail(raw: string): string {
  const cleaned = asciiOnly(raw).replace(/[.,;:]+$/g, '')
  const match = cleaned.match(/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i)
  return match ? match[0] : ''
}

function sanitizeUrl(raw: string): string {
  const cleaned = asciiOnly(raw).replace(/[.,;:]+$/g, '')
  try {
    const url = new URL(cleaned.startsWith('http') ? cleaned : `https://${cleaned}`)
    if (!url.hostname.includes('.')) return ''
    return cleaned.startsWith('http') ? url.toString().replace(/\/$/, '') : cleaned
  } catch {
    return ''
  }
}

function sanitizePhone(raw: string): string {
  const cleaned = asciiOnly(raw).replace(/[^\d+().\s-]/g, '').trim()
  const digits = cleaned.replace(/\D/g, '')
  return digits.length >= 8 ? cleaned : ''
}

/** Strip OCR junk from emails, URLs, and phone numbers while keeping the rest of the resume. */
export function sanitizeResumeContacts(text: string): string {
  return text
    .replace(EMAIL_RE, (match) => sanitizeEmail(match) || asciiOnly(match))
    .replace(URL_RE, (match) => sanitizeUrl(match) || asciiOnly(match))
    .replace(PHONE_RE, (match) => sanitizePhone(match) || match)
}
