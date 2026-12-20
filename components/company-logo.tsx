'use client'

import { useState } from 'react'
import {
  companyBadgeColor,
  companyInitial,
  companyLogoUrl,
} from '@/lib/jobs/company-logo'

export function CompanyLogo({
  company,
  url,
  companyDomain,
}: {
  company: string
  url?: string | null
  companyDomain?: string | null
}) {
  const src = companyLogoUrl({ company, url, companyDomain })
  const [failed, setFailed] = useState(!src)
  const initial = companyInitial(company)
  const color = companyBadgeColor(company || initial)

  if (failed || !src) {
    return (
      <span
        className="hm-jobs__logo hm-jobs__logo--fallback"
        style={{ background: color }}
        aria-hidden="true"
      >
        {initial}
      </span>
    )
  }

  return (
    // Fixed 40x40 avoids layout shift; Google's favicon service is an external image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="hm-jobs__logo"
      src={src}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}
