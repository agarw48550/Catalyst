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
    <header className="sticky top-0 z-50 border-b bg-background/90 backdrop-blur-md">
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-6">
          <Link href="/dashboard" className="flex items-center gap-2 group">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--color-mint)] text-[var(--color-mint-deep)] font-semibold">
              C
            </div>
            <span className="text-xl font-semibold tracking-tight text-foreground">Catalyst</span>
          </Link>
          <nav className="flex items-center gap-1">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 transition-colors hover:bg-primary/10 hover:text-foreground"
                >
                  <item.icon className="h-4 w-4" />
                  <span>{t(item.labelKey)}</span>
                </Button>
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <LanguageToggle />
          <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
          <Show when="signed-out">
            <div className="flex gap-2">
              <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                <Button variant="ghost" size="sm">{t('nav.login')}</Button>
              </SignInButton>
              <SignUpButton mode="modal" forceRedirectUrl="/dashboard">
                <Button size="sm">{t('nav.signup')}</Button>
              </SignUpButton>
            </div>
          </Show>
          <Show when="signed-in">
            <UserButton />
          </Show>
        </div>
      </div>
    </header>
  )
}
