'use client'

import Link from 'next/link'
import { ExternalLink, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CompanyLogo } from '@/components/company-logo'
import type { OutreachCompany } from '@/lib/jobs/outreach-companies'
import { useLanguage } from '@/lib/i18n/context'
import { safeHttpHref } from '@/lib/security/http-url'

function composeHref(company: OutreachCompany): string {
  const params = new URLSearchParams()
  params.set('company', company.company)
  if (company.contact.kind === 'email') params.set('to', company.contact.value)
  else params.set('contactPage', company.contact.value)
  if (company.interests) params.set('interests', company.interests)
  if (company.evidence.url) params.set('evidenceUrl', company.evidence.url)
  return `/dashboard/outreach/compose?${params.toString()}`
}

export function OutreachCompanyCard({ company }: { company: OutreachCompany }) {
  const { t } = useLanguage()

  return (
    <article className="hm-jobs__card">
      <div className="hm-jobs__identity">
        <CompanyLogo company={company.company} companyDomain={company.companyDomain} />
        <div>
          <h3>{company.company}</h3>
          <p className="hm-dash__note">{company.whyFits}</p>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <p>
          <span className="font-medium">{t('jobs.outreach.evidence')}: </span>
          {company.evidence.snippet}
        </p>
        {safeHttpHref(company.evidence.url) ? (
          <a
            href={safeHttpHref(company.evidence.url)!}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm underline"
          >
            {company.evidence.title || t('jobs.outreach.sourceLink')}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : null}
        <p>
          <span className="font-medium">{t('jobs.outreach.contact')}: </span>
          {company.contact.kind === 'email' ? (
            <a href={`mailto:${company.contact.value}`} className="underline">
              {company.contact.value}
            </a>
          ) : safeHttpHref(company.contact.value) ? (
            <a href={safeHttpHref(company.contact.value)!} target="_blank" rel="noreferrer" className="underline">
              {t('jobs.outreach.contactPage')}
            </a>
          ) : (
            <span>{company.contact.value}</span>
          )}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" className="gap-1.5" asChild>
          <Link href={composeHref(company)}>
            <Mail className="h-4 w-4" />
            {t('onboarding.startColdEmail')}
          </Link>
        </Button>
        {company.contact.kind === 'page' && safeHttpHref(company.contact.value) ? (
          <Button type="button" variant="outline" asChild>
            <a href={safeHttpHref(company.contact.value)!} target="_blank" rel="noreferrer">
              {t('jobs.outreach.reachOut')}
            </a>
          </Button>
        ) : null}
      </div>
    </article>
  )
}
