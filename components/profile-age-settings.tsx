'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { ageFromDateOfBirth, ageFromMetadata, dateOfBirthFromMetadata, parseAge } from '@/lib/jobs/eligibility'
import { useLanguage } from '@/lib/i18n/context'

export function ProfileAgeSettings() {
  const { user, isLoaded } = useUser()
  const { t } = useLanguage()
  const savedAge = ageFromMetadata(user?.publicMetadata)
  const savedDob = dateOfBirthFromMetadata(user?.publicMetadata)
  const [age, setAge] = useState(savedAge != null ? String(savedAge) : '')
  const [dateOfBirth, setDateOfBirth] = useState(savedDob || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const nextAge = ageFromMetadata(user?.publicMetadata)
    const nextDob = dateOfBirthFromMetadata(user?.publicMetadata)
    setAge(nextAge != null ? String(nextAge) : '')
    setDateOfBirth(nextDob || '')
  }, [user?.publicMetadata])

  async function save() {
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const payload: { age?: number; dateOfBirth?: string | null } = {}
      if (dateOfBirth.trim()) {
        const fromDob = ageFromDateOfBirth(dateOfBirth.trim())
        if (fromDob == null) {
          setError(t('settings.ageDobInvalid'))
          setBusy(false)
          return
        }
        payload.dateOfBirth = dateOfBirth.trim()
        payload.age = fromDob
      } else {
        const parsed = parseAge(age)
        if (parsed == null) {
          setError(t('auth.ageInvalid'))
          setBusy(false)
          return
        }
        payload.age = parsed
        payload.dateOfBirth = null
      }

      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || t('auth.ageSaveFailed'))
      }
      await user?.reload()
      setSaved(true)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('auth.ageSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!isLoaded) return null

  return (
    <section className="hm-dash__form-card mb-6 w-full max-w-3xl" aria-labelledby="settings-age-heading">
      <h2 id="settings-age-heading" className="text-lg font-semibold">
        {t('settings.ageHeading')}
      </h2>
      <p className="hm-dash__note mt-1">{t('settings.ageLead')}</p>
      <p className="hm-dash__note mt-2 rounded-[var(--radius-input)] border border-border/60 bg-muted/30 px-3 py-2 text-xs leading-relaxed">
        {t('settings.agePrivacy')}
      </p>
      <div className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1.5 text-sm">
          <span className="font-medium">{t('settings.dobLabel')}</span>
          <input
            type="date"
            className="h-11 w-full min-w-0 max-w-full rounded-[var(--radius-input)] border border-border bg-background px-3"
            value={dateOfBirth}
            onChange={(event) => {
              setDateOfBirth(event.target.value)
              const next = ageFromDateOfBirth(event.target.value)
              if (next != null) setAge(String(next))
            }}
            max={new Date().toISOString().slice(0, 10)}
          />
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm">
          <span className="font-medium">{t('auth.ageLabel')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={10}
            max={100}
            className="h-11 w-full min-w-0 max-w-full rounded-[var(--radius-input)] border border-border bg-background px-3"
            value={age}
            onChange={(event) => {
              setAge(event.target.value)
              if (event.target.value.trim()) setDateOfBirth('')
            }}
          />
        </label>
      </div>
      <p className="hm-dash__note mt-2">{t('settings.ageHint')}</p>
      {error && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {saved && !error && (
        <p className="mt-2 text-sm text-muted-foreground" role="status">
          {t('settings.ageSaved')}
        </p>
      )}
      <Button type="button" className="mt-4 w-full min-w-0 sm:w-auto" disabled={busy} onClick={() => void save()}>
        {busy ? t('auth.ageSaving') : t('settings.ageSave')}
      </Button>
    </section>
  )
}
