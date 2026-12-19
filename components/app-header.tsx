'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Briefcase, LayoutDashboard } from 'lucide-react'
import { Show, UserButton } from '@clerk/nextjs'
import { useLanguage, LanguageToggle } from '@/lib/i18n/context'
import { ThemeToggle } from '@/components/theme-toggle'
import '@/app/marketing.css'

const navItems = [
  { href: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { href: '/dashboard/find', labelKey: 'nav.jobs', icon: Briefcase },
] as const

/** Warm the Clerk UserProfile chunk while the user is signed in (dashboard chrome). */
function PrefetchClerkProfile() {
  useEffect(() => {
    void import('@clerk/nextjs').catch(() => {
      // Prefetch is best-effort; settings still loads UserProfile on demand.
    })
  }, [])
  return null
}

export function AppHeader() {
  const { t } = useLanguage()

  return (
    <header className="hm-nav app-chrome-nav">
      <div className="hm-wrap">
        <div className="hm-nav__pill">
          <Link href="/dashboard" className="hm-nav__brand">
            <span className="hm-nav__mark" aria-hidden="true">C</span>
            <span className="hm-nav__word">Catalyst</span>
          </Link>

          <nav className="hm-nav__links app-chrome-nav__links" aria-label="App">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href}>
                <item.icon className="h-4 w-4" aria-hidden="true" />
                {t(item.labelKey)}
              </Link>
            ))}
          </nav>

          <div className="hm-nav__actions">
            <ThemeToggle />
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
              <PrefetchClerkProfile />
              <UserButton userProfileMode="navigation" userProfileUrl="/settings" />
            </Show>
          </div>
        </div>

        <nav className="hm-nav__mobile app-chrome-nav__mobile" aria-label="App">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <item.icon className="h-4 w-4" aria-hidden="true" />
              {t(item.labelKey)}
            </Link>
          ))}
          <Show when="signed-out">
            <Link href="/auth/login" prefetch={false} className="hm-nav__mobile-login">
              {t('nav.login')}
            </Link>
          </Show>
        </nav>
      </div>
    </header>
  )
}
