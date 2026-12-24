'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import {
  ageAwarePlaceholders,
  resumeBuilderSchema,
  serializeResumeBuilderData,
  type ResumeBuilderData,
} from '@/lib/resume/builder-schema'
import {
  BUILDER_DRAFT_KEY,
  serializeResumeBuilderPreview,
  storeTemplate,
} from '@/lib/resume/builder-preview'
import {
  fetchWithTimeout,
  IMPROVE_TIMEOUT_MS,
  ResumeRequestTimeoutError,
} from '@/lib/resume/fetch-timeout'

export interface ResumeBuilderWizardProps {
  onComplete: (resumeText: string) => void
  onUseExisting: () => void
  initialStructured?: ResumeBuilderData
  userAge?: number | null
}

const emptyExperience = {
  jobTitle: '',
  company: '',
  location: '',
  startDate: '',
  endDate: '',
  highlights: '',
}

const emptyEducation = {
  qualification: '',
  institution: '',
  location: '',
  graduationYear: '',
}

const emptyNamed = { title: '', detail: '' }

const SECTION_ORDER_KEYS = [
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'volunteering',
  'awards',
  'activities',
  'certifications',
  'languages',
] as const

function defaultBuilderData(merge?: ResumeBuilderData): ResumeBuilderData {
  const base: ResumeBuilderData = {
    contact: { fullName: '', email: '', phone: '', location: '', linkedin: '' },
    summary: '',
    experience: [],
    education: [{ ...emptyEducation }],
    skills: [],
    projects: [],
    volunteering: [],
    awards: [],
    activities: [],
    certifications: [],
    languages: [],
    sectionOrder: [...SECTION_ORDER_KEYS],
    templateId: 'classic',
  }
  if (!merge) return base
  return {
    ...base,
    ...merge,
    contact: { ...base.contact, ...merge.contact },
    sectionOrder: merge.sectionOrder?.length ? merge.sectionOrder : base.sectionOrder,
  }
}

function isExperienceEntryEmpty(item: ResumeBuilderData['experience'][number]) {
  return (
    !item.jobTitle.trim()
    && !item.company.trim()
    && !item.location.trim()
    && !item.startDate.trim()
    && !item.endDate.trim()
    && !item.highlights.trim()
  )
}

function filterEmptyExperience(data: ResumeBuilderData): ResumeBuilderData {
  return {
    ...data,
    experience: data.experience.filter((entry) => !isExperienceEntryEmpty(entry)),
  }
}

const STEP_KEYS = [
  'builder.contact',
  'builder.summary',
  'builder.experience',
  'builder.education',
  'builder.skills',
  'builder.extras',
  'builder.review',
] as const

const EXTRAS_STEP_INDEX = 5

type FieldErrors = Record<string, string>

export function ResumeBuilderWizard({
  onComplete,
  onUseExisting,
  initialStructured,
  userAge: userAgeProp,
}: ResumeBuilderWizardProps) {
  const { t } = useLanguage()
  const [step, setStep] = useState(0)
  const [data, setData] = useState<ResumeBuilderData>(() => defaultBuilderData(initialStructured))
  const [skillsText, setSkillsText] = useState(() => (initialStructured?.skills || []).join(', '))
  const [languagesText, setLanguagesText] = useState(() => (initialStructured?.languages || []).join(', '))
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [userAge, setUserAge] = useState<number | null | undefined>(userAgeProp)
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null)
  const [aiChoices, setAiChoices] = useState<string[]>([])
  const placeholders = useMemo(() => ageAwarePlaceholders(userAge ?? null), [userAge])

  const serializedResume = useMemo(() => serializeResumeBuilderPreview(data), [data])
  const canFinish = useMemo(() => {
    const filtered = filterEmptyExperience(data)
    return resumeBuilderSchema.safeParse(filtered).success
  }, [data])

  useEffect(() => {
    if (initialStructured) return
    try {
      const raw = window.localStorage.getItem(BUILDER_DRAFT_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as {
        data?: ResumeBuilderData
        skillsText?: string
        languagesText?: string
        step?: number
      }
      if (parsed.data) setData(defaultBuilderData(parsed.data))
      if (typeof parsed.skillsText === 'string') setSkillsText(parsed.skillsText)
      if (typeof parsed.languagesText === 'string') setLanguagesText(parsed.languagesText)
      if (typeof parsed.step === 'number') setStep(Math.max(0, Math.min(parsed.step, STEP_KEYS.length - 1)))
    } catch {
      // Ignore a corrupt draft.
    }
  }, [initialStructured])

  useEffect(() => {
    window.localStorage.setItem(
      BUILDER_DRAFT_KEY,
      JSON.stringify({ data, skillsText, languagesText, step }),
    )
    storeTemplate(data.templateId)
  }, [data, skillsText, languagesText, step])

  useEffect(() => {
    if (userAgeProp !== undefined) return
    void fetch('/api/profile')
      .then(async (response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (payload && typeof payload.age === 'number') setUserAge(payload.age)
      })
      .catch(() => undefined)
  }, [userAgeProp])

  useEffect(() => {
    const first = fieldErrors._first
    if (!first) return
    const el = document.querySelector<HTMLElement>(`[data-field="${first}"]`)
    el?.focus()
  }, [fieldErrors, step])

  function updateContact(field: keyof ResumeBuilderData['contact'], value: string) {
    setData((current) => ({ ...current, contact: { ...current.contact, [field]: value } }))
    setFieldErrors((current) => {
      const next = { ...current }
      delete next[`contact.${field}`]
      return next
    })
  }

  function updateExperience(
    index: number,
    field: keyof ResumeBuilderData['experience'][number],
    value: string,
  ) {
    setData((current) => {
      const list = current.experience.length ? [...current.experience] : [{ ...emptyExperience }]
      return {
        ...current,
        experience: list.map((item, itemIndex) =>
          itemIndex === index ? { ...item, [field]: value } : item,
        ),
      }
    })
  }

  function updateEducation(
    index: number,
    field: keyof ResumeBuilderData['education'][number],
    value: string,
  ) {
    setData((current) => ({
      ...current,
      education: current.education.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      ),
    }))
  }

  function updateNamedSection(
    key: 'projects' | 'volunteering' | 'awards' | 'activities' | 'certifications',
    index: number,
    field: 'title' | 'detail',
    value: string,
  ) {
    setData((current) => ({
      ...current,
      [key]: current[key].map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      ),
    }))
  }

  function moveSection(index: number, direction: -1 | 1) {
    setData((current) => {
      const order = [...current.sectionOrder]
      const target = index + direction
      if (target < 0 || target >= order.length) return current
      const [item] = order.splice(index, 1)
      order.splice(target, 0, item)
      return { ...current, sectionOrder: order }
    })
  }

  const CONTACT_FIELD_LABEL_KEYS: Record<string, TranslationKey> = {
    'contact.fullName': 'builder.fullName',
    'contact.email': 'builder.email',
    'contact.phone': 'builder.phone',
    'contact.location': 'builder.location',
  }

  function completeNamedFieldMessage(fieldPath: string): string {
    const labelKey = CONTACT_FIELD_LABEL_KEYS[fieldPath] || 'builder.fullName'
    return t('builder.completeNamedField').replace('{field}', t(labelKey))
  }

  function validateContactStep(): boolean {
    const result = resumeBuilderSchema.shape.contact.safeParse(data.contact)
    if (result.success) {
      setFieldErrors({})
      return true
    }
    const next: FieldErrors = {}
    let first: string | undefined
    for (const issue of result.error.issues) {
      const fieldPath = issue.path.length ? `contact.${String(issue.path[0])}` : 'contact.fullName'
      if (!first) first = fieldPath
      if (issue.message === 'email_invalid') next[fieldPath] = t('builder.emailInvalid')
      else if (issue.message === 'phone_country_code') next[fieldPath] = t('builder.phoneCountryCode')
      else next[fieldPath] = completeNamedFieldMessage(fieldPath)
    }
    if (first) next._first = first
    setFieldErrors(next)
    setError(
      next['contact.email'] ||
        next['contact.phone'] ||
        (first ? completeNamedFieldMessage(first) : t('builder.completeField'))
    )
    return false
  }

  function validateExperienceStep(): boolean {
    const indexed = data.experience
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => !isExperienceEntryEmpty(entry))
    if (!indexed.length) {
      setFieldErrors({})
      return true
    }
    const experienceSchema = resumeBuilderSchema.shape.experience
    const parsed = experienceSchema.safeParse(indexed.map(({ entry }) => entry))
    if (parsed.success) {
      setFieldErrors({})
      return true
    }
    const EXP_FIELD_LABELS: Record<string, TranslationKey> = {
      jobTitle: 'builder.jobTitle',
      company: 'builder.company',
      location: 'builder.experienceLocation',
      startDate: 'builder.startDate',
      endDate: 'builder.endDate',
      highlights: 'builder.highlights',
    }
    const next: FieldErrors = {}
    let first: string | undefined
    for (const issue of parsed.error.issues) {
      const row = typeof issue.path[0] === 'number' ? issue.path[0] : 0
      const field = String(issue.path[1] || 'jobTitle')
      const realIndex = indexed[row]?.index ?? row
      const fieldPath = `experience.${realIndex}.${field}`
      if (!first) first = fieldPath
      const labelKey = EXP_FIELD_LABELS[field] || 'builder.jobTitle'
      next[fieldPath] = t('builder.completeNamedField').replace('{field}', t(labelKey))
    }
    if (first) next._first = first
    setFieldErrors(next)
    setError(first ? next[first] || t('builder.completeField') : t('builder.completeField'))
    return false
  }

  function validateEducationStep(): boolean {
    const ok = data.education.every(
      (item) => item.qualification.trim() && item.institution.trim() && item.graduationYear.trim(),
    )
    if (!ok) setError(t('builder.required'))
    return ok
  }

  function validateSkillsStep(): boolean {
    if (data.skills.length > 0) return true
    setError(t('builder.required'))
    return false
  }

  function validateStep(): boolean {
    setError('')
    setFieldErrors({})
    if (step === 0) return validateContactStep()
    if (step === 1) {
      if (!data.summary.trim()) {
        setError(t('builder.required'))
        return false
      }
      return true
    }
    if (step === 2) return validateExperienceStep()
    if (step === 3) return validateEducationStep()
    if (step === 4) return validateSkillsStep()
    if (step === EXTRAS_STEP_INDEX) {
      const sections = ['projects', 'volunteering', 'awards', 'activities', 'certifications'] as const
      for (const key of sections) {
        const bad = data[key].findIndex((entry) => !entry.title.trim() && Boolean(entry.detail?.trim()))
        if (bad >= 0) {
          setFieldErrors({ [`${key}.${bad}.title`]: t('builder.completeField'), _first: `${key}.${bad}.title` })
          setError('Add a title for that extra section, or clear the details.')
          return false
        }
      }
      return true
    }
    return true
  }

  function goNext() {
    if (!validateStep()) return
    setStep((current) => Math.min(current + 1, STEP_KEYS.length - 1))
  }

  async function runImprove(mode: 'improve' | 'suggest', opts: { text: string; section: string }) {
    setAiBusy(true)
    setAiSuggestion(null)
    setAiChoices([])
    setError('')
    try {
      const response = await fetchWithTimeout(
        '/api/resume/improve-bullet',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            text: opts.text,
            section: opts.section,
            context: data.summary,
            age: userAge ?? null,
          }),
        },
        IMPROVE_TIMEOUT_MS,
      )
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        setError(typeof payload.error === 'string' ? payload.error : t('apiError.REVIEW_FAILED'))
        return
      }
      const payload = await response.json()
      if (mode === 'improve' && typeof payload.suggestion === 'string') {
        setAiSuggestion(payload.suggestion)
      }
      if (mode === 'suggest' && Array.isArray(payload.suggestions)) {
        setAiChoices(payload.suggestions.filter((item: unknown) => typeof item === 'string'))
      }
    } catch (improveError: unknown) {
      if (improveError instanceof ResumeRequestTimeoutError) {
        setError(t('resume.timeoutError'))
      } else {
        setError(t('apiError.REVIEW_FAILED'))
      }
    } finally {
      setAiBusy(false)
    }
  }

  function finishWizard() {
    const namedKeys = ['projects', 'volunteering', 'awards', 'activities', 'certifications'] as const
    for (const key of namedKeys) {
      const bad = data[key].find((entry) => !entry.title.trim() && Boolean(entry.detail?.trim()))
      if (bad) {
        setError('Add a title for that extra section, or clear the details.')
        return
      }
    }
    const filtered = filterEmptyExperience({
      ...data,
      projects: data.projects.filter((entry) => entry.title.trim()),
      volunteering: data.volunteering.filter((entry) => entry.title.trim()),
      awards: data.awards.filter((entry) => entry.title.trim()),
      activities: data.activities.filter((entry) => entry.title.trim()),
      certifications: data.certifications.filter((entry) => entry.title.trim()),
    })
    const parsed = resumeBuilderSchema.safeParse(filtered)
    if (!parsed.success) {
      setError(t('builder.required'))
      return
    }
    storeTemplate(parsed.data.templateId)
    window.localStorage.removeItem(BUILDER_DRAFT_KEY)
    onComplete(serializeResumeBuilderData(parsed.data))
  }

  const stepTitleKey = STEP_KEYS[step]
  const stepTitle = step === EXTRAS_STEP_INDEX ? 'Additional sections' : t(stepTitleKey)
  const exampleLine =
    step === 0
      ? `${data.contact.fullName || 'Your name'} · email · ${data.contact.phone || '+91 …'}`
      : step === 1
        ? placeholders.summary
        : step === 2
          ? placeholders.experienceHighlight
          : ''

  const invalidClass = (path: string) =>
    fieldErrors[path] ? 'border-destructive aria-invalid:border-destructive' : ''

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span>
            {t('builder.step')} {step + 1} {t('builder.of')} {STEP_KEYS.length}
          </span>
          <span className="font-medium">{stepTitle}</span>
        </div>
        <Progress value={((step + 1) / STEP_KEYS.length) * 100} className="h-2" />
      </div>

      <div className="flex gap-2 lg:hidden">
        <Button
          type="button"
          size="sm"
          variant={mobilePane === 'edit' ? 'default' : 'outline'}
          onClick={() => setMobilePane('edit')}
        >
          {t('builder.previewEdit')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mobilePane === 'preview' ? 'default' : 'outline'}
          onClick={() => setMobilePane('preview')}
        >
          {t('builder.resumePreview')}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className={mobilePane === 'preview' ? 'hidden lg:block' : ''}>
          <StepHeader title={stepTitle} example={exampleLine} showExample={step <= 2} tExample={t('builder.example')} />

          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('builder.fullName')} required error={fieldErrors['contact.fullName']}>
                <Input
                  data-field="contact.fullName"
                  aria-invalid={Boolean(fieldErrors['contact.fullName'])}
                  className={invalidClass('contact.fullName')}
                  aria-label={t('builder.fullName')}
                  value={data.contact.fullName}
                  onChange={(event) => updateContact('fullName', event.target.value)}
                />
              </Field>
              <Field label={t('builder.email')} required error={fieldErrors['contact.email']}>
                <Input
                  data-field="contact.email"
                  type="email"
                  aria-invalid={Boolean(fieldErrors['contact.email'])}
                  className={invalidClass('contact.email')}
                  aria-label={t('builder.email')}
                  value={data.contact.email}
                  onChange={(event) => updateContact('email', event.target.value)}
                />
              </Field>
              <Field label={t('builder.phone')} required error={fieldErrors['contact.phone']}>
                <Input
                  data-field="contact.phone"
                  aria-invalid={Boolean(fieldErrors['contact.phone'])}
                  className={invalidClass('contact.phone')}
                  aria-label={t('builder.phone')}
                  value={data.contact.phone}
                  onChange={(event) => updateContact('phone', event.target.value)}
                />
              </Field>
              <Field label={t('builder.location')}>
                <Input
                  aria-label={t('builder.location')}
                  value={data.contact.location}
                  onChange={(event) => updateContact('location', event.target.value)}
                />
              </Field>
              <Field label={t('builder.linkedin')}>
                <Input
                  aria-label={t('builder.linkedin')}
                  value={data.contact.linkedin}
                  onChange={(event) => updateContact('linkedin', event.target.value)}
                />
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <Field label={t('builder.professionalSummary')} required>
                <Textarea
                  className="min-h-36"
                  aria-label={t('builder.professionalSummary')}
                  placeholder={placeholders.summary}
                  value={data.summary}
                  onChange={(event) => setData((current) => ({ ...current, summary: event.target.value }))}
                />
              </Field>
              <AiRow
                busy={aiBusy}
                label={t('builder.improveBullet')}
                onImprove={() => void runImprove('improve', { text: data.summary, section: 'summary' })}
              />
              {aiSuggestion && (
                <SuggestionCard
                  text={aiSuggestion}
                  onAccept={() => {
                    setData((current) => ({ ...current, summary: aiSuggestion }))
                    setAiSuggestion(null)
                  }}
                  onReject={() => setAiSuggestion(null)}
                  acceptLabel={t('resume.acceptChange')}
                  rejectLabel={t('resume.rejectChange')}
                />
              )}
            </div>
          )}

          {step === 2 && (
            <ExperienceStep
              data={data}
              t={t}
              placeholders={placeholders}
              fieldErrors={fieldErrors}
              invalidClass={invalidClass}
              onUpdate={updateExperience}
              onAdd={() =>
                setData((current) => ({
                  ...current,
                  experience: [...current.experience, { ...emptyExperience }],
                }))
              }
              onRemove={(index) =>
                setData((current) => ({
                  ...current,
                  experience: current.experience.filter((_, itemIndex) => itemIndex !== index),
                }))
              }
              onImproveBullet={(text, index) =>
                void runImprove('improve', { text, section: `experience-${index}` })
              }
              onSuggestBullets={(text, index) =>
                void runImprove('suggest', { text, section: `experience-${index}` })
              }
              aiBusy={aiBusy}
              aiSuggestion={aiSuggestion}
              aiChoices={aiChoices}
              clearAi={() => {
                setAiSuggestion(null)
                setAiChoices([])
              }}
              acceptLabel={t('resume.acceptChange')}
              rejectLabel={t('resume.rejectChange')}
            />
          )}

          {step === 3 && (
            <div className="space-y-6">
              {data.education.map((item, index) => (
                <div key={index} className="space-y-4 rounded-lg border p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium">
                      {t('builder.education')} {index + 1}
                    </h3>
                    {data.education.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t('builder.removeEducation')}
                        onClick={() =>
                          setData((current) => ({
                            ...current,
                            education: current.education.filter((_, itemIndex) => itemIndex !== index),
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t('builder.qualification')} required>
                      <Input
                        aria-label={t('builder.qualification')}
                        value={item.qualification}
                        onChange={(event) => updateEducation(index, 'qualification', event.target.value)}
                      />
                    </Field>
                    <Field label={t('builder.institution')} required>
                      <Input
                        aria-label={t('builder.institution')}
                        value={item.institution}
                        onChange={(event) => updateEducation(index, 'institution', event.target.value)}
                      />
                    </Field>
                    <Field label={t('builder.educationLocation')}>
                      <Input
                        aria-label={t('builder.educationLocation')}
                        value={item.location}
                        onChange={(event) => updateEducation(index, 'location', event.target.value)}
                      />
                    </Field>
                    <Field label={t('builder.graduationYear')} required>
                      <Input
                        aria-label={t('builder.graduationYear')}
                        value={item.graduationYear}
                        onChange={(event) => updateEducation(index, 'graduationYear', event.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setData((current) => ({
                    ...current,
                    education: [...current.education, { ...emptyEducation }],
                  }))
                }
              >
                <Plus className="mr-2 h-4 w-4" />
                {t('builder.addEducation')}
              </Button>
            </div>
          )}

          {step === 4 && (
            <Field label={t('builder.skills')} required>
              <Textarea
                aria-label={t('builder.skills')}
                value={skillsText}
                onChange={(event) => {
                  const value = event.target.value
                  setSkillsText(value)
                  setData((current) => ({
                    ...current,
                    skills: value
                      .split(/[,\n]/)
                      .map((skill) => skill.trim())
                      .filter(Boolean),
                  }))
                }}
              />
            </Field>
          )}

          {step === EXTRAS_STEP_INDEX && (
            <div className="space-y-6">
              <NamedSectionEditor
                title={t('builder.projects')}
                entries={data.projects}
                onAdd={() => setData((c) => ({ ...c, projects: [...c.projects, { ...emptyNamed }] }))}
                onChange={(index, field, value) => updateNamedSection('projects', index, field, value)}
                onRemove={(index) =>
                  setData((c) => ({ ...c, projects: c.projects.filter((_, i) => i !== index) }))
                }
                titlePlaceholder={placeholders.projectTitle}
              />
              <NamedSectionEditor
                title={t('builder.volunteering')}
                entries={data.volunteering}
                onAdd={() =>
                  setData((c) => ({ ...c, volunteering: [...c.volunteering, { ...emptyNamed }] }))
                }
                onChange={(index, field, value) => updateNamedSection('volunteering', index, field, value)}
                onRemove={(index) =>
                  setData((c) => ({ ...c, volunteering: c.volunteering.filter((_, i) => i !== index) }))
                }
              />
              <NamedSectionEditor
                title={t('builder.awards')}
                entries={data.awards}
                onAdd={() => setData((c) => ({ ...c, awards: [...c.awards, { ...emptyNamed }] }))}
                onChange={(index, field, value) => updateNamedSection('awards', index, field, value)}
                onRemove={(index) =>
                  setData((c) => ({ ...c, awards: c.awards.filter((_, i) => i !== index) }))
                }
              />
              <NamedSectionEditor
                title={t('builder.activities')}
                entries={data.activities}
                onAdd={() => setData((c) => ({ ...c, activities: [...c.activities, { ...emptyNamed }] }))}
                onChange={(index, field, value) => updateNamedSection('activities', index, field, value)}
                onRemove={(index) =>
                  setData((c) => ({ ...c, activities: c.activities.filter((_, i) => i !== index) }))
                }
              />
              <NamedSectionEditor
                title={t('builder.certifications')}
                entries={data.certifications}
                onAdd={() =>
                  setData((c) => ({ ...c, certifications: [...c.certifications, { ...emptyNamed }] }))
                }
                onChange={(index, field, value) =>
                  updateNamedSection('certifications', index, field, value)
                }
                onRemove={(index) =>
                  setData((c) => ({
                    ...c,
                    certifications: c.certifications.filter((_, i) => i !== index),
                  }))
                }
              />
              <Field label={t('builder.languages')}>
                <Textarea
                  value={languagesText}
                  onChange={(event) => {
                    const value = event.target.value
                    setLanguagesText(value)
                    setData((current) => ({
                      ...current,
                      languages: value
                        .split(/[,\n]/)
                        .map((lang) => lang.trim())
                        .filter(Boolean),
                    }))
                  }}
                />
              </Field>

              <div className="space-y-2">
                <p className="text-sm font-medium">{t('builder.extras')}</p>
                <ul className="space-y-1 text-sm">
                  {data.sectionOrder.map((key, index) => (
                    <li key={key} className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                      <span className="capitalize">{key}</span>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label="Move up"
                          disabled={index === 0}
                          onClick={() => moveSection(index, -1)}
                        >
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label="Move down"
                          disabled={index === data.sectionOrder.length - 1}
                          onClick={() => moveSection(index, 1)}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <TemplatePicker
                value={data.templateId}
                onChange={(templateId) => {
                  storeTemplate(templateId)
                  setData((c) => ({ ...c, templateId }))
                }}
                t={t}
              />
            </div>
          )}

          {step === STEP_KEYS.length - 1 && (
            <p className="text-sm text-muted-foreground">
              {t('builder.example')}: {t('builder.experienceOptional')}
            </p>
          )}
        </div>

        <PreviewPane
          serialized={serializedResume}
          templateId={data.templateId}
          hiddenOnMobile={mobilePane === 'edit'}
          label={t('builder.resumePreview')}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <WizardNav
        step={step}
        lastStep={STEP_KEYS.length - 1}
        onBack={() => {
          setError('')
          setFieldErrors({})
          setStep((current) => current - 1)
        }}
        onNext={goNext}
        onUseExisting={onUseExisting}
        onFinish={finishWizard}
        canFinish={step === STEP_KEYS.length - 1 || canFinish}
        backLabel={t('builder.back')}
        nextLabel={t('builder.next')}
        useExistingLabel={t('apps.useExistingResume')}
        finishLabel={t('builder.useResume')}
      />
    </div>
  )
}

function StepHeader({
  title,
  example,
  showExample,
  tExample,
}: {
  title: string
  example: string
  showExample: boolean
  tExample: string
}) {
  return (
    <div className="mb-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {showExample && example && (
        <p className="mt-1 text-sm text-muted-foreground">
          {tExample}: {example}
        </p>
      )}
    </div>
  )
}

function ExperienceStep(props: {
  data: ResumeBuilderData
  t: (key: TranslationKey) => string
  placeholders: ReturnType<typeof ageAwarePlaceholders>
  fieldErrors: FieldErrors
  invalidClass: (path: string) => string
  onUpdate: (
    index: number,
    field: keyof ResumeBuilderData['experience'][number],
    value: string,
  ) => void
  onAdd: () => void
  onRemove: (index: number) => void
  onImproveBullet: (text: string, index: number) => void
  onSuggestBullets: (text: string, index: number) => void
  aiBusy: boolean
  aiSuggestion: string | null
  aiChoices: string[]
  clearAi: () => void
  acceptLabel: string
  rejectLabel: string
}) {
  const {
    data,
    t,
    placeholders,
    fieldErrors,
    invalidClass,
    onUpdate,
    onAdd,
    onRemove,
    onImproveBullet,
    onSuggestBullets,
    aiBusy,
    aiSuggestion,
    aiChoices,
    clearAi,
    acceptLabel,
    rejectLabel,
  } = props
  const entries = data.experience.length ? data.experience : [{ ...emptyExperience }]

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{t('builder.experienceOptional')}</p>
      {entries.map((item, index) => (
        <div key={index} className="space-y-4 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">
              {t('builder.experience')} {index + 1}
            </h3>
            {entries.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t('builder.removeExperience')}
                onClick={() => onRemove(index)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('builder.jobTitle')} error={fieldErrors[`experience.${index}.jobTitle`]}>
              <Input
                aria-label={t('builder.jobTitle')}
                data-field={`experience.${index}.jobTitle`}
                aria-invalid={Boolean(fieldErrors[`experience.${index}.jobTitle`])}
                className={invalidClass(`experience.${index}.jobTitle`)}
                placeholder={placeholders.experienceTitle}
                value={item.jobTitle}
                onChange={(event) => onUpdate(index, 'jobTitle', event.target.value)}
              />
            </Field>
            <Field label={t('builder.company')} error={fieldErrors[`experience.${index}.company`]}>
              <Input
                aria-label={t('builder.company')}
                data-field={`experience.${index}.company`}
                aria-invalid={Boolean(fieldErrors[`experience.${index}.company`])}
                className={invalidClass(`experience.${index}.company`)}
                value={item.company}
                onChange={(event) => onUpdate(index, 'company', event.target.value)}
              />
            </Field>
            <Field
              label={t('builder.experienceLocation')}
              error={fieldErrors[`experience.${index}.location`]}
            >
              <Input
                aria-label={t('builder.experienceLocation')}
                data-field={`experience.${index}.location`}
                aria-invalid={Boolean(fieldErrors[`experience.${index}.location`])}
                className={invalidClass(`experience.${index}.location`)}
                value={item.location}
                onChange={(event) => onUpdate(index, 'location', event.target.value)}
              />
            </Field>
            <Field label={t('builder.startDate')} error={fieldErrors[`experience.${index}.startDate`]}>
              <Input
                aria-label={t('builder.startDate')}
                data-field={`experience.${index}.startDate`}
                aria-invalid={Boolean(fieldErrors[`experience.${index}.startDate`])}
                className={invalidClass(`experience.${index}.startDate`)}
                value={item.startDate}
                onChange={(event) => onUpdate(index, 'startDate', event.target.value)}
              />
            </Field>
            <Field label={t('builder.endDate')} error={fieldErrors[`experience.${index}.endDate`]}>
              <Input
                aria-label={t('builder.endDate')}
                data-field={`experience.${index}.endDate`}
                aria-invalid={Boolean(fieldErrors[`experience.${index}.endDate`])}
                className={invalidClass(`experience.${index}.endDate`)}
                value={item.endDate}
                onChange={(event) => onUpdate(index, 'endDate', event.target.value)}
              />
            </Field>
          </div>
          <Field label={t('builder.highlights')} error={fieldErrors[`experience.${index}.highlights`]}>
            <Textarea
              aria-label={t('builder.highlights')}
              data-field={`experience.${index}.highlights`}
              aria-invalid={Boolean(fieldErrors[`experience.${index}.highlights`])}
              className={invalidClass(`experience.${index}.highlights`)}
              placeholder={placeholders.experienceHighlight}
              value={item.highlights}
              onChange={(event) => onUpdate(index, 'highlights', event.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={aiBusy || !item.highlights.trim()}
              onClick={() => onImproveBullet(item.highlights, index)}
            >
              {t('builder.improveBullet')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={aiBusy}
              onClick={() => onSuggestBullets(item.highlights, index)}
            >
              {t('builder.suggestBullets')}
            </Button>
          </div>
          {aiSuggestion && (
            <SuggestionCard
              text={aiSuggestion}
              onAccept={() => {
                onUpdate(index, 'highlights', aiSuggestion)
                clearAi()
              }}
              onReject={clearAi}
              acceptLabel={acceptLabel}
              rejectLabel={rejectLabel}
            />
          )}
          {aiChoices.length > 0 && (
            <ul className="space-y-2 text-sm">
              {aiChoices.map((choice) => (
                <li key={choice} className="rounded border p-2">
                  <p>{choice}</p>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-2"
                    onClick={() => {
                      onUpdate(index, 'highlights', `${item.highlights}\n${choice}`.trim())
                      clearAi()
                    }}
                  >
                    {acceptLabel}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <Button type="button" variant="outline" onClick={onAdd}>
        <Plus className="mr-2 h-4 w-4" />
        {t('builder.addExperience')}
      </Button>
    </div>
  )
}

function TemplatePicker({
  value,
  onChange,
  t,
}: {
  value: ResumeBuilderData['templateId']
  onChange: (id: ResumeBuilderData['templateId']) => void
  t: (key: TranslationKey) => string
}) {
  const options: { id: ResumeBuilderData['templateId']; label: string }[] = [
    { id: 'classic', label: t('builder.templateClassic') },
    { id: 'compact', label: t('builder.templateCompact') },
    { id: 'modern', label: t('builder.templateModern') },
  ]
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t('builder.template')}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button
            key={option.id}
            type="button"
            size="sm"
            variant={value === option.id ? 'default' : 'outline'}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  )
}

function PreviewPane({
  serialized,
  templateId,
  hiddenOnMobile,
  label,
}: {
  serialized: string
  templateId: ResumeBuilderData['templateId']
  hiddenOnMobile: boolean
  label: string
}) {
  const templateClass =
    templateId === 'compact'
      ? 'text-xs leading-4 p-3'
      : templateId === 'modern'
        ? 'text-sm leading-7 p-6 border-l-4 border-primary'
        : 'text-sm leading-6 p-5 font-serif'
  return (
    <div className={hiddenOnMobile ? 'hidden lg:block' : ''}>
      <Label>{label}</Label>
      <pre
        className={`mt-2 max-h-[min(70vh,32rem)] overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 ${templateClass}`}
        data-testid="resume-live-preview"
        data-template={templateId}
      >
        {serialized || 'Start typing to fill this preview.'}
      </pre>
    </div>
  )
}

function WizardNav({
  step,
  lastStep,
  onBack,
  onNext,
  onUseExisting,
  onFinish,
  canFinish,
  backLabel,
  nextLabel,
  useExistingLabel,
  finishLabel,
}: {
  step: number
  lastStep: number
  onBack: () => void
  onNext: () => void
  onUseExisting: () => void
  onFinish: () => void
  canFinish: boolean
  backLabel: string
  nextLabel: string
  useExistingLabel: string
  finishLabel: string
}) {
  return (
    <div className="flex flex-wrap justify-between gap-3">
      <div>
        {step === 0 ? (
          <Button type="button" variant="ghost" onClick={onUseExisting}>
            {useExistingLabel}
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onBack}>
            {backLabel}
          </Button>
        )}
      </div>
      {step < lastStep ? (
        <Button type="button" onClick={onNext}>
          {nextLabel}
        </Button>
      ) : (
        <Button type="button" onClick={onFinish} disabled={!canFinish}>
          {finishLabel}
        </Button>
      )}
    </div>
  )
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string
  required?: boolean
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label>
        {label}
        {required ? ' *' : ''}
      </Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

function AiRow({
  busy,
  onImprove,
  label,
}: {
  busy: boolean
  onImprove: () => void
  label: string
}) {
  return (
    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onImprove}>
      {label}
    </Button>
  )
}

function SuggestionCard({
  text,
  onAccept,
  onReject,
  acceptLabel,
  rejectLabel,
}: {
  text: string
  onAccept: () => void
  onReject: () => void
  acceptLabel: string
  rejectLabel: string
}) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3 text-sm">
      <p>{text}</p>
      <div className="mt-2 flex gap-2">
        <Button type="button" size="sm" onClick={onAccept}>
          {acceptLabel}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onReject}>
          {rejectLabel}
        </Button>
      </div>
    </div>
  )
}

function NamedSectionEditor({
  title,
  entries,
  onAdd,
  onChange,
  onRemove,
  titlePlaceholder,
}: {
  title: string
  entries: { title: string; detail?: string }[]
  onAdd: () => void
  onChange: (index: number, field: 'title' | 'detail', value: string) => void
  onRemove: (index: number) => void
  titlePlaceholder?: string
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{title}</p>
      {entries.map((entry, index) => (
        <div key={index} className="space-y-2 rounded border p-3">
          <Input
            placeholder={titlePlaceholder}
            value={entry.title}
            onChange={(event) => onChange(index, 'title', event.target.value)}
          />
          <Textarea
            className="min-h-20"
            placeholder="Details"
            value={entry.detail || ''}
            onChange={(event) => onChange(index, 'detail', event.target.value)}
          />
          <Button type="button" size="sm" variant="ghost" onClick={() => onRemove(index)}>
            Remove
          </Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={onAdd}>
        <Plus className="mr-1 h-3 w-3" />
        Add
      </Button>
    </div>
  )
}