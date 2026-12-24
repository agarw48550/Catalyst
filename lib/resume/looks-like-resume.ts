const RESUME_HINT =
  /\b(?:experience|education|skills|project|internship|university|college|school|summary|objective|employment|volunteer|certification|linkedin|bachelor|resume|curriculum|qualification)\b/i

/** Cheap gate so greetings and pasted junk never reach the model. */
export function looksLikeResume(text: string): boolean {
  const value = text.replace(/\s+/g, ' ').trim()
  if (value.length < 80) return false
  if (/^(hi|hello|hey|test|asdf|qwerty)[\s!.]*$/i.test(value)) return false
  const words = value.split(' ').filter(Boolean)
  if (words.length < 12 && value.length < 200) return false
  const hasContact = /@/.test(value) || /\+?\d[\d\s().-]{7,}\d/.test(value)
  return hasContact || RESUME_HINT.test(value) || value.length >= 400
}

export function looksLikeJobDescription(text: string): boolean {
  const value = text.replace(/\s+/g, ' ').trim()
  if (value.length < 40) return false
  if (/^(hi|hello|hey|test|asdf)[\s!.]*$/i.test(value)) return false
  if (value.length >= 120) return true
  return value.split(' ').filter(Boolean).length >= 8
}
