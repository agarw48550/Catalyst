'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useClerk, useSignIn, useSignUp } from '@clerk/nextjs'
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/context'
import { BlueprintStage } from '@/components/blueprint-stage'
import { rememberPendingAge } from '@/components/age-gate'
import { AppleMark, GoogleMark } from '@/components/auth/provider-marks'
import { parseAge } from '@/lib/jobs/eligibility'
import {
  buildMissingSignUpUpdate,
  classifyVerificationError,
  clerkErrorCode,
  clerkErrorText,
  leftoverInteractiveSignUpFields,
  mergeSignUpSnapshots,
  needsEmailVerification,
  shouldSendEmailCode,
  splitFullName,
  usernameFromEmail,
  type SignUpLike,
} from '@/lib/auth/signup-flow'

type AuthMode = 'sign-in' | 'sign-up'
type OAuthStrategy = 'oauth_google' | 'oauth_apple'
type BusyAction = 'google' | 'apple' | 'email' | 'code' | 'resend' | null
type FieldError = 'age' | 'code' | null

const RESEND_COOLDOWN_S = 30

function clerkErrorMessage(error: unknown, fallback: string) {
  const text = clerkErrorText(error)
  if (text) return text
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return fallback
}

export function ClerkAuthStage({ mode }: { mode: AuthMode }) {
  const { t } = useLanguage()
  const router = useRouter()
  const clerk = useClerk()
  const { signIn, fetchStatus: signInStatus } = useSignIn()
  const { signUp, fetchStatus: signUpStatus } = useSignUp()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fullName, setFullName] = useState('')
  const [age, setAge] = useState('')
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  const [legalAccepted, setLegalAccepted] = useState(false)
  const [needPhone, setNeedPhone] = useState(false)
  const [needLegal, setNeedLegal] = useState(false)
  const [pendingCode, setPendingCode] = useState(false)
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<FieldError>(null)
  const [resendIn, setResendIn] = useState(0)
  const emailCodeSentFor = useRef<string | null>(null)
  const signUpCreated = useRef(false)

  const clerkLoaded = Boolean(clerk.loaded && signIn && signUp)
  const fetching = signInStatus === 'fetching' || signUpStatus === 'fetching'
  const busy = busyAction != null
  const isSignUp = mode === 'sign-up'

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(() => setResendIn((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  function signUpSnapshots(): Array<SignUpLike | null> {
    const classic = clerk.client?.signUp as unknown as (SignUpLike & { __internal_future?: SignUpLike }) | undefined
    return [classic?.__internal_future ?? null, classic ?? null, (signUp as unknown as SignUpLike | null) ?? null]
  }

  function liveSignUp(): SignUpLike {
    const snapshots = signUpSnapshots()
    const merged = mergeSignUpSnapshots(snapshots)
    const verification = snapshots.map((item) => item?.verifications?.emailAddress).find(Boolean) ?? null
    return {
      ...merged,
      id: merged.id ?? undefined,
      missingFields: merged.missingFields,
      unverifiedFields: merged.unverifiedFields,
      verifications: { emailAddress: verification },
    }
  }

  function logSignUpProgress(label: string) {
    if (process.env.NODE_ENV === 'production') return
    const current = liveSignUp()
    console.info(`[sign-up] ${label}`, {
      status: current.status,
      missingFields: current.missingFields,
      unverifiedFields: current.unverifiedFields,
    })
  }

  function syncInteractiveRequirements() {
    const leftover = leftoverInteractiveSignUpFields(liveSignUp().missingFields ?? [])
    setNeedLegal(leftover.legal)
    setNeedPhone(leftover.phone)
    return leftover
  }

  async function fillMissingSignUpFields() {
    if (!signUp) return
    logSignUpProgress('before fill')
    const current = liveSignUp()
    if (current.status === 'complete') return

    const missing = new Set(current.missingFields ?? [])
    const emailVerified = !(current.unverifiedFields ?? []).includes('email_address')
    if (!current.username && (missing.has('username') || (emailVerified && current.status === 'missing_requirements'))) {
      missing.add('username')
    }

    if (missing.has('username')) {
      let filled = false
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const username = usernameFromEmail(email, attempt)
        const { error: updateError } = await signUp.update({ username })
        if (!updateError) {
          filled = true
          break
        }
        const taken = /identifier_exists|username/.test(`${clerkErrorCode(updateError)} ${clerkErrorText(updateError)}`.toLowerCase())
        if (!taken || attempt === 4) throw updateError
      }
      if (filled) missing.delete('username')
    }

    const names = splitFullName(fullName)
    const payload = buildMissingSignUpUpdate([...missing], {
      email,
      password,
      fullName,
      username: usernameFromEmail(email),
      phoneNumber: phone.trim() || undefined,
      legalAccepted,
    })
    delete payload.username
    // Names are optional on this Clerk instance, so they may not appear in
    // missingFields — still write them whenever the user entered a Full Name.
    if (names.firstName) {
      payload.firstName = names.firstName
      payload.lastName = names.lastName
    }
    if (Object.keys(payload).length > 0) {
      const { error: updateError } = await signUp.update(payload)
      if (updateError) throw updateError
    }
    logSignUpProgress('after fill')
  }

  async function finishIfComplete() {
    const currentSignUp = liveSignUp()
    if (isSignUp && currentSignUp.status === 'complete' && signUp) {
      const parsedAge = parseAge(age)
      if (parsedAge != null) rememberPendingAge(parsedAge)
      const sessionId = currentSignUp.createdSessionId || signUp.createdSessionId
      if (sessionId && typeof clerk.setActive === 'function') {
        await clerk.setActive({
          session: sessionId,
          navigate: ({ decorateUrl }) => {
            const url = decorateUrl('/dashboard')
            window.location.href = url
          },
        })
        return true
      }
      await signUp.finalize({
        navigate: ({ decorateUrl }) => {
          const url = decorateUrl('/dashboard')
          window.location.href = url
        },
      })
      return true
    }
    const currentSignIn = signIn
    if (!isSignUp && currentSignIn?.status === 'complete') {
      await currentSignIn.finalize({
        navigate: ({ decorateUrl }) => {
          const url = decorateUrl('/dashboard')
          window.location.href = url
        },
      })
      return true
    }
    return false
  }

  async function sendSignUpEmailCode(force = false) {
    if (!signUp) throw new Error(t('auth.clerkUnavailable'))
    const current = liveSignUp()
    const signUpId = current?.id || signUp.id || 'pending'
    if (!force && emailCodeSentFor.current === signUpId) return
    if (!force && !shouldSendEmailCode(current)) {
      emailCodeSentFor.current = signUpId
      return
    }
    const send = await signUp.verifications.sendEmailCode()
    if (send.error) {
      throw send.error
    }
    emailCodeSentFor.current = liveSignUp().id || signUpId
    setResendIn(RESEND_COOLDOWN_S)
  }

  async function startOAuth(strategy: OAuthStrategy) {
    setError(null)
    setFieldError(null)
    setBusyAction(strategy === 'oauth_google' ? 'google' : 'apple')
    try {
      const target = isSignUp ? signUp : signIn
      if (!target) throw new Error(t('auth.clerkUnavailable'))
      if (isSignUp) {
        const parsedAge = parseAge(age)
        if (parsedAge == null) {
          setFieldError('age')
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
      setBusyAction(null)
    }
  }

  async function handleEmail(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setFieldError(null)
    setBusyAction('email')
    try {
      if (isSignUp) {
        if (!signUp) throw new Error(t('auth.clerkUnavailable'))
        const parsedAge = parseAge(age)
        if (parsedAge == null) {
          setFieldError('age')
          setError(t('auth.ageInvalid'))
          return
        }
        rememberPendingAge(parsedAge)
        const names = splitFullName(fullName)
        if (signUpCreated.current) {
          await fillMissingSignUpFields()
          const leftover = syncInteractiveRequirements()
          if (leftover.legal || leftover.phone) {
            setError(leftover.legal ? t('auth.signupNeedLegal') : t('auth.signupNeedPhone'))
            return
          }
          const current = liveSignUp()
          if (needsEmailVerification(current) || needsEmailVerification(signUp as unknown as SignUpLike)) {
            await sendSignUpEmailCode()
            setPendingCode(true)
            return
          }
          if (!(await finishIfComplete())) setError(t('auth.signupFailed'))
          return
        }
        // Call password() exactly once. A second create burns the Turnstile token
        // and leaves nothing for Clerk to show in #clerk-captcha.
        const { error: signUpError } = await signUp.password({
          emailAddress: email,
          password,
          username: usernameFromEmail(email),
          firstName: names.firstName || undefined,
          lastName: names.lastName || undefined,
          ...(legalAccepted ? { legalAccepted: true } : {}),
        })
        if (signUpError) {
          setError(clerkErrorMessage(signUpError, t('auth.signupFailed')))
          return
        }
        signUpCreated.current = true
        await fillMissingSignUpFields()
        const leftover = syncInteractiveRequirements()
        if (leftover.legal || leftover.phone) {
          setError(leftover.legal ? t('auth.signupNeedLegal') : t('auth.signupNeedPhone'))
          return
        }
        const current = liveSignUp()
        if (needsEmailVerification(current) || needsEmailVerification(signUp as unknown as SignUpLike)) {
          await sendSignUpEmailCode()
          setPendingCode(true)
          return
        }
        if (!(await finishIfComplete())) {
          await fillMissingSignUpFields()
          if (!(await finishIfComplete())) {
            logSignUpProgress('still incomplete after create')
            setError(t('auth.signupFailed'))
          }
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
        setResendIn(RESEND_COOLDOWN_S)
        return
      }
      if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
        const { error: codeError } = await signIn.emailCode.sendCode({ emailAddress: email })
        if (codeError) {
          setError(clerkErrorMessage(codeError, t('auth.needsMoreSteps')))
          return
        }
        setPendingCode(true)
        setResendIn(RESEND_COOLDOWN_S)
        return
      }
      if (!(await finishIfComplete())) {
        setError(t('auth.loginFailed'))
      }
    } catch (submitError) {
      setError(clerkErrorMessage(submitError, isSignUp ? t('auth.signupFailed') : t('auth.loginFailed')))
    } finally {
      setBusyAction(null)
    }
  }

  async function handleCode(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setFieldError(null)
    setBusyAction('code')
    try {
      const trimmed = code.replace(/\s+/g, '')
      if (isSignUp) {
        if (!signUp) throw new Error(t('auth.clerkUnavailable'))
        const current = liveSignUp()
        if (!current?.id && !signUp.id) {
          setError(t('auth.signupFailed'))
          return
        }
        const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code: trimmed })
        if (verifyError) {
          const kind = classifyVerificationError(verifyError)
          setFieldError('code')
          setError(
            kind === 'expired'
              ? t('auth.codeExpired')
              : kind === 'incorrect'
                ? t('auth.codeIncorrect')
                : clerkErrorMessage(verifyError, t('auth.codeFailed'))
          )
          return
        }
        await fillMissingSignUpFields()
        const leftover = syncInteractiveRequirements()
        if (leftover.legal || leftover.phone) {
          setError(leftover.legal ? t('auth.signupNeedLegal') : t('auth.signupNeedPhone'))
          return
        }
      } else {
        if (!signIn) throw new Error(t('auth.clerkUnavailable'))
        const { error: verifyError } = await signIn.emailCode.verifyCode({ code: trimmed })
        if (verifyError) {
          const kind = classifyVerificationError(verifyError)
          setFieldError('code')
          setError(
            kind === 'expired'
              ? t('auth.codeExpired')
              : kind === 'incorrect'
                ? t('auth.codeIncorrect')
                : clerkErrorMessage(verifyError, t('auth.codeFailed'))
          )
          return
        }
      }
      if (!(await finishIfComplete())) {
        if (isSignUp) {
          await fillMissingSignUpFields()
          const leftover = syncInteractiveRequirements()
          if (leftover.legal || leftover.phone) {
            setError(leftover.legal ? t('auth.signupNeedLegal') : t('auth.signupNeedPhone'))
            return
          }
          if (await finishIfComplete()) return
          logSignUpProgress('still incomplete after verify')
        }
        setError(t('auth.signupIncomplete'))
      }
    } catch (verifyError) {
      const kind = classifyVerificationError(verifyError)
      setFieldError('code')
      setError(
        kind === 'expired'
          ? t('auth.codeExpired')
          : kind === 'incorrect'
            ? t('auth.codeIncorrect')
            : clerkErrorMessage(verifyError, t('auth.codeFailed'))
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function handleResend() {
    setError(null)
    setFieldError(null)
    setBusyAction('resend')
    try {
      if (isSignUp) {
        emailCodeSentFor.current = null
        await sendSignUpEmailCode(true)
      } else {
        if (!signIn) throw new Error(t('auth.clerkUnavailable'))
        const { error: codeError } = await signIn.emailCode.sendCode({ emailAddress: email })
        if (codeError) throw codeError
        setResendIn(RESEND_COOLDOWN_S)
      }
    } catch (resendError) {
      setError(clerkErrorMessage(resendError, t('auth.codeFailed')))
    } finally {
      setBusyAction(null)
    }
  }

  const heading = pendingCode
    ? t('auth.checkEmailTitle')
    : isSignUp
      ? t('auth.signup.title')
      : t('auth.login.title')
  const lead = pendingCode
    ? `${t('auth.checkEmailLead')} ${email}`
    : isSignUp
      ? t('auth.signup.subtitle')
      : t('auth.login.subtitle')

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
          <h1 id="auth-title">{heading}</h1>
          <p className="hm-auth__lead">{lead}</p>

          {!pendingCode && (
            <>
              <div className="hm-auth__oauth">
                <button
                  type="button"
                  className="hm-btn hm-auth__oauth-btn"
                  onClick={() => startOAuth('oauth_google')}
                  disabled={!clerkLoaded || busy}
                >
                  <GoogleMark />
                  {busyAction === 'google'
                    ? isSignUp
                      ? t('auth.signup.loading')
                      : t('auth.login.loading')
                    : t('auth.continueGoogle')}
                </button>
                <button
                  type="button"
                  className="hm-btn hm-auth__oauth-btn"
                  onClick={() => startOAuth('oauth_apple')}
                  disabled={!clerkLoaded || busy}
                >
                  <AppleMark />
                  {busyAction === 'apple'
                    ? isSignUp
                      ? t('auth.signup.loading')
                      : t('auth.login.loading')
                    : t('auth.continueApple')}
                </button>
              </div>
              <p className="hm-auth__divider">{t('auth.orContinue')}</p>
            </>
          )}

          {error && (
            <div className="hm-auth__alert" role="alert" aria-live="assertive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          {!clerkLoaded && (
            <p className="hm-auth__status" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {t('auth.loadingReady')}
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
                  aria-invalid={fieldError === 'code' ? true : undefined}
                />
              </label>
              {needPhone ? (
                <label htmlFor="auth-phone-code">
                  {t('auth.phoneLabel')}
                  <input
                    id="auth-phone-code"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    required
                  />
                </label>
              ) : null}
              {needLegal ? (
                <label htmlFor="auth-legal-code" className="hm-auth__legal">
                  <input
                    id="auth-legal-code"
                    type="checkbox"
                    checked={legalAccepted}
                    onChange={(event) => setLegalAccepted(event.target.checked)}
                    required
                  />
                  {t('auth.legalConsent')}
                </label>
              ) : null}
              <button type="submit" className="hm-btn hm-btn--primary" disabled={!clerkLoaded || busy}>
                {busyAction === 'code' ? t('auth.verifyingCode') : t('auth.verifyCode')}
              </button>
              <button
                type="button"
                className="hm-btn"
                onClick={() => void handleResend()}
                disabled={!clerkLoaded || busy || resendIn > 0}
              >
                {busyAction === 'resend'
                  ? t('auth.resendingCode')
                  : resendIn > 0
                    ? `${t('auth.resendWait')} ${resendIn}`
                    : t('auth.resendCode')}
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
                    />
                  </label>
                  <div className="hm-auth__field">
                    <label htmlFor="auth-age">{t('auth.ageLabel')}</label>
                    <input
                      id="auth-age"
                      type="number"
                      inputMode="numeric"
                      min={10}
                      max={100}
                      value={age}
                      onChange={(event) => setAge(event.target.value)}
                      required
                      aria-invalid={fieldError === 'age' ? true : undefined}
                      aria-describedby="auth-age-hint"
                    />
                    <p id="auth-age-hint" className="hm-auth__hint">
                      {t('auth.ageHint')}
                    </p>
                    <p className="hm-auth__hint">{t('settings.agePrivacy')}</p>
                  </div>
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
                />
              </label>
              <div className="hm-auth__field">
                <label htmlFor="auth-password">{t('auth.password')}</label>
                <div className="hm-auth__password">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={8}
                  />
                  <button
                    type="button"
                    className="hm-auth__toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? t('tooltip.hidePassword') : t('tooltip.showPassword')}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              {/* Clerk Turnstile mounts here before password()/create. Keep it in the form always. */}
              {needPhone ? (
                <label htmlFor="auth-phone">
                  {t('auth.phoneLabel')}
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    required
                  />
                </label>
              ) : null}
              {needLegal ? (
                <label htmlFor="auth-legal" className="hm-auth__legal">
                  <input
                    id="auth-legal"
                    type="checkbox"
                    checked={legalAccepted}
                    onChange={(event) => setLegalAccepted(event.target.checked)}
                    required
                  />
                  {t('auth.legalConsent')}
                </label>
              ) : null}
              <div id="clerk-captcha" className="hm-auth__captcha" />
              <button type="submit" className="hm-btn hm-btn--primary" disabled={!clerkLoaded || busy || fetching}>
                {busyAction === 'email'
                  ? isSignUp
                    ? t('auth.signup.loading')
                    : t('auth.login.loading')
                  : isSignUp
                    ? t('auth.signup.submit')
                    : t('auth.login.submit')}
              </button>
            </form>
          )}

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
