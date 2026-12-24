'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AppShell } from '@/components/app-shell'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { LoadingBar } from '@/components/ui/loading-bar'
import { downloadResumePdf } from '@/lib/resume-download'
import { guessResumeName, resumePdfFilename } from '@/lib/resume/pdf-filename'
import { RESUME_INPUT_MAX_CHARS } from '@/lib/validations'
import { looksLikeResume } from '@/lib/resume/looks-like-resume'
import { useLanguage } from '@/lib/i18n/context'

export default function MasterResumePage() {
  const { t } = useLanguage()
  const [resumeText, setResumeText] = useState('')
  const [savedText, setSavedText] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/resume/master')
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || t('apiError.UNAUTHORIZED'))
      const text = typeof payload.resumeText === 'string' ? payload.resumeText : ''
      setResumeText(text)
      setSavedText(text)
      setSavedAt(typeof payload.updatedAt === 'string' ? payload.updatedAt : null)
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : t('dash.dataUnavailable'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError(null)
    if (!looksLikeResume(resumeText)) {
      setError('Save a real resume. Empty text or placeholders will not replace your saved resume.')
      setSaving(false)
      return
    }
    try {
      const response = await fetch('/api/resume/master', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumeText }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || t('dash.dataUnavailable'))
      setSavedText(resumeText)
      setSavedAt(typeof payload.updatedAt === 'string' ? payload.updatedAt : new Date().toISOString())
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('dash.dataUnavailable'))
    } finally {
      setSaving(false)
    }
  }

  const dirty = resumeText !== savedText

  return (
    <AppShell mainClassName="hm-wrap hm-dash">
      <section className="hm-dash__hero">
        <div>
          <p className="hm-dash__kicker">{t('nav.resume')}</p>
          <h1>{t('resume.masterTitle')}</h1>
          <p className="hm-dash__lead">{t('resume.masterLead')}</p>
        </div>
        <div className="hm-dash__hero-actions">
          <Link href="/dashboard/new" className="hm-btn">
            {t('dash.addJob')}
          </Link>
        </div>
      </section>

      {loading ? (
        <LoadingBar active estimatedTime={3} label={t('dash.loading')} />
      ) : (
        <div className="hm-dash__form-card space-y-4">
          <div className="space-y-2">
            <Label htmlFor="master-resume">{t('resume.masterEditorLabel')}</Label>
            <textarea
              id="master-resume"
              className="min-h-80 w-full rounded-[var(--radius-input)] border bg-background p-3 text-sm"
              value={resumeText}
              onChange={(event) => setResumeText(event.target.value.slice(0, RESUME_INPUT_MAX_CHARS))}
              placeholder={t('resume.resumePlaceholder')}
            />
          </div>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={saving || !dirty} onClick={() => void save()}>
              {saving ? t('apps.saving') : t('resume.masterSave')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!resumeText.trim()}
              onClick={() =>
                void downloadResumePdf(
                  resumeText,
                  resumePdfFilename({ name: guessResumeName(resumeText) }),
                ).catch(() => setError('Could not download the PDF. Try again.'))
              }
            >
              {t('resume.downloadSaved')}
            </Button>
            <Button type="button" variant="ghost" disabled={!dirty} onClick={() => setResumeText(savedText)}>
              {t('resume.undoChanges')}
            </Button>
          </div>
          {savedAt && (
            <p className="text-xs text-muted-foreground">
              {t('resume.masterSavedAt')}: {new Date(savedAt).toLocaleString()}
            </p>
          )}
        </div>
      )}
    </AppShell>
  )
}
