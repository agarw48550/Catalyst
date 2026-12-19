'use client'

import {
  AtSign,
  Calendar,
  FileText,
  Handshake,
  MessageSquareQuote,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { COLD_EMAIL_CHECKLIST } from '@/lib/jobs/cold-email'
import { useLanguage } from '@/lib/i18n/context'

const ICONS = {
  subject: MessageSquareQuote,
  who: UserRound,
  why: Sparkles,
  ask: Calendar,
  bring: Handshake,
  close: AtSign,
  resume: FileText,
} as const

export function ColdEmailInfographic() {
  const { t } = useLanguage()

  return (
    <section className="hm-cold__infographic" aria-labelledby="cold-email-checklist-title">
      <div className="hm-cold__infographic-head">
        <h2 id="cold-email-checklist-title">{t('coldEmail.checklistTitle')}</h2>
        <p>{t('coldEmail.checklistLead')}</p>
      </div>
      <ol className="hm-cold__steps">
        {COLD_EMAIL_CHECKLIST.map((item, index) => {
          const Icon = ICONS[item.id]
          return (
            <li key={item.id} className="hm-cold__step">
              <span className="hm-cold__step-num" aria-hidden="true">
                {index + 1}
              </span>
              <span className="hm-cold__step-icon" aria-hidden="true">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <p className="hm-cold__step-title">
                  {t(`coldEmail.checklist.${item.id}.title` as 'coldEmail.checklist.subject.title')}
                </p>
                <p className="hm-cold__step-detail">
                  {t(`coldEmail.checklist.${item.id}.detail` as 'coldEmail.checklist.subject.detail')}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
