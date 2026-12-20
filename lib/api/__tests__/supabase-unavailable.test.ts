import { describe, expect, it } from 'vitest'
import { isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

describe('isMissingSupabaseEnv', () => {
  it('detects the missing environment throw from the Supabase client helper', () => {
    expect(
      isMissingSupabaseEnv(new Error('Missing Supabase environment variables: NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL)'))
    ).toBe(true)
    expect(isMissingSupabaseEnv(new Error('Unauthorized'))).toBe(false)
  })
})
