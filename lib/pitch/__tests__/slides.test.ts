import { describe, expect, it } from 'vitest'
import { PITCH_SLIDES } from '@/lib/pitch/slides'

describe('PITCH_SLIDES', () => {
  it('covers the investor narrative without a fake traction slide', () => {
    const ids = PITCH_SLIDES.map((slide) => slide.id)
    expect(ids).toEqual([
      'title',
      'problem',
      'solution',
      'how',
      'jobs',
      'resume',
      'interview',
      'email',
      'tracker',
      'safety',
      'live',
      'roadmap',
      'close',
    ])
    expect(ids).not.toContain('traction')
  })
})
