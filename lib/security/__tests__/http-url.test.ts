import { describe, expect, it } from 'vitest'
import { httpUrlSchema, isHttpUrl } from '../http-url'

describe('httpUrlSchema', () => {
  it('accepts http and https', () => {
    expect(isHttpUrl('https://example.com/path')).toBe(true)
    expect(isHttpUrl('http://example.com')).toBe(true)
    expect(httpUrlSchema.safeParse('https://careers.example.com/jobs/1').success).toBe(true)
  })

  it('rejects javascript and data URLs', () => {
    expect(isHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpUrl('data:text/html,hi')).toBe(false)
    expect(httpUrlSchema.safeParse('javascript:void(0)').success).toBe(false)
  })
})
