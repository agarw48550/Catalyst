'use client'

import Link from 'next/link'
import { SignInButton, SignUpButton } from '@clerk/nextjs'
import { LanguageToggle, useLanguage } from '@/lib/i18n/context'

export function MarketingNav({ active }: { active?: 'home' | 'about' | 'features' }) {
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
            <Link href="/jobs">{t('nav.jobs')}</Link>
          </nav>

          <div className="hm-nav__actions">
            <LanguageToggle />
            <SignInButton mode="modal" forceRedirectUrl="/dashboard">
              <button type="button" className="hm-btn hm-btn--ghost hm-nav__login">
                {t('nav.login')}
              </button>
            </SignInButton>
            <SignUpButton mode="modal" forceRedirectUrl="/dashboard">
              <button type="button" className="hm-btn hm-btn--primary hm-nav__cta hm-nav__cta--desktop">
                {t('nav.getStarted')}
              </button>
            </SignUpButton>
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
            <Link href="/jobs">{t('nav.jobs')}</Link>
            <SignInButton mode="modal" forceRedirectUrl="/dashboard">
              <button type="button" className="hm-nav__mobile-login">
                {t('nav.login')}
              </button>
            </SignInButton>
          </nav>
          <SignUpButton mode="modal" forceRedirectUrl="/dashboard">
            <button type="button" className="hm-btn hm-btn--primary hm-nav__cta hm-nav__cta--phone">
              {t('nav.getStarted')}
            </button>
          </SignUpButton>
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
          <Link href="/resume">{t('nav.resume')}</Link>
          <Link href="/jobs">{t('nav.jobs')}</Link>
          <Link href="/auth/login">{t('nav.login')}</Link>
          <Link href="/auth/signup">{t('nav.getStarted')}</Link>
        </div>
        <p className="hm-footer__meta">{t('footer.copyright')}</p>
      </div>
    </footer>
  )
}
