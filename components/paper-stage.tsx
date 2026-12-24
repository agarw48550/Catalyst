'use client'

import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'

/** Layered resume card — tilt deferred until after first paint / LCP. */
export function PaperStage() {
  const { t } = useLanguage()
  const stageRef = useRef<HTMLDivElement>(null)
  const [motionReady, setMotionReady] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setReduceMotion(reduce)
    if (reduce) return

    let cancelled = false
    const enable = () => {
      if (!cancelled) setMotionReady(true)
    }

    const ric = window.requestIdleCallback?.bind(window)
    if (ric) {
      const id = ric(enable, { timeout: 1800 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(id)
      }
    }

    const timer = window.setTimeout(enable, 900)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (!motionReady) return
    const stage = stageRef.current
    if (!stage) return

    let frame = 0
    let orbitFrame = 0
    const start = performance.now()

    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const progress = Math.min(1, window.scrollY / Math.max(1, window.innerHeight * 0.65))
        stage.style.setProperty('--scroll-y', `${(-8 * progress).toFixed(1)}px`)
        stage.style.setProperty('--scroll-rot', `${(2.5 * progress).toFixed(2)}deg`)
      })
    }

    const orbit = () => {
      const t = (performance.now() - start) / 1000
      stage.style.setProperty('--orbit', `${(Math.sin(t * 0.35) * 1.6).toFixed(2)}deg`)
      orbitFrame = window.requestAnimationFrame(orbit)
    }

    onScroll()
    orbit()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
      if (orbitFrame) window.cancelAnimationFrame(orbitFrame)
    }
  }, [motionReady])

  function tilt(event: React.PointerEvent<HTMLDivElement>) {
    if (!motionReady || reduceMotion) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    event.currentTarget.style.setProperty('--tilt-y', `${(x * 8).toFixed(2)}deg`)
    event.currentTarget.style.setProperty('--tilt-x', `${(y * -5).toFixed(2)}deg`)
  }

  function resetTilt(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.setProperty('--tilt-x', '2deg')
    event.currentTarget.style.setProperty('--tilt-y', '-6deg')
  }

  return (
    <div
      ref={stageRef}
      className="hm-stage"
      onPointerMove={reduceMotion ? undefined : tilt}
      onPointerLeave={reduceMotion ? undefined : resetTilt}
      aria-hidden="true"
      data-motion={motionReady ? 'ready' : 'pending'}
    >
      <div className="hm-stage__rig">
        <div className="hm-sheet hm-sheet--back" />
        <div className="hm-sheet hm-sheet--mint" />
        <div className="hm-sheet hm-sheet--front">
          <div className="hm-sheet__mark" />
          <p className="hm-sheet__kicker">{t('home.paper.kicker')}</p>
          <p className="hm-sheet__name">{t('home.paper.name')}</p>
          <p className="hm-sheet__role">{t('home.paper.role')}</p>
          <div className="hm-sheet__rule" />
          <p className="hm-sheet__section">{t('home.paper.sectionExperience')}</p>
          <p className="hm-sheet__line-text">{t('home.paper.lineExperience')}</p>
          <p className="hm-sheet__section">{t('home.paper.sectionSkills')}</p>
          <p className="hm-sheet__line-text">{t('home.paper.lineSkills')}</p>
          <p className="hm-sheet__line-text hm-sheet__reach">{t('home.paper.reachOut')}</p>
        </div>
      </div>
    </div>
  )
}
