'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { VoiceInterview } from '@/components/voice-interview'
import { TextInterview } from '@/components/text-interview'
import { LANG_CYCLE, LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import { INTERVIEW_DURATION_MINUTES, INTERVIEW_QUESTION_COUNT } from '@/lib/interview/prompts'
import type { InterviewPace } from '@/lib/interview/live-config'
import type { InterviewDifficulty, ResumeOutputLanguage } from '@/lib/validations'
import type { TranslationKey } from '@/lib/i18n/translations'
import { Clock, MessageCircleQuestion } from 'lucide-react'
import { isUnknownCompany } from '@/lib/jobs/company-from-title'

interface LiveInterviewPanelProps {
  applicationId: string
  jobTitle: string
  company: string
  defaultLanguage?: ResumeOutputLanguage
  /** Hide the panel language picker when the parent already shows one. */
  hideLanguagePicker?: boolean
  pace?: InterviewPace
}

const DIFFICULTY_OPTIONS: { value: InterviewDifficulty; labelKey: TranslationKey; descKey: TranslationKey }[] = [
  { value: 'easy', labelKey: 'apps.difficultyEasy', descKey: 'apps.difficultyEasyDesc' },
  { value: 'normal', labelKey: 'apps.difficultyNormal', descKey: 'apps.difficultyNormalDesc' },
  { value: 'hard', labelKey: 'apps.difficultyHard', descKey: 'apps.difficultyHardDesc' },
]

const PACE_OPTIONS: { value: InterviewPace; labelKey: TranslationKey }[] = [
  { value: 'slow', labelKey: 'apps.interviewPaceSlow' },
  { value: 'normal', labelKey: 'apps.interviewPaceNormal' },
  { value: 'fast', labelKey: 'apps.interviewPaceFast' },
]

export function LiveInterviewPanel({
  applicationId,
  jobTitle,
  company,
  defaultLanguage = 'en',
  hideLanguagePicker = false,
  pace = 'normal',
}: LiveInterviewPanelProps) {
  const { t } = useLanguage()
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('normal')
  const [language, setLanguage] = useState<ResumeOutputLanguage>(defaultLanguage)
  const [selectedPace, setSelectedPace] = useState<InterviewPace>(pace)
  const [mode, setMode] = useState<'voice' | 'text'>('text')
  const [started, setStarted] = useState(false)
  const companyLabel = isUnknownCompany(company) ? t('jobs.employerUnknown') : company

  useEffect(() => {
    setLanguage(defaultLanguage)
  }, [defaultLanguage])

  const duration = INTERVIEW_DURATION_MINUTES[difficulty]
  const questionCount = INTERVIEW_QUESTION_COUNT[difficulty]

  if (started && mode === 'text') {
    return (
      <TextInterview
        applicationId={applicationId}
        jobRole={jobTitle}
        company={companyLabel}
        language={language}
        onExit={() => setStarted(false)}
      />
    )
  }

  if (started) {
    return (
      <VoiceInterview
        applicationId={applicationId}
        jobRole={jobTitle}
        company={companyLabel}
        difficulty={difficulty}
        language={language}
        pace={selectedPace}
        onComplete={() => setStarted(false)}
        onSwitchToText={() => {
          setMode('text')
          setStarted(true)
        }}
      />
    )
  }

  return (
    <Card className="overflow-hidden border-0 shadow-harbor-md">
      <div className="h-1.5 w-full gradient-bg" />
      <CardHeader className="space-y-2 pb-4">
        <CardTitle className="text-2xl font-bold tracking-tight">{t('apps.interviewTab')}</CardTitle>
        <CardDescription className="text-base">{t('apps.interviewTabDesc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border/80 bg-gradient-to-br from-primary/10 to-transparent p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-secondary">
              <Clock className="h-4 w-4" />
              {t('apps.interviewDuration')}
            </div>
            <p className="mt-1.5 text-lg font-bold tracking-tight">
              {duration.min}–{duration.max} {t('apps.interviewMinutes')}
            </p>
          </div>
          <div className="rounded-xl border border-border/80 bg-gradient-to-br from-secondary/10 to-transparent p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-secondary">
              <MessageCircleQuestion className="h-4 w-4" />
              {t('apps.interviewQuestions')}
            </div>
            <p className="mt-1.5 text-lg font-bold tracking-tight">
              {questionCount} {t('apps.interviewQuestionsCount')}
            </p>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">{t('apps.interviewAdjusting')}</p>

        {!hideLanguagePicker && (
          <div className="space-y-2">
            <Label htmlFor="interviewLanguage">{t('apps.aiLanguageLabel')}</Label>
            <select
              id="interviewLanguage"
              className="h-11 w-full rounded-lg border border-border bg-card px-3 text-sm shadow-harbor transition-shadow focus:outline-none focus:ring-2 focus:ring-ring/40"
              value={language}
              onChange={(e) => setLanguage(e.target.value as ResumeOutputLanguage)}
            >
              {LANG_CYCLE.map((code) => (
                <option key={code} value={code}>{LANG_LABELS[code]}</option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">{t('apps.aiLanguageHint')}</p>
          </div>
        )}

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">{t('apps.interviewPaceLabel')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {PACE_OPTIONS.map(({ value, labelKey }) => {
              const selected = selectedPace === value
              return (
                <label
                  key={value}
                  className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-semibold transition-all ${
                    selected
                      ? 'border-primary bg-primary/5 text-primary shadow-harbor ring-1 ring-primary/25'
                      : 'border-border/80 text-muted-foreground hover:border-secondary/40 hover:bg-muted/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="interviewPace"
                    value={value}
                    checked={selected}
                    onChange={() => setSelectedPace(value)}
                    className="sr-only"
                  />
                  {t(labelKey)}
                </label>
              )
            })}
          </div>
        </fieldset>

        <div className="space-y-3">
          <Label>{t('apps.difficultyLabel')}</Label>
          <div className="space-y-3">
            {DIFFICULTY_OPTIONS.map(({ value, labelKey, descKey }) => {
              const d = INTERVIEW_DURATION_MINUTES[value]
              const q = INTERVIEW_QUESTION_COUNT[value]
              const selected = difficulty === value
              return (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all ${
                    selected
                      ? 'border-primary bg-primary/5 shadow-harbor ring-1 ring-primary/25'
                      : 'border-border/80 hover:border-secondary/40 hover:bg-muted/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="difficulty"
                    value={value}
                    checked={selected}
                    onChange={() => setDifficulty(value)}
                    className="mt-1 accent-[hsl(var(--primary))]"
                  />
                  <div>
                    <span className="font-semibold">{t(labelKey)}</span>
                    <p className="text-sm text-muted-foreground">{t(descKey)}</p>
                    <p className="mt-1 text-xs font-medium text-secondary">
                      ~{d.min}–{d.max} {t('apps.interviewMinutes')} · {q} {t('apps.interviewQuestionsCount')}
                    </p>
                  </div>
                </label>
              )
            })}
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">{t('interview.modeLabel')}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'text' as const, label: t('interview.modeText') },
                { value: 'voice' as const, label: t('interview.modeVoice') },
              ] as const
            ).map((option) => {
              const selected = mode === option.value
              return (
                <label
                  key={option.value}
                  className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-semibold transition-all ${
                    selected
                      ? 'border-primary bg-primary/5 text-primary shadow-harbor ring-1 ring-primary/25'
                      : 'border-border/80 text-muted-foreground hover:border-secondary/40 hover:bg-muted/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="interviewMode"
                    value={option.value}
                    checked={selected}
                    onChange={() => setMode(option.value)}
                    className="sr-only"
                  />
                  {option.label}
                </label>
              )
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {mode === 'voice' ? t('apps.interviewStartHint') : t('interview.textHint')}
          </p>
        </fieldset>

        <button
          type="button"
          onClick={() => setStarted(true)}
          className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary px-6 font-bold text-primary-foreground shadow-harbor-md transition-all hover:bg-primary/90 hover:shadow-harbor-lg"
        >
          {mode === 'text' ? t('interview.startText') : t('apps.startInterview')}
        </button>
      </CardContent>
    </Card>
  )
}
