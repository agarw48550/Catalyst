'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { Show, UserButton } from '@clerk/nextjs'
import { LanguageToggle, useLanguage } from '@/lib/i18n/context'
import { BuildSha } from '@/components/build-sha'

export function MarketingNav({ active }: { active?: 'home' | 'about' | 'features' | 'jobs' }) {
  const { t } = useLanguage()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuId = 'hm-marketing-nav-sheet'

  useEffect(() => {
    const close = () => setMenuOpen(false)
    window.addEventListener('resize', close)
    window.addEventListener('orientationchange', close)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('orientationchange', close)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const links = [
    { href: '/about', label: t('nav.about'), key: 'about' as const },
    { href: '/features', label: t('nav.features'), key: 'features' as const },
    { href: '/jobs', label: t('nav.jobs'), key: 'jobs' as const },
  ]

  return (
    <header className="hm-nav">
      <div className="hm-wrap">
        <div className="hm-nav__pill">
          <Link href="/" className="hm-nav__brand">
            <span className="hm-nav__mark" aria-hidden="true">C</span>
            <span className="hm-nav__word">Catalyst</span>
          </Link>

          <nav className="hm-nav__links" aria-label="Primary">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active === link.key ? 'page' : undefined}
              >
                {link.label}
              </Link>
            ))}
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
            <button
              type="button"
              className="hm-nav__menu-btn"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div
          id={menuId}
          className="hm-nav__sheet"
          hidden={!menuOpen}
          data-open={menuOpen ? 'true' : 'false'}
        >
          <nav className="hm-nav__sheet-links" aria-label="Site">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active === link.key ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <Show when="signed-out">
              <Link href="/auth/login" prefetch={false} onClick={() => setMenuOpen(false)}>
                {t('nav.login')}
              </Link>
              <Link
                href="/auth/signup"
                prefetch={false}
                className="hm-btn hm-btn--primary hm-nav__sheet-cta"
                onClick={() => setMenuOpen(false)}
              >
                {t('nav.getStarted')}
              </Link>
            </Show>
            <Show when="signed-in">
              <Link href="/dashboard" onClick={() => setMenuOpen(false)}>
                {t('nav.dashboard')}
              </Link>
            </Show>
          </nav>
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
