import { describe, expect, it } from 'vitest'
import { BUILDER_DRAFT_KEY, clearResumeBuilderLocalDraft } from '@/lib/resume/builder-preview'

describe('clearResumeBuilderLocalDraft', () => {
  it('removes the builder draft key', () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    } as Storage
    storage.setItem(BUILDER_DRAFT_KEY, '{"step":1}')
    clearResumeBuilderLocalDraft(storage)
    expect(storage.getItem(BUILDER_DRAFT_KEY)).toBeNull()
  })
})
