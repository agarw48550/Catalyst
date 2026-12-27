'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import { useLanguage } from '@/lib/i18n/context'
import { ageFromMetadata, parseAge } from '@/lib/jobs/eligibility'
import '@/app/marketing.css'

const PENDING_AGE_KEY = 'catalyst_pending_age'

export function rememberPendingAge(age: number) {
  try {
    sessionStorage.setItem(PENDING_AGE_KEY, String(age))
  } catch {
    // Ignore private-mode storage failures.
  }
}

function takePendingAge(): number | null {
  try {
    const value = sessionStorage.getItem(PENDING_AGE_KEY)
    sessionStorage.removeItem(PENDING_AGE_KEY)
    return parseAge(value)
  } catch {
    return null
  }
}

export function AgeGate({ children }: { children: React.ReactNode }) {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return <>{children}</>
  return <AgeGateInner>{children}</AgeGateInner>
}

function AgeGateInner({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser()
  const { t } = useLanguage()
  const savedAge = ageFromMetadata(user?.publicMetadata)
  const [age, setAge] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [readyAge, setReadyAge] = useState<number | null>(savedAge)

  useEffect(() => {
    setReadyAge(ageFromMetadata(user?.publicMetadata))
  }, [user?.publicMetadata])

  useEffect(() => {
    if (!isLoaded || !user || readyAge != null) return
    const pending = takePendingAge()
    if (pending == null) return
    void saveAge(pending)
    // saveAge is stable enough for this one-time handoff after signup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, user, readyAge])

  async function saveAge(nextAge: number) {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ age: nextAge }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload.error || t('auth.ageSaveFailed'))
      }
      await user?.reload()
      setReadyAge(nextAge)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('auth.ageSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!isLoaded) {
    return (
      <div className="hm-dash hm-dash--status" role="status" aria-live="polite">
        <p>{t('dash.opening')}</p>
      </div>
    )
  }
  if (!user || readyAge != null) return <>{children}</>

  return (
    <div className="hm-site hm-age-gate">
      <main id="main-content" className="hm-age-gate__sheet">
        <p className="hm-auth__kicker">{t('auth.kicker')}</p>
        <h1>{t('auth.ageTitle')}</h1>
        <p className="hm-auth__lead">{t('auth.ageLead')}</p>
        <form
          className="hm-auth__form"
          onSubmit={(event) => {
            event.preventDefault()
            const parsed = parseAge(age)
            if (parsed == null) {
              setError(t('auth.ageInvalid'))
              return
            }
            void saveAge(parsed)
          }}
        >
          <label htmlFor="account-age">
            {t('auth.ageLabel')}
            <input
              id="account-age"
              type="number"
              inputMode="numeric"
              min={10}
              max={100}
              value={age}
              onChange={(event) => setAge(event.target.value)}
              required
              aria-invalid={Boolean(error)}
            />
          </label>
          <p className="hm-auth__lead">{t('auth.ageHint')}</p>
          <p className="hm-auth__lead" style={{ fontSize: '0.85rem', opacity: 0.85 }}>
            {t('settings.agePrivacy')}
          </p>
          {error && (
            <p className="hm-auth__error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="hm-btn hm-btn--primary" disabled={busy}>
            {busy ? t('auth.ageSaving') : t('auth.ageSave')}
          </button>
        </form>
      </main>
    </div>
  )
}
