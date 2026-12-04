'use client'

import { useEffect, useRef } from 'react'

/**
 * Focal hero: layered resume paper with pointer tilt and scroll drift.
 * CSS-only — no WebGL. Reduced-motion keeps a still stack.
 */
export function PaperStage() {
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const onScroll = () => {
      const progress = Math.min(1, window.scrollY / Math.max(1, window.innerHeight * 0.65))
      stage.style.setProperty('--scroll-y', `${(-12 * progress).toFixed(1)}px`)
      stage.style.setProperty('--scroll-rot', `${(4 * progress).toFixed(2)}deg`)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  function tilt(event: React.PointerEvent<HTMLDivElement>) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    event.currentTarget.style.setProperty('--tilt-y', `${(x * 10).toFixed(2)}deg`)
    event.currentTarget.style.setProperty('--tilt-x', `${(y * -7).toFixed(2)}deg`)
  }

  function resetTilt(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.setProperty('--tilt-x', '6deg')
    event.currentTarget.style.setProperty('--tilt-y', '-12deg')
  }

  return (
    <div
      ref={stageRef}
      className="hm-stage"
      onPointerMove={tilt}
      onPointerLeave={resetTilt}
      aria-hidden="true"
    >
      <div className="hm-stage__rig">
        <div className="hm-sheet hm-sheet--back" />
        <div className="hm-sheet hm-sheet--mint" />
        <article className="hm-sheet hm-sheet--front">
          <div className="hm-sheet__mark" />
          <p className="hm-sheet__kicker">Resume</p>
          <h3 className="hm-sheet__name">Aanya Mehta</h3>
          <p className="hm-sheet__role">Product designer · Bengaluru</p>
          <div className="hm-sheet__rule" />
          <p className="hm-sheet__section">Experience</p>
          <p className="hm-sheet__line-text">Lead designer, Paperfold — resume and interview flows</p>
          <p className="hm-sheet__line-text">Shipped ATS-friendly exports with calm coaching cues</p>
          <p className="hm-sheet__section">Skills</p>
          <p className="hm-sheet__line-text">Figma · Research · TypeScript · Accessibility</p>
          <div className="hm-sheet__accent" />
        </article>
      </div>
    </div>
  )
}
