'use client'

import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { useLanguage } from '@/lib/i18n/context'
import {
  resumeBuilderSchema,
  serializeResumeBuilderData,
  type ResumeBuilderData,
} from '@/lib/resume/builder-schema'

interface ResumeBuilderWizardProps {
  onComplete: (resumeText: string) => void
  onUseExisting: () => void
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

const initialData: ResumeBuilderData = {
  contact: { fullName: '', email: '', phone: '', location: '', linkedin: '' },
  summary: '',
  experience: [{ ...emptyExperience }],
  education: [{ ...emptyEducation }],
  skills: [],
}

const examples = [
  'Ananya Rao · ananya@example.com · +91 98765 43210',
  'Product designer with five years of experience building accessible fintech products.',
  'Increased checkout completion by 18% by simplifying the payment flow.',
  'B.Des. Interaction Design, National Institute of Design, 2019',
  'Product strategy, Figma, User research',
  'Check that dates, contact details, and achievements are accurate.',
]

export function ResumeBuilderWizard({ onComplete, onUseExisting }: ResumeBuilderWizardProps) {
  const { t } = useLanguage()
  const [step, setStep] = useState(0)
  const [data, setData] = useState<ResumeBuilderData>(initialData)
  const [skillsText, setSkillsText] = useState('')
  const [error, setError] = useState('')

  const sectionKeys = [
    'builder.contact',
    'builder.summary',
    'builder.experience',
    'builder.education',
    'builder.skills',
    'builder.review',
  ] as const

  const serializedResume = useMemo(() => {
    const result = resumeBuilderSchema.safeParse(data)
    return result.success ? serializeResumeBuilderData(result.data) : ''
  }, [data])

  function updateContact(field: keyof ResumeBuilderData['contact'], value: string) {
    setData((current) => ({ ...current, contact: { ...current.contact, [field]: value } }))
  }

  function updateExperience(index: number, field: keyof ResumeBuilderData['experience'][number], value: string) {
    setData((current) => ({
      ...current,
      experience: current.experience.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      )),
    }))
  }

  function updateEducation(index: number, field: keyof ResumeBuilderData['education'][number], value: string) {
    setData((current) => ({
      ...current,
      education: current.education.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      )),
    }))
  }

  function currentStepIsValid() {
    if (step === 0) {
      return resumeBuilderSchema.shape.contact.safeParse(data.contact).success
    }
    if (step === 1) return Boolean(data.summary.trim())
    if (step === 2) {
      return data.experience.every((item) => (
        item.jobTitle.trim() && item.company.trim() && item.startDate.trim()
        && item.endDate.trim() && item.highlights.trim()
      ))
    }
    if (step === 3) {
      return data.education.every((item) => (
        item.qualification.trim() && item.institution.trim() && item.graduationYear.trim()
      ))
    }
    if (step === 4) return data.skills.length > 0
    return true
  }

  function goNext() {
    if (!currentStepIsValid()) {
      setError(t('builder.required'))
      return
    }
    setError('')
    setStep((current) => Math.min(current + 1, sectionKeys.length - 1))
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span>{t('builder.step')} {step + 1} {t('builder.of')} {sectionKeys.length}</span>
          <span className="font-medium">{t(sectionKeys[step])}</span>
        </div>
        <Progress value={((step + 1) / sectionKeys.length) * 100} className="h-2" />
      </div>

      <div>
        <h2 className="text-xl font-semibold">{t(sectionKeys[step])}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('builder.example')}: {examples[step]}</p>
      </div>

      {step === 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('builder.fullName')} required>
            <Input aria-label={t('builder.fullName')} value={data.contact.fullName} onChange={(event) => updateContact('fullName', event.target.value)} />
          </Field>
          <Field label={t('builder.email')} required>
            <Input type="email" aria-label={t('builder.email')} value={data.contact.email} onChange={(event) => updateContact('email', event.target.value)} />
          </Field>
          <Field label={t('builder.phone')} required>
            <Input aria-label={t('builder.phone')} value={data.contact.phone} onChange={(event) => updateContact('phone', event.target.value)} />
          </Field>
          <Field label={t('builder.location')}>
            <Input aria-label={t('builder.location')} value={data.contact.location} onChange={(event) => updateContact('location', event.target.value)} />
          </Field>
          <Field label={t('builder.linkedin')}>
            <Input aria-label={t('builder.linkedin')} value={data.contact.linkedin} onChange={(event) => updateContact('linkedin', event.target.value)} />
          </Field>
        </div>
      )}

      {step === 1 && (
        <Field label={t('builder.professionalSummary')} required>
          <Textarea className="min-h-36" aria-label={t('builder.professionalSummary')} value={data.summary} onChange={(event) => setData((current) => ({ ...current, summary: event.target.value }))} />
        </Field>
      )}

      {step === 2 && (
        <div className="space-y-6">
          {data.experience.map((item, index) => (
            <div key={index} className="space-y-4 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{t('builder.experience')} {index + 1}</h3>
                {data.experience.length > 1 && (
                  <Button type="button" variant="ghost" size="sm" aria-label={t('builder.removeExperience')} onClick={() => setData((current) => ({ ...current, experience: current.experience.filter((_, itemIndex) => itemIndex !== index) }))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('builder.jobTitle')} required><Input aria-label={t('builder.jobTitle')} value={item.jobTitle} onChange={(event) => updateExperience(index, 'jobTitle', event.target.value)} /></Field>
                <Field label={t('builder.company')} required><Input aria-label={t('builder.company')} value={item.company} onChange={(event) => updateExperience(index, 'company', event.target.value)} /></Field>
                <Field label={t('builder.experienceLocation')}><Input aria-label={t('builder.experienceLocation')} value={item.location} onChange={(event) => updateExperience(index, 'location', event.target.value)} /></Field>
                <Field label={t('builder.startDate')} required><Input aria-label={t('builder.startDate')} value={item.startDate} onChange={(event) => updateExperience(index, 'startDate', event.target.value)} /></Field>
                <Field label={t('builder.endDate')} required><Input aria-label={t('builder.endDate')} value={item.endDate} onChange={(event) => updateExperience(index, 'endDate', event.target.value)} /></Field>
              </div>
              <Field label={t('builder.highlights')} required><Textarea aria-label={t('builder.highlights')} value={item.highlights} onChange={(event) => updateExperience(index, 'highlights', event.target.value)} /></Field>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => setData((current) => ({ ...current, experience: [...current.experience, { ...emptyExperience }] }))}>
            <Plus className="mr-2 h-4 w-4" />{t('builder.addExperience')}
          </Button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6">
          {data.education.map((item, index) => (
            <div key={index} className="space-y-4 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-medium">{t('builder.education')} {index + 1}</h3>
                {data.education.length > 1 && (
                  <Button type="button" variant="ghost" size="sm" aria-label={t('builder.removeEducation')} onClick={() => setData((current) => ({ ...current, education: current.education.filter((_, itemIndex) => itemIndex !== index) }))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('builder.qualification')} required><Input aria-label={t('builder.qualification')} value={item.qualification} onChange={(event) => updateEducation(index, 'qualification', event.target.value)} /></Field>
                <Field label={t('builder.institution')} required><Input aria-label={t('builder.institution')} value={item.institution} onChange={(event) => updateEducation(index, 'institution', event.target.value)} /></Field>
                <Field label={t('builder.educationLocation')}><Input aria-label={t('builder.educationLocation')} value={item.location} onChange={(event) => updateEducation(index, 'location', event.target.value)} /></Field>
                <Field label={t('builder.graduationYear')} required><Input aria-label={t('builder.graduationYear')} value={item.graduationYear} onChange={(event) => updateEducation(index, 'graduationYear', event.target.value)} /></Field>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => setData((current) => ({ ...current, education: [...current.education, { ...emptyEducation }] }))}>
            <Plus className="mr-2 h-4 w-4" />{t('builder.addEducation')}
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
                skills: value.split(/[,\n]/).map((skill) => skill.trim()).filter(Boolean),
              }))
            }}
          />
        </Field>
      )}

      {step === 5 && (
        <div className="space-y-2">
          <Label>{t('builder.resumePreview')}</Label>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 text-sm">{serializedResume}</pre>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap justify-between gap-3">
        <div>
          {step === 0 ? (
            <Button type="button" variant="ghost" onClick={onUseExisting}>{t('apps.useExistingResume')}</Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => { setError(''); setStep((current) => current - 1) }}>{t('builder.back')}</Button>
          )}
        </div>
        {step < sectionKeys.length - 1 ? (
          <Button type="button" onClick={goNext}>{t('builder.next')}</Button>
        ) : (
          <Button type="button" onClick={() => onComplete(serializedResume)} disabled={!serializedResume}>{t('builder.useResume')}</Button>
        )}
      </div>
    </div>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}{required ? ' *' : ''}</Label>
      {children}
    </div>
  )
}
