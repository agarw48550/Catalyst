'use client'

import { useEffect, useRef, useState } from 'react'
import { LazyStageCanvas } from '@/components/lazy-stage-canvas'
import { shouldSkipWebglHero } from '@/components/webgl-blueprint-canvas'

/**
 * Decorative stage behind marketing/app pages.
 * Use `staticBackground` on long scroll pages (job results, settings) so WebGPU
 * and CSS drift animations do not freeze the main thread while scrolling.
 * Under prefers-reduced-motion / low-end devices the GPU chunk is never downloaded.
 * Canvas is clipped to the first viewport (CSS) and paused when off-screen.
 */
export function BlueprintStage({
  quiet = false,
  staticBackground = false,
  /** Limit the stage to the hero band instead of the full page. */
  heroScoped = false,
}: {
  quiet?: boolean
  staticBackground?: boolean
  heroScoped?: boolean
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [lowEnd, setLowEnd] = useState(false)
  const [offscreen, setOffscreen] = useState(false)

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setReduceMotion(reduce)
    setLowEnd(shouldSkipWebglHero())
    if (staticBackground || reduce || shouldSkipWebglHero()) {
      setReady(false)
      return
    }
    let cancelled = false
    const enable = () => {
      if (!cancelled) setReady(true)
    }
    const ric = window.requestIdleCallback?.bind(window)
    if (ric) {
      const id = ric(enable, { timeout: 1600 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(id)
      }
    }
    const timer = window.setTimeout(enable, 700)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [staticBackground])

  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0.02)
        setOffscreen(!visible)
      },
      { threshold: [0, 0.02, 0.15] }
    )
    io.observe(node)
    return () => io.disconnect()
  }, [])

  const className = [
    'hm-blueprint',
    quiet ? 'hm-blueprint--quiet' : '',
    heroScoped ? 'hm-blueprint--hero' : '',
    staticBackground || reduceMotion || lowEnd ? 'hm-blueprint--static' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const loadCanvas = ready && !staticBackground && !reduceMotion && !lowEnd
  const paused = offscreen

  return (
    <div ref={rootRef} className={className} aria-hidden="true">
      <div className="hm-blueprint__grid" />
      <div className="hm-blueprint__halftone" />
      <div className="hm-blueprint__shapes">
        <span />
        <span />
        <span />
      </div>
      {loadCanvas ? <LazyStageCanvas paused={paused} /> : null}
    </div>
  )
}
