import { describe, expect, it } from 'vitest'
import {
  canonicalizeListingUrl,
  decodeHtmlEntities,
  isGenericCareersListUrl,
  listingIdentityKey,
  preferDeeperJobUrl,
} from '../listing-url'

describe('listing URL canonicalize', () => {
  it('html-decodes ampersands and upgrades http', () => {
    expect(decodeHtmlEntities('a&amp;b')).toBe('a&b')
    expect(
      canonicalizeListingUrl(
        'http://job-boards.greenhouse.io/embed/job_app?for=squarepointcapital&amp;token=6201998'
      )
    ).toBe('https://job-boards.greenhouse.io/embed/job_app?for=squarepointcapital&token=6201998')
  })

  it('maps a Squarepoint careers-list URL with a job id to the job page', () => {
    expect(
      canonicalizeListingUrl('https://www.squarepoint-capital.com/open-opportunities?id=6201998&gh_jid=6201998')
    ).toBe('https://job-boards.greenhouse.io/embed/job_app?for=squarepointcapital&token=6201998')
  })

  it('treats LVMH locale URLs with the same job id as one listing', () => {
    expect(listingIdentityKey('https://www.lvmh.com/en/jobs/FRSH01078')).toBe(
      listingIdentityKey('https://www.lvmh.com/it/jobs/FRSH01078')
    )
  })

  it('treats bare /careers/job without gh_jid as a generic list URL', () => {
    expect(isGenericCareersListUrl('https://www.fivetran.com/careers/job')).toBe(true)
    expect(
      isGenericCareersListUrl('https://www.fivetran.com/careers/job?gh_jid=7798462003')
    ).toBe(false)
  })

  it('never replaces a deeper Fivetran job URL with a shallower canonical', () => {
    const deep = 'https://www.fivetran.com/careers/job?gh_jid=7798462003'
    const shallow = 'https://www.fivetran.com/careers/job'
    expect(preferDeeperJobUrl(deep, shallow)).toBe(deep)
  })
})
