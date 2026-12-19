import { describe, expect, it } from 'vitest'
import { canonicalizeListingUrl, decodeHtmlEntities } from '../listing-url'

describe('listing URL canonicalize', () => {
  it('html-decodes ampersands and upgrades http', () => {
    expect(decodeHtmlEntities('a&amp;b')).toBe('a&b')
    expect(
      canonicalizeListingUrl(
        'http://job-boards.greenhouse.io/embed/job_app?for=squarepointcapital&amp;token=6201998'
      )
    ).toBe('https://boards.greenhouse.io/squarepointcapital/jobs/6201998')
  })
})
