'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import { GetStartedLink } from '@/components/get-started-link'
import { ScrollReveal } from '@/components/scroll-reveal'

const FAQ_ITEMS: { q: TranslationKey; a: TranslationKey }[] = [
  { q: 'home.faq.q1', a: 'home.faq.a1' },
  { q: 'home.faq.q2', a: 'home.faq.a2' },
  { q: 'home.faq.q3', a: 'home.faq.a3' },
  { q: 'home.faq.q4', a: 'home.faq.a4' },
  { q: 'home.faq.q5', a: 'home.faq.a5' },
  { q: 'home.faq.q6', a: 'home.faq.a6' },
]

/** Mid-page marketing sections for the pre-login home (below hero + path). */
export function HomeLandingBody() {
  const { t } = useLanguage()

  return (
    <>
      <section id="showcase" className="hm-section hm-showcase" aria-labelledby="showcase-heading">
        <div className="hm-wrap">
          <ScrollReveal className="hm-section__head" delay={40}>
            <p className="hm-kicker">{t('home.showcase.label')}</p>
            <h2 id="showcase-heading">{t('home.showcase.title')}</h2>
            <p>{t('home.showcase.lead')}</p>
          </ScrollReveal>

          <div className="hm-showcase__grid">
            <ScrollReveal as="article" className="hm-showcase__card hm-showcase__card--lead" delay={80}>
              <h3>{t('home.showcase.build.title')}</h3>
              <p>{t('home.showcase.build.desc')}</p>
            </ScrollReveal>
            <ScrollReveal as="article" className="hm-showcase__card" delay={120}>
              <h3>{t('home.showcase.tailor.title')}</h3>
              <p>{t('home.showcase.tailor.desc')}</p>
            </ScrollReveal>
            <ScrollReveal as="article" className="hm-showcase__card" delay={160}>
              <h3>{t('home.showcase.import.title')}</h3>
              <p>{t('home.showcase.import.desc')}</p>
            </ScrollReveal>
          </div>

          <ul className="hm-showcase__points">
            <li>{t('home.showcase.point1')}</li>
            <li>{t('home.showcase.point2')}</li>
            <li>{t('home.showcase.point3')}</li>
          </ul>

          <div className="hm-showcase__cta">
            <GetStartedLink className="hm-btn hm-btn--primary" />
          </div>
        </div>
      </section>

      <section id="preview" className="hm-section hm-section--band hm-preview" aria-labelledby="preview-heading">
        <div className="hm-wrap">
          <ScrollReveal className="hm-section__head" delay={40}>
            <p className="hm-kicker">{t('home.preview.label')}</p>
            <h2 id="preview-heading">{t('home.preview.title')}</h2>
            <p>{t('home.preview.lead')}</p>
          </ScrollReveal>

          <div className="hm-preview__stage" aria-hidden="true">
            <div className="hm-mock hm-mock--builder" data-alive="true">
              <p className="hm-mock__title">{t('home.preview.resumeTitle')}</p>
              <p className="hm-mock__hint">{t('home.preview.resumeHint')}</p>
              <div className="hm-mock__rail">
                <span>{t('home.preview.panelContact')}</span>
                <span className="is-active">{t('home.preview.panelExperience')}</span>
                <span>{t('home.preview.panelSkills')}</span>
              </div>
              <div className="hm-mock__sheet">
                <span className="hm-mock__line hm-mock__line--wide" />
                <span className="hm-mock__line" />
                <span className="hm-mock__line hm-mock__line--mid" />
              </div>
            </div>

            <div className="hm-mock hm-mock--tailor" data-alive="true">
              <p className="hm-mock__title">{t('home.preview.tailorTitle')}</p>
              <p className="hm-mock__hint">{t('home.preview.tailorHint')}</p>
              <p className="hm-mock__tips-label">{t('home.preview.tipHeading')}</p>
              <ul className="hm-mock__tips">
                <li>{t('home.preview.tip1')}</li>
                <li>{t('home.preview.tip2')}</li>
                <li>{t('home.preview.tip3')}</li>
              </ul>
            </div>

            <div className="hm-mock hm-mock--interview" data-alive="true">
              <p className="hm-mock__title">{t('home.preview.interviewTitle')}</p>
              <p className="hm-mock__hint">{t('home.preview.interviewHint')}</p>
              <p className="hm-mock__cue">{t('home.preview.interviewCue')}</p>
              <p className="hm-mock__question">{t('home.preview.interviewLine')}</p>
              <div className="hm-mock__wave" />
            </div>
          </div>
        </div>
      </section>

      <section className="hm-section hm-chapter" aria-labelledby="how-heading">
        <div className="hm-wrap">
          <ScrollReveal className="hm-section__head" delay={40}>
            <p className="hm-kicker">{t('home.how.label')}</p>
            <h2 id="how-heading">{t('home.how.title')}</h2>
            <p>{t('home.how.lead')}</p>
          </ScrollReveal>
          <ol className="hm-how">
            <ScrollReveal as="li" delay={80}>
              <span className="hm-how__num">01</span>
              <div>
                <h3>{t('home.how.step1.title')}</h3>
                <p>{t('home.how.step1.desc')}</p>
              </div>
            </ScrollReveal>
            <ScrollReveal as="li" delay={120}>
              <span className="hm-how__num">02</span>
              <div>
                <h3>{t('home.how.step2.title')}</h3>
                <p>{t('home.how.step2.desc')}</p>
              </div>
            </ScrollReveal>
            <ScrollReveal as="li" delay={160}>
              <span className="hm-how__num">03</span>
              <div>
                <h3>{t('home.how.step3.title')}</h3>
                <p>{t('home.how.step3.desc')}</p>
              </div>
            </ScrollReveal>
            <ScrollReveal as="li" delay={200}>
              <span className="hm-how__num">04</span>
              <div>
                <h3>{t('home.how.step4.title')}</h3>
                <p>{t('home.how.step4.desc')}</p>
              </div>
            </ScrollReveal>
          </ol>
        </div>
      </section>

      <section id="audience" className="hm-section hm-section--band hm-audience" aria-labelledby="audience-heading">
        <div className="hm-wrap">
          <ScrollReveal className="hm-section__head" delay={40}>
            <p className="hm-kicker">{t('home.audience.label')}</p>
            <h2 id="audience-heading">{t('home.audience.title')}</h2>
            <p>{t('home.audience.lead')}</p>
          </ScrollReveal>
          <div className="hm-audience__grid">
            <ScrollReveal as="article" className="hm-audience__card" delay={80}>
              <h3>{t('home.audience.teen.title')}</h3>
              <p>{t('home.audience.teen.desc')}</p>
              <ul>
                <li>{t('home.audience.teen.b1')}</li>
                <li>{t('home.audience.teen.b2')}</li>
                <li>{t('home.audience.teen.b3')}</li>
              </ul>
            </ScrollReveal>
            <ScrollReveal as="article" className="hm-audience__card" delay={120}>
              <h3>{t('home.audience.adult.title')}</h3>
              <p>{t('home.audience.adult.desc')}</p>
              <ul>
                <li>{t('home.audience.adult.b1')}</li>
                <li>{t('home.audience.adult.b2')}</li>
                <li>{t('home.audience.adult.b3')}</li>
              </ul>
            </ScrollReveal>
          </div>
        </div>
      </section>

      <section id="trust" className="hm-section hm-trust" aria-labelledby="trust-heading">
        <div className="hm-wrap">
          <ScrollReveal className="hm-section__head" delay={40}>
            <p className="hm-kicker">{t('home.trust.label')}</p>
            <h2 id="trust-heading">{t('home.trust.title')}</h2>
            <p>{t('home.trust.lead')}</p>
          </ScrollReveal>
          <div className="hm-trust__grid">
            <ScrollReveal as="article" delay={80}>
              <h3>{t('home.trust.age.title')}</h3>
              <p>{t('home.trust.age.desc')}</p>
            </ScrollReveal>
            <ScrollReveal as="article" delay={120}>
              <h3>{t('home.trust.data.title')}</h3>
              <p>{t('home.trust.data.desc')}</p>
            </ScrollReveal>
            <ScrollReveal as="article" delay={160}>
              <h3>{t('home.trust.inactive.title')}</h3>
              <p>{t('home.trust.inactive.desc')}</p>
            </ScrollReveal>
            <ScrollReveal as="article" delay={200}>
              <h3>{t('home.trust.ai.title')}</h3>
              <p>{t('home.trust.ai.desc')}</p>
            </ScrollReveal>
          </div>
        </div>
      </section>

      <section id="faq" className="hm-section hm-section--band hm-faq" aria-labelledby="faq-heading">
        <div className="hm-wrap hm-faq__wrap">
          <ScrollReveal className="hm-section__head" delay={40}>
            <p className="hm-kicker">{t('home.faq.label')}</p>
            <h2 id="faq-heading">{t('home.faq.title')}</h2>
          </ScrollReveal>
          <div className="hm-faq__list">
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="hm-faq__item">
                <summary>{t(item.q)}</summary>
                <p>{t(item.a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="hm-final" aria-labelledby="final-heading">
        <div className="hm-wrap hm-final__inner">
          <h2 id="final-heading">{t('home.final.title')}</h2>
          <p>{t('home.final.lead')}</p>
          <div className="hm-final__actions">
            <GetStartedLink className="hm-btn hm-btn--primary" />
            <Link href="/jobs" className="hm-btn hm-btn--ghost">
              {t('home.final.secondary')}
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
