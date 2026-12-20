import { describe, expect, it } from 'vitest'
import {
  companyKeyFromName,
  deleteLocalDraft,
  gmailComposeUrl,
  isGmailSendEnabled,
  mailtoComposeUrl,
  readLocalDraft,
  wordCount,
  writeLocalDraft,
} from '../cold-email'
import { heuristicColdEmailSuggestions } from '../cold-email-heuristics'

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => {
      map.delete(key)
    },
    setItem: (key, value) => {
      map.set(key, String(value))
    },
  }
}

describe('cold email helpers', () => {
  it('keys blank company drafts so compose works without a preselected company', () => {
    expect(companyKeyFromName('')).toBe('new-draft')
    expect(companyKeyFromName('   ')).toBe('new-draft')
    expect(companyKeyFromName('DesignCo')).toBe('designco')
  })

  it('persists drafts in localStorage by company key', () => {
    const storage = memoryStorage()
    const key = companyKeyFromName('Acme Design Pte Ltd')
    writeLocalDraft(
      {
        companyKey: key,
        company: 'Acme Design Pte Ltd',
        toAddress: 'careers@acme.sg',
        subject: 'Work attachment enquiry',
        body: 'Hello…',
        resumeAttached: false,
        updatedAt: '2026-12-20T00:00:00.000Z',
      },
      storage
    )
    expect(readLocalDraft(key, storage)?.toAddress).toBe('careers@acme.sg')
  })

  it('persists a blank-company draft under new-draft', () => {
    const storage = memoryStorage()
    const key = companyKeyFromName('')
    writeLocalDraft(
      {
        companyKey: key,
        company: 'New draft',
        toAddress: '',
        subject: 'Work attachment enquiry',
        body: 'Hello from a blank compose',
        resumeAttached: false,
        updatedAt: '2026-12-20T00:00:00.000Z',
      },
      storage
    )
    expect(readLocalDraft('new-draft', storage)?.body).toContain('blank compose')
  })

  it('deletes local drafts by company key', () => {
    const storage = memoryStorage()
    const key = companyKeyFromName('DesignCo')
    writeLocalDraft(
      {
        companyKey: key,
        company: 'DesignCo',
        toAddress: '',
        subject: 'Hi',
        body: 'Body',
        resumeAttached: false,
        updatedAt: '2026-12-20T00:00:00.000Z',
      },
      storage
    )
    deleteLocalDraft(key, storage)
    expect(readLocalDraft(key, storage)).toBeNull()
  })

  it('builds Gmail and mailto compose URLs without inventing recipients', () => {
    expect(gmailComposeUrl({ to: 'hr@firm.sg', subject: 'Hi', body: 'Body' })).toContain(
      'mail.google.com/mail/'
    )
    expect(mailtoComposeUrl({ to: 'hr@firm.sg', subject: 'Hi' })).toMatch(/^mailto:/)
  })

  it('keeps Gmail send behind the feature flag', () => {
    expect(isGmailSendEnabled({ NEXT_PUBLIC_GMAIL_SEND_ENABLED: undefined })).toBe(false)
    expect(isGmailSendEnabled({ NEXT_PUBLIC_GMAIL_SEND_ENABLED: 'true' })).toBe(true)
  })

  it('flags missing checklist items without rewriting the student email', () => {
    const tips = heuristicColdEmailSuggestions({
      subject: 'Hi',
      body: 'I want an internship.',
      resumeAttached: false,
      company: 'DesignCo',
    })
    expect(tips.some((tip) => tip.checklistItem === 'subject')).toBe(true)
    expect(tips.some((tip) => tip.checklistItem === 'resume')).toBe(true)
    expect(wordCount('one two three')).toBe(3)
  })
})
