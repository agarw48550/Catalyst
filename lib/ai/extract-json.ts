import { cleanProseResponse } from '@/lib/ai/openrouter'

/** Walk from `start` and return the end index (exclusive) of the matching `}` for that `{`. */
function matchingObjectEnd(text: string, start: number): number | null {
  if (text[start] !== '{') return null
  let depth = 0
  let inString = false
  let escape = false
  for (let i = start; i < text.length; i += 1) {
    const char = text[i]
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
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return i + 1
      if (depth < 0) return null
    }
  }
  return null
}

/**
 * Collect outermost (top-level) JSON objects in document order.
 * Nested `{…}` inside a parent are not returned separately.
 */
export function extractTopLevelJsonObjects(text: string): unknown[] {
  const cleaned = cleanProseResponse(text)
  const objects: unknown[] = []
  let i = 0
  while (i < cleaned.length) {
    if (cleaned[i] !== '{') {
      i += 1
      continue
    }
    const end = matchingObjectEnd(cleaned, i)
    if (end == null) {
      i += 1
      continue
    }
    const slice = cleaned.slice(i, end)
    try {
      objects.push(JSON.parse(slice))
      i = end
    } catch {
      i += 1
    }
  }
  return objects
}

/**
 * Prefer the last outermost JSON object in a model reply.
 * Gemma often prefixes reasoning or a partial object before the real payload;
 * scanning nested `{` starts from the end incorrectly returns the innermost object.
 */
export function extractLastJsonObject(text: string): unknown {
  const objects = extractTopLevelJsonObjects(text)
  if (!objects.length) {
    throw new Error('AI response did not contain a JSON object')
  }
  return objects[objects.length - 1]
}

/**
 * Prefer a top-level object that passes `prefer`, else the last outermost object.
 */
export function extractJsonObjectPreferring(
  text: string,
  prefer: (value: unknown) => boolean,
): unknown {
  const objects = extractTopLevelJsonObjects(text)
  if (!objects.length) {
    throw new Error('AI response did not contain a JSON object')
  }
  for (let i = objects.length - 1; i >= 0; i -= 1) {
    if (prefer(objects[i])) return objects[i]
  }
  return objects[objects.length - 1]
}
