import { beforeEach, describe, expect, it } from 'vitest'
import {
  RECENT_SEARCHES_KEY,
  buildSuggestedSearches,
  chipLabel,
  findSearchHref,
  pushRecentSearch,
  readRecentSearches,
} from '../search-chips'

function memoryStorage(seed: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(seed))
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, String(value))
    },
  }
}

describe('dashboard search chips', () => {
  let storage: Storage

  beforeEach(() => {
    storage = memoryStorage()
  })

  it('stores recent searches newest first without duplicates', () => {
    pushRecentSearch({ field: 'Data analyst', location: 'Remote', kind: 'internship' }, storage)
    pushRecentSearch({ field: 'Design intern', location: 'Singapore', kind: 'internship' }, storage)
    pushRecentSearch({ field: 'Data analyst', location: 'Remote', kind: 'internship' }, storage)

    expect(readRecentSearches(storage)).toEqual([
      { field: 'Data analyst', location: 'Remote', kind: 'internship' },
      { field: 'Design intern', location: 'Singapore', kind: 'internship' },
    ])
    expect(storage.getItem(RECENT_SEARCHES_KEY)).toContain('Data analyst')
  })

  it('builds suggested searches from preferred location and job titles', () => {
    const suggested = buildSuggestedSearches({
      preferredLocation: 'Singapore',
      recent: [{ field: 'Data analyst', location: 'Singapore', kind: 'internship' }],
      jobTitles: ['Marketing Intern | Acme (Remote)'],
    })

    expect(suggested[0]?.field).toMatch(/Marketing/i)
    expect(suggested[0]?.location).toBe('Singapore')
    expect(suggested.some((chip) => /data analyst/i.test(chip.field))).toBe(false)
    expect(suggested).toHaveLength(3)
  })

  it('builds find hrefs and labels', () => {
    const chip = { field: 'Product design', location: 'India', kind: 'internship' as const }
    expect(findSearchHref(chip)).toBe(
      '/dashboard/find?field=Product+design&location=India&kind=internship'
    )
    expect(chipLabel(chip)).toBe('Product design · India')
  })
})
