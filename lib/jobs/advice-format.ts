export interface AdviceSection {
  heading: string
  body: string
}

const KNOWN: Record<string, string> = {
  fit: 'Fit',
  'why it suits them': 'Why it suits them',
  'gaps to close': 'Gaps to close',
  'how to tailor the application': 'How to tailor the application',
}

/** Split model advice into labeled sections for styled rendering. */
export function parseAdviceSections(advice: string): AdviceSection[] {
  const lines = advice.replace(/\r\n/g, '\n').split('\n')
  const sections: AdviceSection[] = []
  let current: AdviceSection | null = null

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    const known = KNOWN[line.toLowerCase()]
    if (known) {
      if (current) sections.push(current)
      current = { heading: known, body: '' }
      continue
    }
    if (!current) {
      current = { heading: '', body: line }
    } else {
      current.body = current.body ? `${current.body} ${line}` : line
    }
  }
  if (current) sections.push(current)
  return sections.length ? sections : [{ heading: '', body: advice.trim() }]
}
