'use client'

import { useLanguage } from '@/lib/i18n/context'

export function SkipLink() {
  const { t } = useLanguage()
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg"
    >
      {t('layout.skip')}
    </a>
  )
}
