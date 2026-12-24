import { cleanProseResponse } from '@/lib/ai/openrouter'

function isBalancedObject(slice: string): boolean {
  let depth = 0
  let inString = false
  let escape = false
  for (const char of slice) {
    if (inString) {
      if (escape) {
        escape = false
        continue
      }
      if (char === '\\') {
        escape = true
        continue
      }
      if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      continue
    }
    if (char === '{') depth += 1
    if (char === '}') depth -= 1
    if (depth < 0) return false
  }
  return depth === 0 && !inString
}

/**
 * Pull the last complete JSON object out of a model reply.
 * Gemma often prefixes reasoning, fences, or a partial object before the real payload.
 */
export function extractLastJsonObject(text: string): unknown {
  const cleaned = cleanProseResponse(text)
  const starts: number[] = []
  for (let i = 0; i < cleaned.length; i += 1) {
    if (cleaned[i] === '{') starts.push(i)
  }

  for (let s = starts.length - 1; s >= 0; s -= 1) {
    const start = starts[s]
    for (let end = cleaned.length; end > start; end -= 1) {
      if (cleaned[end - 1] !== '}') continue
      const slice = cleaned.slice(start, end)
      if (!isBalancedObject(slice)) continue
      try {
        return JSON.parse(slice)
      } catch {
        // Keep scanning earlier end positions, then earlier starts.
      }
    }
  }

  throw new Error('AI response did not contain a JSON object')
}
