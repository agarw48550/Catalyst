'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { ageFromDateOfBirth, parseAge } from '@/lib/jobs/eligibility'
import { useLanguage } from '@/lib/i18n/context'

export function ProfileAgeSettings() {
  const router = useRouter()
  const { user, isLoaded } = useUser()
  const { t } = useLanguage()
  const [age, setAge] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingProfile, setLoadingProfile] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [redoBusy, setRedoBusy] = useState(false)

  useEffect(() => {
    if (!isLoaded || !user) {
      queueMicrotask(() => setLoadingProfile(false))
      return
    }
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) setLoadingProfile(true)
    })
    void (async () => {
      try {
        const response = await fetch('/api/profile', { cache: 'no-store' })
        if (!response.ok) return
        const data = (await response.json()) as { age?: number | null; dateOfBirth?: string | null }
        if (cancelled) return
        setAge(data.age != null ? String(data.age) : '')
        setDateOfBirth(data.dateOfBirth || '')
      } catch {
        /* keep empty form */
      } finally {
        if (!cancelled) setLoadingProfile(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isLoaded, user])

  async function redoOnboarding() {
    setRedoBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((data as { error?: string }).error || 'Could not reset onboarding')
      }
      router.push('/dashboard/onboarding')
    } catch (redoError: unknown) {
      setError(redoError instanceof Error ? redoError.message : t('auth.ageSaveFailed'))
    } finally {
      setRedoBusy(false)
    }
  }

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
      setAge(data.age != null ? String(data.age) : '')
      setDateOfBirth(data.dateOfBirth || '')
      await user?.reload()
      setSaved(true)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('auth.ageSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!isLoaded || loadingProfile) return null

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
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Button type="button" className="w-full min-w-0 sm:w-auto" disabled={busy} onClick={() => void save()}>
          {busy ? t('auth.ageSaving') : t('settings.ageSave')}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full min-w-0 sm:w-auto"
          disabled={busy || redoBusy}
          onClick={() => void redoOnboarding()}
        >
          {redoBusy ? t('auth.ageSaving') : t('onboarding.redo')}
        </Button>
      </div>
      <p className="hm-dash__note mt-2">{t('onboarding.redoHint')}</p>
    </section>
  )
}
