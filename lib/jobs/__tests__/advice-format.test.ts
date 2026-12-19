import { describe, expect, it } from 'vitest'
import { parseAdviceSections } from '../advice-format'

describe('parseAdviceSections', () => {
  it('splits the four labeled blocks', () => {
    const sections = parseAdviceSections(
      'Fit\nStrong design overlap.\n\nWhy it suits them\nRemote product work.\n\nGaps to close\nAdd ATS export proof.\n\nHow to tailor the application\nLead with India interview practice.'
    )
    expect(sections).toEqual([
      { heading: 'Fit', body: 'Strong design overlap.' },
      { heading: 'Why it suits them', body: 'Remote product work.' },
      { heading: 'Gaps to close', body: 'Add ATS export proof.' },
      { heading: 'How to tailor the application', body: 'Lead with India interview practice.' },
    ])
  })

  it('falls back to a single body when headings are missing', () => {
    expect(parseAdviceSections('Just a short note.')).toEqual([
      { heading: '', body: 'Just a short note.' },
    ])
  })
})
