'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import {
  defaultOnboardingGoal,
  ONBOARDING_GOALS,
  onboardingDestination,
  type OnboardingGoal,
} from '@/lib/onboarding/goals'
import {
  ageFromDateOfBirth,
  ageFromMetadata,
  eligibilityForAge,
  parseAge,
} from '@/lib/jobs/eligibility'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'

const RESUME_SESSION_KEY = 'catalyst_onboarding_resume'

type LocationSuggestion = {
  label: string
  city?: string
  region?: string
  country?: string
  countryCode?: string
}

const GOAL_LABELS: Record<OnboardingGoal, TranslationKey> = {
  internship: 'onboarding.goalInternship',
  job: 'onboarding.goalJob',
  reach_out: 'onboarding.goalReachOut',
  resume: 'onboarding.goalResume',
}

type Step = 'age' | 'goal' | 'details'

function buildDestinationHref(
  goal: OnboardingGoal,
  field: string,
  location: string,
): string {
  const dest = onboardingDestination(goal)
  if (dest.href === '/dashboard/resume') return dest.href

  const params = new URLSearchParams()
  const fieldTrim = field.trim().slice(0, 120)
  const locationTrim = location.trim().slice(0, 120)
  if (fieldTrim) params.set('field', fieldTrim)
  if (locationTrim) params.set('location', locationTrim)
  if (dest.kind) params.set('kind', dest.kind)
  if (dest.resultMode) {
    params.set('resultMode', dest.resultMode)
    params.set('mode', dest.resultMode)
  }
  const qs = params.toString()
  return qs ? `${dest.href}?${qs}` : dest.href
}

export function OnboardingWizard() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <OnboardingWizardInner user={null} isLoaded />
  }
  return <OnboardingWizardWithClerk />
}

function OnboardingWizardWithClerk() {
  const { user, isLoaded } = useUser()
  return <OnboardingWizardInner user={user} isLoaded={isLoaded} />
}

function OnboardingWizardInner({
  user,
  isLoaded,
}: {
  user:
    | {
        publicMetadata?: Record<string, unknown> | null
        reload?: () => Promise<unknown>
      }
    | null
    | undefined
  isLoaded: boolean
}) {
  const router = useRouter()
  const { t } = useLanguage()

  const savedAge = ageFromMetadata(user?.publicMetadata)

  const [step, setStep] = useState<Step>(() => (savedAge != null ? 'goal' : 'age'))
  const [ageInput, setAgeInput] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [resolvedAge, setResolvedAge] = useState<number | null>(savedAge)
  const [goal, setGoal] = useState<OnboardingGoal>(() =>
    defaultOnboardingGoal(savedAge),
  )
  const [field, setField] = useState('')
  const [location, setLocation] = useState('')
  const [resumeText, setResumeText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([])
  const [suggestOpen, setSuggestOpen] = useState(false)
  const suggestTimer = useRef<number | null>(null)

  useEffect(() => {
    const nextAge = ageFromMetadata(user?.publicMetadata)
    setResolvedAge(nextAge)
    if (nextAge != null) {
      setStep((current) => (current === 'age' ? 'goal' : current))
    }
  }, [user?.publicMetadata])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const response = await fetch('/api/onboarding', { cache: 'no-store' })
        if (!response.ok || cancelled) return
        const data = (await response.json()) as {
          onboarding?: {
            goal?: string | null
            field?: string | null
            location?: string | null
          }
        }
        const row = data.onboarding
        if (!row || cancelled) return
        if (row.goal && ONBOARDING_GOALS.includes(row.goal as OnboardingGoal)) {
          setGoal(row.goal as OnboardingGoal)
        }
        if (row.field) setField(row.field)
        if (row.location) setLocation(row.location)
      } catch {
        /* keep defaults */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const effectiveAge = resolvedAge ?? savedAge
  const eligibility = eligibilityForAge(effectiveAge)
  const availableGoals = useMemo(() => {
    const elig = eligibilityForAge(effectiveAge)
    return ONBOARDING_GOALS.filter((item) => {
      if (item === 'resume') return true
      if (item === 'reach_out') return elig.ok || effectiveAge == null
      if (item === 'job') return elig.ok && elig.canJob
      if (item === 'internship') return elig.ok && elig.canInternship
      return true
    })
  }, [effectiveAge])

  useEffect(() => {
    if (!availableGoals.includes(goal) && availableGoals.length > 0) {
      setGoal(availableGoals[0])
    }
  }, [availableGoals, goal])

  function queueLocationSuggest(query: string) {
    if (suggestTimer.current) window.clearTimeout(suggestTimer.current)
    if (query.trim().length < 2) {
      setSuggestions([])
      setSuggestOpen(false)
      return
    }
    suggestTimer.current = window.setTimeout(() => {
      const q = query.trim()
      const loc = `${q} ${location || ''}`.toLowerCase()
      const countryHint = /\bsingapore\b|\bsg\b/.test(loc)
        ? 'SG'
        : /\bindia\b|\bbengaluru\b|\bbangalore\b|\bchennai\b|\bmumbai\b|\bdelhi\b/.test(loc)
          ? 'IN'
          : ''
      const countryParam = countryHint ? `&country=${countryHint}` : ''
      void fetch(`/api/jobs/location/suggest?q=${encodeURIComponent(q)}${countryParam}`)
        .then(async (response) => {
          if (!response.ok) return
          const payload = (await response.json()) as { suggestions?: LocationSuggestion[] }
          const next = Array.isArray(payload.suggestions) ? payload.suggestions : []
          setSuggestions(next)
          setSuggestOpen(next.length > 0)
        })
        .catch(() => undefined)
    }, 250)
  }

  function pickSuggestion(suggestion: LocationSuggestion) {
    setLocation(suggestion.label)
    setSuggestions([])
    setSuggestOpen(false)
  }

  async function saveAgeStep(): Promise<boolean> {
    if (effectiveAge != null) {
      setStep('goal')
      return true
    }
    setBusy(true)
    setError(null)
    try {
      const payload: { age?: number; dateOfBirth?: string | null } = {}
      if (dateOfBirth.trim()) {
        const fromDob = ageFromDateOfBirth(dateOfBirth.trim())
        if (fromDob == null) {
          setError(t('settings.ageDobInvalid'))
          return false
        }
        payload.dateOfBirth = dateOfBirth.trim()
        payload.age = fromDob
      } else {
        const parsed = parseAge(ageInput)
        if (parsed == null) {
          setError(t('auth.ageInvalid'))
          return false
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
      const nextAge = typeof data.age === 'number' ? data.age : payload.age!
      setResolvedAge(nextAge)
      setGoal(defaultOnboardingGoal(nextAge))
      await user?.reload?.()
      setStep('goal')
      return true
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('auth.ageSaveFailed'))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function skipOnboarding() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skip: true }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || 'Skip failed')
      }
      router.push('/dashboard')
    } catch (skipError: unknown) {
      setError(skipError instanceof Error ? skipError.message : t('auth.ageSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function finishOnboarding() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal,
          field: field.trim() || null,
          location: location.trim() || null,
          complete: true,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Could not save onboarding')
      }

      const trimmedResume = resumeText.trim()
      if (trimmedResume) {
        try {
          sessionStorage.setItem(RESUME_SESSION_KEY, trimmedResume)
        } catch {
          /* ignore storage failures */
        }
      }

      router.push(buildDestinationHref(goal, field, location))
    } catch (finishError: unknown) {
      setError(finishError instanceof Error ? finishError.message : t('auth.ageSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!isLoaded) return null

  const stepIndex = step === 'age' ? 0 : step === 'goal' ? 1 : 2

  return (
    <div className="hm-onboarding">
      <header className="hm-onboarding__header">
        <p className="hm-auth__kicker">{t('onboarding.title')}</p>
        <ol className="hm-onboarding__steps" aria-label={t('onboarding.title')}>
          <li className={stepIndex >= 0 ? 'is-active' : ''}>{t('onboarding.stepAge')}</li>
          <li className={stepIndex >= 1 ? 'is-active' : ''}>{t('onboarding.stepGoal')}</li>
          <li className={stepIndex >= 2 ? 'is-active' : ''}>{t('onboarding.stepDetails')}</li>
        </ol>
        <button
          type="button"
          className="hm-btn hm-btn--ghost hm-onboarding__skip"
          disabled={busy}
          onClick={() => void skipOnboarding()}
        >
          {t('onboarding.skip')}
        </button>
      </header>

      {error && (
        <p className="hm-auth__error" role="alert">
          {error}
        </p>
      )}

      {step === 'age' && (
        <section className="hm-onboarding__panel" aria-labelledby="onboarding-age-heading">
          <h1 id="onboarding-age-heading">{t('onboarding.stepAge')}</h1>
          {effectiveAge != null ? (
            <>
              <p className="hm-auth__lead">
                {t('auth.ageLabel')}: <strong>{effectiveAge}</strong>
              </p>
              <p className="hm-onboarding__privacy">{t('onboarding.privacy')}</p>
              <button
                type="button"
                className="hm-btn hm-btn--primary"
                disabled={busy}
                onClick={() => setStep('goal')}
              >
                {t('onboarding.next')}
              </button>
            </>
          ) : (
            <form
              className="hm-auth__form"
              onSubmit={(event) => {
                event.preventDefault()
                void saveAgeStep()
              }}
            >
              <p className="hm-onboarding__privacy">{t('onboarding.privacy')}</p>
              <div className="hm-onboarding__age-grid">
                <label htmlFor="onboarding-dob">
                  {t('settings.dobLabel')}
                  <input
                    id="onboarding-dob"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={dateOfBirth}
                    onChange={(event) => {
                      setDateOfBirth(event.target.value)
                      const next = ageFromDateOfBirth(event.target.value)
                      if (next != null) setAgeInput(String(next))
                    }}
                  />
                </label>
                <label htmlFor="onboarding-age">
                  {t('auth.ageLabel')}
                  <input
                    id="onboarding-age"
                    type="number"
                    inputMode="numeric"
                    min={10}
                    max={100}
                    value={ageInput}
                    onChange={(event) => {
                      setAgeInput(event.target.value)
                      if (event.target.value.trim()) setDateOfBirth('')
                    }}
                  />
                </label>
              </div>
              <button type="submit" className="hm-btn hm-btn--primary" disabled={busy}>
                {busy ? t('auth.ageSaving') : t('onboarding.next')}
              </button>
            </form>
          )}
        </section>
      )}

      {step === 'goal' && (
        <section className="hm-onboarding__panel" aria-labelledby="onboarding-goal-heading">
          <h1 id="onboarding-goal-heading">{t('onboarding.stepGoal')}</h1>
          <fieldset className="hm-choice">
            <legend className="sr-only">{t('onboarding.stepGoal')}</legend>
            <div className="hm-choice__grid">
              {availableGoals.map((item) => (
                <label
                  key={item}
                  className={`hm-choice__card${goal === item ? ' is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="onboarding-goal"
                    checked={goal === item}
                    onChange={() => setGoal(item)}
                  />
                  <span className="hm-choice__title">{t(GOAL_LABELS[item])}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {!eligibility.ok && effectiveAge != null && (
            <p className="hm-dash__note" role="status">
              {eligibility.reason === 'too_young' ? t('eligibility.tooYoung') : t('auth.ageLead')}
            </p>
          )}
          <div className="hm-onboarding__nav">
            {effectiveAge == null ? (
              <button
                type="button"
                className="hm-btn hm-btn--ghost"
                disabled={busy}
                onClick={() => setStep('age')}
              >
                {t('onboarding.back')}
              </button>
            ) : null}
            <button
              type="button"
              className="hm-btn hm-btn--primary"
              disabled={busy}
              onClick={() => setStep('details')}
            >
              {t('onboarding.next')}
            </button>
          </div>
        </section>
      )}

      {step === 'details' && (
        <section className="hm-onboarding__panel" aria-labelledby="onboarding-details-heading">
          <h1 id="onboarding-details-heading">{t('onboarding.stepDetails')}</h1>
          <form
            className="hm-auth__form hm-onboarding__details"
            onSubmit={(event) => {
              event.preventDefault()
              void finishOnboarding()
            }}
          >
            <label htmlFor="onboarding-field">
              {t('onboarding.fieldLabel')}
              <input
                id="onboarding-field"
                value={field}
                onChange={(event) => setField(event.target.value)}
                placeholder={t('onboarding.fieldPlaceholder')}
                maxLength={120}
                autoComplete="off"
              />
            </label>
            <label htmlFor="onboarding-location" className="hm-jobs__location">
              {t('onboarding.locationLabel')}
              <input
                id="onboarding-location"
                value={location}
                onChange={(event) => {
                  setLocation(event.target.value)
                  queueLocationSuggest(event.target.value)
                }}
                onFocus={() => {
                  if (suggestions.length > 0) setSuggestOpen(true)
                }}
                onBlur={() => {
                  window.setTimeout(() => setSuggestOpen(false), 150)
                }}
                placeholder={t('onboarding.locationPlaceholder')}
                autoComplete="off"
                role="combobox"
                aria-expanded={suggestOpen}
                aria-controls="onboarding-location-suggestions"
                aria-autocomplete="list"
              />
              {suggestOpen && suggestions.length > 0 ? (
                <ul
                  id="onboarding-location-suggestions"
                  className="hm-jobs__suggest"
                  role="listbox"
                >
                  {suggestions.map((suggestion) => (
                    <li key={suggestion.label} role="option">
                      <button
                        type="button"
                        className="hm-jobs__suggest-item"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => pickSuggestion(suggestion)}
                      >
                        {suggestion.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </label>
            <label htmlFor="onboarding-resume">
              {t('onboarding.resumeOptional')}
              <textarea
                id="onboarding-resume"
                className="hm-onboarding__resume"
                value={resumeText}
                onChange={(event) => setResumeText(event.target.value)}
                placeholder={t('onboarding.resumeHint')}
                rows={5}
              />
            </label>
            <p className="hm-dash__note">{t('onboarding.resumeHint')}</p>
            <div className="hm-onboarding__nav">
              <button
                type="button"
                className="hm-btn hm-btn--ghost"
                disabled={busy}
                onClick={() => setStep('goal')}
              >
                {t('onboarding.back')}
              </button>
              <button type="submit" className="hm-btn hm-btn--primary" disabled={busy}>
                {busy ? t('jobs.searching') : t('onboarding.finish')}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  )
}