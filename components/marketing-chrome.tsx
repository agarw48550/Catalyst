'use client'

import Link from 'next/link'
import { Show, UserButton } from '@clerk/nextjs'
import { LanguageToggle, useLanguage } from '@/lib/i18n/context'
import { BuildSha } from '@/components/build-sha'

export function MarketingNav({ active }: { active?: 'home' | 'about' | 'features' | 'jobs' }) {
  const { t } = useLanguage()

  return (
    <header className="hm-nav">
      <div className="hm-wrap">
        <div className="hm-nav__pill">
          <Link href="/" className="hm-nav__brand">
            <span className="hm-nav__mark" aria-hidden="true">C</span>
            <span className="hm-nav__word">Catalyst</span>
          </Link>

          <nav className="hm-nav__links" aria-label="Primary">
            <Link href="/about" aria-current={active === 'about' ? 'page' : undefined}>
              {t('nav.about')}
            </Link>
            <Link href="/features" aria-current={active === 'features' ? 'page' : undefined}>
              {t('nav.features')}
            </Link>
            <Link href="/jobs" aria-current={active === 'jobs' ? 'page' : undefined}>
              {t('nav.jobs')}
            </Link>
          </nav>

          <div className="hm-nav__actions">
            <LanguageToggle />
            <Show when="signed-out">
              <Link href="/auth/login" prefetch={false} className="hm-btn hm-btn--ghost hm-nav__login">
                {t('nav.login')}
              </Link>
              <Link href="/auth/signup" prefetch={false} className="hm-btn hm-btn--primary hm-nav__cta hm-nav__cta--desktop">
                {t('nav.getStarted')}
              </Link>
            </Show>
            <Show when="signed-in">
              <UserButton userProfileMode="navigation" userProfileUrl="/settings" />
            </Show>
          </div>
        </div>

        <div className="hm-nav__phone">
          <nav className="hm-nav__mobile" aria-label="Site">
            <Link href="/about" aria-current={active === 'about' ? 'page' : undefined}>
              {t('nav.about')}
            </Link>
            <Link href="/features" aria-current={active === 'features' ? 'page' : undefined}>
              {t('nav.features')}
            </Link>
            <Link href="/jobs" aria-current={active === 'jobs' ? 'page' : undefined}>
              {t('nav.jobs')}
            </Link>
            <Show when="signed-out">
              <Link href="/auth/login" prefetch={false} className="hm-nav__mobile-login">
                {t('nav.login')}
              </Link>
            </Show>
          </nav>
          <Show when="signed-out">
            <Link href="/auth/signup" prefetch={false} className="hm-btn hm-btn--primary hm-nav__cta hm-nav__cta--phone">
              {t('nav.getStarted')}
            </Link>
          </Show>
        </div>
      </div>
    </header>
  )
}

export function MarketingFooter() {
  const { t } = useLanguage()

  return (
    <footer className="hm-footer">
      <div className="hm-wrap">
        <p className="hm-footer__statement">{t('home.footer.statement')}</p>
        <div className="hm-footer__links">
          <Link href="/features">{t('nav.features')}</Link>
          <Link href="/about">{t('nav.about')}</Link>
          <Link href="/jobs">{t('nav.jobs')}</Link>
          <Show when="signed-out">
            <Link href="/auth/login" prefetch={false}>{t('nav.login')}</Link>
            <Link href="/auth/signup" prefetch={false}>{t('nav.getStarted')}</Link>
          </Show>
          <Show when="signed-in">
            <Link href="/dashboard">{t('nav.dashboard')}</Link>
          </Show>
        </div>
        <p className="hm-footer__meta">
          © {new Date().getFullYear()} {t('footer.copyright')}
          {' · '}
          <BuildSha />
        </p>
      </div>
    </footer>
  )
}