import type { HTMLAttributes, ReactNode } from 'react'
import { AppHeader } from '@/components/app-header'
import { BuildSha } from '@/components/build-sha'
import '@/app/marketing.css'

/**
 * Signed-in chrome: calm solid surface, no blueprint grid/halftone,
 * so text stays WCAG AA readable in light and dark.
 */
export function AppShell({
  children,
  mainClassName = 'hm-wrap hm-dash',
  mainProps,
}: {
  children: ReactNode
  mainClassName?: string
  mainProps?: HTMLAttributes<HTMLElement>
}) {
  const { className: extraClass, ...rest } = mainProps || {}
  const merged = [mainClassName, extraClass].filter(Boolean).join(' ')
  return (
    <div className="hm-app-shell">
      <AppHeader />
      <main id="main-content" className={merged || undefined} {...rest}>
        {children}
      </main>
      <footer className="hm-app-footer">
        <BuildSha />
      </footer>
    </div>
  )
}
