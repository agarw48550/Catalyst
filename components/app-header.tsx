'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Briefcase, LayoutDashboard } from 'lucide-react'
import { SignInButton, SignUpButton, Show, UserButton } from '@clerk/nextjs'
import { useLanguage, LanguageToggle } from '@/lib/i18n/context'
import { ThemeToggle } from '@/components/theme-toggle'

const navItems = [
  { href: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { href: '/jobs', labelKey: 'nav.jobs', icon: Briefcase },
] as const

export function AppHeader() {
  const { t } = useLanguage()

  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur-md">
      <div className="container mx-auto px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--color-mint)] text-[var(--color-mint-deep)] font-semibold">
              C
            </div>
            <span className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              Catalyst
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <ThemeToggle />
            <LanguageToggle />
            <Show when="signed-out">
              <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                <Button variant="ghost" size="sm" className="hidden sm:inline-flex">
                  {t('nav.login')}
                </Button>
              </SignInButton>
              <SignUpButton mode="modal" forceRedirectUrl="/dashboard">
                <Button size="sm">{t('nav.signup')}</Button>
              </SignUpButton>
            </Show>
            <Show when="signed-in">
              <UserButton />
            </Show>
          </div>
        </div>

        <nav className="mt-3 flex items-center gap-1 border-t border-border/60 pt-3 sm:mt-2 sm:border-0 sm:pt-2">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href} className="min-w-0 flex-1 sm:flex-none">
              <Button
                variant="ghost"
                size="sm"
                className="h-10 w-full justify-center gap-1.5 px-3 transition-colors hover:bg-primary/10 hover:text-foreground sm:w-auto sm:justify-start"
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{t(item.labelKey)}</span>
              </Button>
            </Link>
          ))}
          <Show when="signed-out">
            <SignInButton mode="modal" forceRedirectUrl="/dashboard">
              <Button variant="ghost" size="sm" className="h-10 flex-1 sm:hidden">
                {t('nav.login')}
              </Button>
            </SignInButton>
          </Show>
        </nav>
      </div>
    </header>
  )
}
