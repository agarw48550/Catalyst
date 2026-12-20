'use client'

import Link from 'next/link'
import { FileText, Rocket, Sparkles } from 'lucide-react'
import { Show } from '@clerk/nextjs'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { Card, CardContent } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

interface FeatureComingSoonProps {
  featureName: string
  summary: string
  details: string[]
}

export function FeatureComingSoon({
  featureName,
  summary,
  details,
}: FeatureComingSoonProps) {
  const { t } = useLanguage()

  return (
    <div className="hm-site min-h-screen">
      <MarketingNav />

      <main id="main-content" className="container mx-auto px-4 py-12">
        <section className="rounded-[1.5rem] border bg-card px-6 py-12 shadow-sm md:px-10 md:py-16">
          <div className="mx-auto max-w-4xl">
            <p className="text-sm font-medium text-muted-foreground">{t('common.comingSoon')}</p>

            <div className="mt-4 max-w-3xl">
              <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                {featureName} {t('comingSoon.headingSuffix')}
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
                {summary}
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-[1.35fr_0.95fr]">
              <Card
                className="border shadow-sm"
                style={{
                  background: 'var(--color-ink)',
                  color: 'var(--color-paper)',
                  borderColor: 'color-mix(in srgb, var(--color-paper) 18%, transparent)',
                }}
              >
                <CardContent className="p-8">
                  <div className="flex items-center gap-3">
                    <div
                      className="rounded-2xl p-3"
                      style={{ background: 'color-mix(in srgb, var(--color-paper) 12%, transparent)' }}
                    >
                      <Rocket className="h-6 w-6 text-[var(--color-accent)]" />
                    </div>
                    <div>
                      <p
                        className="text-sm font-medium"
                        style={{ color: 'color-mix(in srgb, var(--color-paper) 82%, transparent)' }}
                      >
                        {t('home.live.label')}
                      </p>
                      <h2 className="text-2xl font-semibold">{t('dash.resumeBuilder')}</h2>
                    </div>
                  </div>

                  <p
                    className="mt-5 text-sm leading-6"
                    style={{ color: 'color-mix(in srgb, var(--color-paper) 88%, transparent)' }}
                  >
                    {t('featuresPage.resume.desc')}
                  </p>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <Show when="signed-out">
                      <Link href="/auth/signup" prefetch={false} className="hm-btn hm-btn--primary">
                        {t('nav.getStarted')}
                      </Link>
                    </Show>
                    <Show when="signed-in">
                      <Link href="/dashboard" className="hm-btn hm-btn--primary">
                        {t('nav.dashboard')}
                      </Link>
                    </Show>
                    <Link href="/" className="hm-btn">
                      {t('comingSoon.backToHome')}
                    </Link>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardContent className="p-8">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-primary/15 p-3 text-foreground">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">
                        {t('featuresPage.roadmap.title')}
                      </p>
                      <h2 className="text-2xl font-semibold text-foreground">
                        {featureName}
                      </h2>
                    </div>
                  </div>

                  <ul className="mt-6 space-y-3">
                    {details.map((detail) => (
                      <li
                        key={detail}
                        className="rounded-2xl border bg-muted/40 px-4 py-3 text-sm font-medium leading-6 text-foreground"
                      >
                        {detail}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>

            <div className="mt-8 flex items-start gap-3 rounded-2xl border bg-muted/40 px-4 py-4 text-sm text-muted-foreground">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
              <p>{t('comingSoon.footerNote')}</p>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  )
}