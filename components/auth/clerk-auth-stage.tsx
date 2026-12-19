'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSignIn, useSignUp } from '@clerk/nextjs'
import { ArrowLeft } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/context'
import { BlueprintStage } from '@/components/blueprint-stage'
import { rememberPendingAge } from '@/components/age-gate'
import { AppleMark, GoogleMark } from '@/components/auth/provider-marks'
import { parseAge } from '@/lib/jobs/eligibility'

type AuthMode = 'sign-in' | 'sign-up'
type OAuthStrategy = 'oauth_google' | 'oauth_apple'

function clerkErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return fallback
}

export function ClerkAuthStage({ mode }: { mode: AuthMode }) {
  const { t } = useLanguage()
  const router = useRouter()
  const { signIn, fetchStatus: signInStatus } = useSignIn()
  const { signUp, fetchStatus: signUpStatus } = useSignUp()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [age, setAge] = useState('')
  const [code, setCode] = useState('')
  const [pendingCode, setPendingCode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ready = Boolean(signIn && signUp) && signInStatus !== 'fetching' && signUpStatus !== 'fetching'
  const isSignUp = mode === 'sign-up'

  async function finishIfComplete() {
    if (isSignUp && signUp?.status === 'complete') {
      const parsedAge = parseAge(age)
      if (parsedAge != null) rememberPendingAge(parsedAge)
      await signUp.finalize({
        navigate: ({ decorateUrl }) => {
          const url = decorateUrl('/dashboard')
          window.location.href = url
        },
      })
      return true
    }
    if (!isSignUp && signIn?.status === 'complete') {
      await signIn.finalize({
        navigate: ({ decorateUrl }) => {
          const url = decorateUrl('/dashboard')
          window.location.href = url
        },
      })
      return true
    }
    return false
  }

  async function startOAuth(strategy: OAuthStrategy) {
    setError(null)
    setBusy(true)
    try {
      const target = isSignUp ? signUp : signIn
      if (!target) throw new Error(t('auth.clerkUnavailable'))
      if (isSignUp) {
        const parsedAge = parseAge(age)
        if (parsedAge == null) {
          setError(t('auth.ageInvalid'))
          return
        }
        rememberPendingAge(parsedAge)
      }
      const { error: ssoError } = await target.sso({
        strategy,
        redirectCallbackUrl: '/auth/sso-callback',
        redirectUrl: '/dashboard',
      })
      if (ssoError) {
        setError(clerkErrorMessage(ssoError, t('auth.oauthFailed')))
      }
    } catch (oauthError) {
      setError(clerkErrorMessage(oauthError, t('auth.oauthFailed')))
    } finally {
      setBusy(false)
    }
  }

  async function handleEmail(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (isSignUp) {
        if (!signUp) throw new Error(t('auth.clerkUnavailable'))
        const parsedAge = parseAge(age)
        if (parsedAge == null) {
          setError(t('auth.ageInvalid'))
          return
        }
        rememberPendingAge(parsedAge)
        const [firstName, ...rest] = fullName.trim().split(/\s+/)
        const { error: signUpError } = await signUp.password({
          emailAddress: email,
          password,
          firstName: firstName || undefined,
          lastName: rest.join(' ') || undefined,
        })
        if (signUpError) {
          setError(clerkErrorMessage(signUpError, t('auth.signupFailed')))
          return
        }
        if (signUp.status === 'missing_requirements' || signUp.status === 'needs_verification' as typeof signUp.status) {
          const send = await signUp.verifications.sendEmailCode()
          if (send.error) {
            setError(clerkErrorMessage(send.error, t('auth.signupFailed')))
            return
          }
          setPendingCode(true)
          return
        }
        if (!(await finishIfComplete())) {
          setError(t('auth.signupFailed'))
        }
        return
      }

      if (!signIn) throw new Error(t('auth.clerkUnavailable'))
      const { error: passwordError } = await signIn.password({
        emailAddress: email,
        password,
      })
      if (passwordError) {
        const { error: codeError } = await signIn.emailCode.sendCode({ emailAddress: email })
        if (codeError) {
          setError(clerkErrorMessage(passwordError, t('auth.loginFailed')))
          return
        }
        setPendingCode(true)
        return
      }
      if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
        setError(t('auth.needsMoreSteps'))
        return
      }
      if (!(await finishIfComplete())) {
        setError(t('auth.loginFailed'))
      }
    } catch (submitError) {
      setError(clerkErrorMessage(submitError, isSignUp ? t('auth.signupFailed') : t('auth.loginFailed')))
    } finally {
      setBusy(false)
    }
  }

  async function handleCode(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (isSignUp) {
        if (!signUp) throw new Error(t('auth.clerkUnavailable'))
        const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code })
        if (verifyError) {
          setError(clerkErrorMessage(verifyError, t('auth.codeFailed')))
          return
        }
      } else {
        if (!signIn) throw new Error(t('auth.clerkUnavailable'))
        const { error: verifyError } = await signIn.emailCode.verifyCode({ code })
        if (verifyError) {
          setError(clerkErrorMessage(verifyError, t('auth.codeFailed')))
          return
        }
      }
      if (!(await finishIfComplete())) {
        setError(t('auth.codeFailed'))
      }
    } catch (verifyError) {
      setError(clerkErrorMessage(verifyError, t('auth.codeFailed')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="hm-site hm-auth">
      <BlueprintStage />
      <div className="hm-auth__wrap">
        <Link href="/" className="hm-auth__back">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('auth.backHome')}
        </Link>
        <section id="main-content" className="hm-auth__sheet" aria-labelledby="auth-title">
          <p className="hm-auth__kicker">{t('auth.kicker')}</p>
          <h1 id="auth-title">{isSignUp ? t('auth.signup.title') : t('auth.login.title')}</h1>
          <p className="hm-auth__lead">{isSignUp ? t('auth.signup.subtitle') : t('auth.login.subtitle')}</p>

          <div className="hm-auth__oauth">
            <button
              type="button"
              className="hm-btn hm-auth__oauth-btn"
              onClick={() => startOAuth('oauth_google')}
              disabled={!ready || busy}
            >
              <GoogleMark />
              {busy ? t('auth.login.loading') : t('auth.continueGoogle')}
            </button>
            <button
              type="button"
              className="hm-btn hm-auth__oauth-btn"
              onClick={() => startOAuth('oauth_apple')}
              disabled={!ready || busy}
            >
              <AppleMark />
              {t('auth.continueApple')}
            </button>
          </div>

          <p className="hm-auth__divider">{t('auth.orContinue')}</p>

          {error && (
            <p className="hm-auth__error" role="alert">
              {t('interview.error')}: {error}
            </p>
          )}

          {!ready && (
            <p className="hm-auth__lead" role="status">
              {t('auth.clerkUnavailable')}
            </p>
          )}

          {pendingCode ? (
            <form onSubmit={handleCode} className="hm-auth__form">
              <label htmlFor="auth-code">
                {t('auth.codeLabel')}
                <input
                  id="auth-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                  aria-invalid={Boolean(error)}
                />
              </label>
              <button type="submit" className="hm-btn hm-btn--primary" disabled={busy}>
                {busy ? t('auth.login.loading') : t('auth.verifyCode')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmail} className="hm-auth__form">
              {isSignUp && (
                <>
                  <label htmlFor="auth-name">
                    {t('auth.fullName')}
                    <input
                      id="auth-name"
                      autoComplete="name"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      required
                      aria-invalid={Boolean(error)}
                    />
                  </label>
                  <label htmlFor="auth-age">
                    {t('auth.ageLabel')}
                    <input
                      id="auth-age"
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
                </>
              )}
              <label htmlFor="auth-email">
                {t('auth.email')}
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  aria-invalid={Boolean(error)}
                />
              </label>
              <label htmlFor="auth-password">
                {t('auth.password')}
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={8}
                  aria-invalid={Boolean(error)}
                />
              </label>
              <button type="submit" className="hm-btn hm-btn--primary" disabled={!ready || busy}>
                {busy
                  ? isSignUp
                    ? t('auth.signup.loading')
                    : t('auth.login.loading')
                  : isSignUp
                    ? t('auth.signup.submit')
                    : t('auth.login.submit')}
              </button>
            </form>
          )}

          <div id="clerk-captcha" />

          <p className="hm-auth__switch">
            {isSignUp ? t('auth.signup.hasAccount') : t('auth.login.noAccount')}{' '}
            <Link href={isSignUp ? '/auth/login' : '/auth/signup'}>
              {isSignUp ? t('auth.signup.signIn') : t('auth.login.signUp')}
            </Link>
          </p>
          <button type="button" className="hm-auth__skip" onClick={() => router.push('/')}>
            {t('auth.backHome')}
          </button>
        </section>
      </div>
    </div>
  )
}
