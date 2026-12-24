'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Paperclip,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ColdEmailInfographic } from '@/components/cold-email-infographic'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import {
  companyKeyFromName,
  deleteLocalDraft,
  gmailComposeUrl,
  isGmailSendEnabled,
  mailtoComposeUrl,
  readLocalDraft,
  wordCount,
  writeLocalDraft,
  type ColdEmailDraft,
  type ColdEmailSuggestion,
} from '@/lib/jobs/cold-email'
import { safeHttpHref } from '@/lib/security/http-url'
import { heuristicColdEmailSuggestions } from '@/lib/jobs/cold-email-heuristics'
import { useLanguage } from '@/lib/i18n/context'
import { useToast } from '@/hooks/use-toast'
import { OutreachTrackerStatusControl } from '@/components/tracker-status-control'
import {
  isOutreachTrackerStatus,
  type OutreachTrackerStatus,
} from '@/lib/tracker/status'

const ONBOARDING_RESUME_KEY = 'catalyst_onboarding_resume'

export interface ColdEmailComposeProps {
  /** Optional — compose stays usable with a blank company / To field. */
  company?: string
  toAddress?: string
  contactPage?: string | null
  interests?: string | null
  evidenceUrl?: string | null
}

interface ResumeOption {
  id: string
  job_title: string
  company: string
  resume_text?: string | null
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

function applyDraftToState(
  pick: ColdEmailDraft | null,
  props: ColdEmailComposeProps,
  setters: {
    setCompany: (value: string) => void
    setToAddress: (value: string) => void
    setSubject: (value: string) => void
    setBody: (value: string) => void
    setResumeAttached: (value: boolean) => void
    setResumeApplicationId: (value: string | null) => void
  }
) {
  if (pick) {
    setters.setCompany(pick.company || props.company || '')
    setters.setToAddress(pick.toAddress || props.toAddress || '')
    setters.setSubject(pick.subject)
    setters.setBody(pick.body)
    setters.setResumeAttached(pick.resumeAttached)
    setters.setResumeApplicationId(pick.resumeApplicationId || null)
    return
  }
  setters.setCompany(props.company || '')
  setters.setToAddress(props.toAddress || '')
  setters.setSubject(
    props.company ? `Work attachment enquiry — ${props.company}` : 'Work attachment enquiry'
  )
  setters.setBody('')
  setters.setResumeAttached(false)
  setters.setResumeApplicationId(null)
}

export function ColdEmailCompose(props: ColdEmailComposeProps) {
  const { t } = useLanguage()
  const { toast } = useToast()
  const router = useRouter()
  const gmailFlag = isGmailSendEnabled()

  const [company, setCompany] = useState(props.company || '')
  const companyKey = useMemo(() => companyKeyFromName(company), [company])
  const [toAddress, setToAddress] = useState(props.toAddress || '')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [resumeAttached, setResumeAttached] = useState(false)
  const [resumeApplicationId, setResumeApplicationId] = useState<string | null>(null)
  const [resumes, setResumes] = useState<ResumeOption[]>([])
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [checking, setChecking] = useState(false)
  const [suggestions, setSuggestions] = useState<ColdEmailSuggestion[]>([])
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [confirmSend, setConfirmSend] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [hydrated, setHydrated] = useState(false)
  const [outreachStatus, setOutreachStatus] = useState<OutreachTrackerStatus>('draft')
  const [followUpAt, setFollowUpAt] = useState<string | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const saveTimer = useRef<number | null>(null)
  const remoteTimer = useRef<number | null>(null)
  const skipNextPersist = useRef(true)
  const suggestedOnce = useRef(false)

  useEffect(() => {
    let cancelled = false
    const setters = {
      setCompany,
      setToAddress,
      setSubject,
      setBody,
      setResumeAttached,
      setResumeApplicationId,
    }

    const keysToTry = Array.from(
      new Set([companyKeyFromName(props.company || ''), 'new-draft'].filter(Boolean))
    )

    // Paint from localStorage first so reopen does not flash empty fields.
    let local: ColdEmailDraft | null = null
    if (typeof window !== 'undefined') {
      for (const key of keysToTry) {
        local = readLocalDraft(key, window.localStorage)
        if (local) break
      }
    }
    if (local) {
      applyDraftToState(local, props, setters)
      skipNextPersist.current = true
      setHydrated(true)
    }

    async function hydrateRemote() {
      let remote: ColdEmailDraft | null = null
      try {
        for (const key of keysToTry) {
          const response = await fetch(
            `/api/jobs/cold-email-drafts?companyKey=${encodeURIComponent(key)}`
          )
          if (!response.ok) continue
          const payload = await response.json()
          if (payload.draft) {
            remote = {
              companyKey: key,
              company: String(payload.draft.company || props.company || ''),
              toAddress: String(payload.draft.toAddress || ''),
              subject: String(payload.draft.subject || ''),
              body: String(payload.draft.body || ''),
              contactPage: payload.draft.contactPage,
              interests: payload.draft.interests,
              evidenceUrl: payload.draft.evidenceUrl,
              resumeApplicationId: payload.draft.resumeApplicationId,
              resumeAttached: Boolean(payload.draft.resumeAttached),
              updatedAt: String(payload.draft.updatedAt || new Date().toISOString()),
            }
            if (isOutreachTrackerStatus(payload.draft.outreachStatus)) {
              setOutreachStatus(payload.draft.outreachStatus)
            }
            setFollowUpAt(
              typeof payload.draft.followUpAt === 'string' ? payload.draft.followUpAt : null,
            )
            break
          }
        }
      } catch {
        // offline / paused storage
      }

      if (cancelled) return

      const pick =
        remote && local
          ? Date.parse(remote.updatedAt) >= Date.parse(local.updatedAt)
            ? remote
            : local
          : remote || local

      applyDraftToState(pick, props, setters)
      skipNextPersist.current = true
      setHydrated(true)
    }

    void hydrateRemote()
    return () => {
      cancelled = true
    }
    // Hydrate once from initial route props; company edits persist under the live key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.company, props.toAddress])

  useEffect(() => {
    if (!hydrated || suggestedOnce.current) return
    if (body.trim().length > 40) return
    const companyName = (company || props.company || '').trim()
    if (companyName.length < 2) return
    suggestedOnce.current = true
    let resumeText = ''
    try {
      resumeText = sessionStorage.getItem(ONBOARDING_RESUME_KEY) || ''
    } catch {
      resumeText = ''
    }
    setSuggesting(true)
    void (async () => {
      try {
        const response = await fetch('/api/jobs/outreach-draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            company: companyName,
            interests: props.interests || '',
            evidenceUrl: props.evidenceUrl || undefined,
            contactValue: toAddress || props.contactPage || undefined,
            applicationId: resumeApplicationId || undefined,
            resumeText: resumeText || undefined,
          }),
        })
        if (!response.ok) return
        const payload = await response.json()
        if (payload.subject) setSubject(String(payload.subject))
        if (payload.body) setBody(String(payload.body))
      } catch {
        // keep blank / template subject
      } finally {
        setSuggesting(false)
      }
    })()
    // One-shot suggestion after hydrate when body is empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated])

  useEffect(() => {
    let cancelled = false
    async function loadResumes() {
      try {
        const response = await fetch('/api/applications')
        if (!response.ok) return
        const payload = await response.json()
        const apps = (payload.applications || []) as ResumeOption[]
        if (!cancelled) {
          setResumes(apps.filter((app) => Boolean(app.resume_text?.trim())))
        }
      } catch {
        // ignore
      }
    }
    void loadResumes()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    if (skipNextPersist.current) {
      skipNextPersist.current = false
      return
    }

    const draftCompany = company.trim() || 'New draft'
    const draft: ColdEmailDraft = {
      companyKey,
      company: draftCompany,
      toAddress,
      subject,
      body,
      contactPage: props.contactPage || null,
      interests: props.interests || null,
      evidenceUrl: props.evidenceUrl || null,
      resumeApplicationId,
      resumeAttached,
      updatedAt: new Date().toISOString(),
    }

    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      writeLocalDraft(draft, window.localStorage)
      setSaveState('saved')
    }, 250)

    if (remoteTimer.current) window.clearTimeout(remoteTimer.current)
    setSaveState('saving')
    remoteTimer.current = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch('/api/jobs/cold-email-drafts', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              company: draftCompany,
              companyKey,
              toAddress,
              subject,
              body,
              contactPage: props.contactPage || null,
              interests: props.interests || null,
              evidenceUrl: props.evidenceUrl || null,
              resumeApplicationId,
              resumeAttached,
              outreachStatus,
              followUpAt,
            }),
          })
          if (!response.ok) {
            setSaveState('error')
            return
          }
          setSaveState('saved')
        } catch {
          setSaveState('error')
        }
      })()
    }, 900)

    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
      if (remoteTimer.current) window.clearTimeout(remoteTimer.current)
    }
  }, [
    hydrated,
    companyKey,
    company,
    props.contactPage,
    props.interests,
    props.evidenceUrl,
    toAddress,
    subject,
    body,
    resumeApplicationId,
    resumeAttached,
    outreachStatus,
    followUpAt,
  ])

  const words = wordCount(body)
  const visibleSuggestions = suggestions.filter((s) => !dismissed.has(s.id))

  async function runCheck() {
    setChecking(true)
    setDismissed(new Set())
    try {
      const response = await fetch('/api/jobs/cold-email-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: company.trim() || 'New draft',
          subject,
          body,
          interests: props.interests ?? null,
          resumeAttached,
        }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.JOB_ADVICE_FAILED'))
      }
      setSuggestions(Array.isArray(payload.suggestions) ? payload.suggestions : [])
    } catch {
      // Keep the student writing: checklist hints still work if AI/auth is unavailable.
      setSuggestions(
        heuristicColdEmailSuggestions({
          company: company.trim() || 'New draft',
          subject,
          body,
          resumeAttached,
        })
      )
    } finally {
      setChecking(false)
    }
  }

  function acceptSuggestion(suggestion: ColdEmailSuggestion) {
    if (suggestion.field === 'subject' && suggestion.replacement) {
      setSubject(suggestion.replacement)
    }
    if (suggestion.field === 'body' && suggestion.replacement) {
      setBody(suggestion.replacement)
    }
    setDismissed((current) => new Set(current).add(suggestion.id))
  }

  function rejectSuggestion(id: string) {
    setDismissed((current) => new Set(current).add(id))
  }

  async function copyEmail() {
    const text = `To: ${toAddress}\nSubject: ${subject}\n\n${body}`
    await navigator.clipboard.writeText(text)
    toast({ title: t('coldEmail.copied') })
  }

  function attachResume(id: string) {
    setResumeApplicationId(id)
    setResumeAttached(Boolean(id))
  }

  async function deleteDraft() {
    if (deleting) return
    const ok = window.confirm(t('coldEmail.deleteConfirm'))
    if (!ok) return
    setDeleting(true)
    try {
      deleteLocalDraft(companyKey, window.localStorage)
      if (companyKey !== 'new-draft') {
        deleteLocalDraft('new-draft', window.localStorage)
      }
      await fetch(`/api/jobs/cold-email-drafts?companyKey=${encodeURIComponent(companyKey)}`, {
        method: 'DELETE',
      })
      toast({ title: t('coldEmail.deleted') })
      router.push('/dashboard')
    } catch {
      toast({ title: t('coldEmail.deleteFailed') })
    } finally {
      setDeleting(false)
    }
  }

  const openGmailHref = gmailComposeUrl({ to: toAddress, subject, body })
  const mailtoHref = mailtoComposeUrl({ to: toAddress, subject, body })

  return (
    <div className="hm-cold">
      <div className="hm-cold__layout">
        <ColdEmailInfographic />

        <section className="hm-cold__compose" aria-label={t('coldEmail.composeLabel')}>
          <header className="hm-cold__compose-bar">
            <div>
              <p className="hm-cold__eyebrow">{t('coldEmail.toCompany')}</p>
              {!hydrated ? (
                <div className="hm-cold__skeleton" aria-hidden="true">
                  <span className="hm-cold__skeleton-line is-wide" />
                </div>
              ) : (
                <label className="hm-cold__company">
                  <span className="sr-only">{t('coldEmail.company')}</span>
                  <input
                    type="text"
                    value={company}
                    onChange={(event) => setCompany(event.target.value)}
                    placeholder={t('coldEmail.companyPlaceholder')}
                    maxLength={120}
                  />
                </label>
              )}
            </div>
            {hydrated ? (
              <div className="hm-cold__tracker">
                <OutreachTrackerStatusControl
                  value={outreachStatus}
                  followUpAt={followUpAt}
                  onChange={async (next) => {
                    setOutreachStatus(next.outreachStatus)
                    if (next.followUpAt !== undefined) setFollowUpAt(next.followUpAt)
                    const draftCompany = company.trim() || props.company || 'New draft'
                    await fetch('/api/jobs/cold-email-drafts', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        company: draftCompany,
                        companyKey,
                        toAddress,
                        subject,
                        body,
                        contactPage: props.contactPage || null,
                        interests: props.interests || null,
                        evidenceUrl: props.evidenceUrl || null,
                        resumeApplicationId,
                        resumeAttached,
                        outreachStatus: next.outreachStatus,
                        followUpAt: next.followUpAt,
                        suggestFollowUp: next.suggestFollowUp,
                      }),
                    })
                  }}
                />
                {suggesting ? (
                  <p className="hm-dash__note" role="status">
                    <Loader2 className="h-3.5 w-3.5 animate-spin inline" aria-hidden="true" />{' '}
                    {t('coldEmail.loadingDraft')}
                  </p>
                ) : null}
              </div>
            ) : null}

            <p className="hm-cold__save" role="status">
              {!hydrated && t('coldEmail.loadingDraft')}
              {hydrated && saveState === 'saving' && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  {t('coldEmail.saving')}
                </>
              )}
              {hydrated && saveState === 'saved' && (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('coldEmail.saved')}
                </>
              )}
              {hydrated && saveState === 'error' && t('coldEmail.saveError')}
              {hydrated && saveState === 'idle' && t('coldEmail.draftHint')}
            </p>
          </header>

          {!hydrated ? (
            <div className="hm-cold__fields" aria-busy="true">
              <div className="hm-cold__skeleton" aria-hidden="true">
                <span className="hm-cold__skeleton-line" />
                <span className="hm-cold__skeleton-line is-wide" />
                <span className="hm-cold__skeleton-block" />
              </div>
              <p className="sr-only">{t('coldEmail.loadingDraft')}</p>
            </div>
          ) : (
            <div className="hm-cold__fields">
              <label className="hm-cold__row">
                <span>{t('coldEmail.to')}</span>
                <input
                  type="email"
                  value={toAddress}
                  onChange={(event) => setToAddress(event.target.value)}
                  placeholder={t('coldEmail.toPlaceholder')}
                  autoComplete="email"
                />
              </label>
              {!toAddress && safeHttpHref(props.contactPage) && (
                <p className="hm-cold__hint">
                  {t('coldEmail.noPublicEmail')}{' '}
                  <a href={safeHttpHref(props.contactPage)!} target="_blank" rel="noreferrer">
                    {t('coldEmail.openContactPage')}
                  </a>
                </p>
              )}
              <label className="hm-cold__row">
                <span>{t('coldEmail.subject')}</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={200}
                />
              </label>
              <label className="hm-cold__body-label">
                <span>{t('coldEmail.body')}</span>
                <textarea
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={14}
                  maxLength={8000}
                  placeholder={t('coldEmail.bodyPlaceholder')}
                />
              </label>
              <div className="hm-cold__meta">
                <p className={words > 150 ? 'is-warn' : undefined}>
                  {t('coldEmail.wordCount').replace('{count}', String(words))}
                </p>
                <label className="hm-cold__attach">
                  <Paperclip className="h-4 w-4" aria-hidden="true" />
                  <span>{t('coldEmail.attachResume')}</span>
                  <select
                    value={resumeApplicationId || ''}
                    onChange={(event) => attachResume(event.target.value)}
                  >
                    <option value="">{t('coldEmail.noResume')}</option>
                    {resumes.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.job_title} — {app.company}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {hydrated && visibleSuggestions.length > 0 && (
            <ul className="hm-cold__suggestions" aria-label={t('coldEmail.suggestions')}>
              {visibleSuggestions.map((suggestion) => (
                <li key={suggestion.id} data-severity={suggestion.severity}>
                  <p>{suggestion.message}</p>
                  <div className="hm-cold__suggestion-actions">
                    {suggestion.replacement && suggestion.field ? (
                      <button type="button" onClick={() => acceptSuggestion(suggestion)}>
                        {t('coldEmail.accept')}
                      </button>
                    ) : null}
                    <button type="button" onClick={() => rejectSuggestion(suggestion.id)}>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('coldEmail.reject')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="hm-cold__actions">
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              disabled={!hydrated || checking}
              onClick={() => void runCheck()}
            >
              <ShieldCheck className="h-4 w-4" />
              {checking ? t('coldEmail.checking') : t('coldEmail.check')}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              disabled={!hydrated}
              onClick={() => void copyEmail()}
            >
              <Copy className="h-4 w-4" />
              {t('coldEmail.copy')}
            </Button>
            <Button type="button" variant="outline" asChild disabled={!hydrated}>
              <a href={openGmailHref} target="_blank" rel="noreferrer" className="gap-1.5 inline-flex items-center">
                <ExternalLink className="h-4 w-4" />
                {t('coldEmail.openGmail')}
              </a>
            </Button>
            <Button type="button" variant="outline" asChild disabled={!hydrated}>
              <a href={mailtoHref}>{t('coldEmail.openMailto')}</a>
            </Button>
            {gmailFlag && (
              <Button
                type="button"
                className="gap-1.5"
                disabled={!hydrated}
                onClick={() => setConfirmSend(true)}
              >
                {t('coldEmail.sendGmail')}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="gap-1.5 text-destructive"
              disabled={!hydrated || deleting}
              onClick={() => void deleteDraft()}
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? t('coldEmail.deleting') : t('coldEmail.delete')}
            </Button>
          </div>

          <p className="hm-cold__footnote">{t('coldEmail.neverAutoSend')}</p>
          <p className="hm-cold__footnote">
            <Link href="/dashboard">{t('coldEmail.backDashboard')}</Link>
          </p>

          {confirmSend && (
            <div className="hm-cold__confirm" role="dialog" aria-modal="true" aria-labelledby="cold-send-title">
              <h3 id="cold-send-title">{t('coldEmail.confirmTitle')}</h3>
              <p>{t('coldEmail.confirmLead').replace('{to}', toAddress || '—')}</p>
              <div className="hm-cold__confirm-actions">
                <Button type="button" variant="outline" onClick={() => setConfirmSend(false)}>
                  {t('coldEmail.cancel')}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setConfirmSend(false)
                    toast({ title: t('coldEmail.gmailNotReady') })
                  }}
                >
                  {t('coldEmail.confirmSend')}
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
