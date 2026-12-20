import { describe, expect, it } from 'vitest'
import { isMissingColumnError, missingColumnName } from '../missing-column'

describe('missing column errors', () => {
  it('detects the Preview listing_kind schema-cache error', () => {
    const error = {
      code: 'PGRST204',
      message: "Could not find the 'listing_kind' column of 'job_applications' in the schema cache",
    }
    expect(isMissingColumnError(error)).toBe(true)
    expect(missingColumnName(error)).toBe('listing_kind')
  })
})
