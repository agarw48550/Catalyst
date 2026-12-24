import { describe, expect, it } from 'vitest'
import { extractLastJsonObject } from '@/lib/ai/extract-json'

describe('extractLastJsonObject', () => {
  it('reads the last JSON object after Gemma reasoning text', () => {
    const text = `Let me think about the bullet.
{"suggestion":"partial"}
Final answer:
{"suggestion":"Built a school club site"}`
    expect(extractLastJsonObject(text)).toEqual({ suggestion: 'Built a school club site' })
  })

  it('reads fenced JSON', () => {
    expect(extractLastJsonObject('```json\n{"ok":true}\n```')).toEqual({ ok: true })
  })
})
