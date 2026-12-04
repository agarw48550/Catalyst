'use client'

import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'

type RevealTag = 'div' | 'section' | 'article' | 'li' | 'header'

export function ScrollReveal({
  children,
  className = '',
  as: Tag = 'div',
  delay = 0,
  ...rest
}: {
  children: ReactNode
  className?: string
  as?: RevealTag
  delay?: number
} & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || typeof IntersectionObserver === 'undefined') {
      node.classList.add('is-in')
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.16, rootMargin: '0px 0px -8% 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <Tag
      ref={ref as never}
      className={`hm-scroll-reveal ${className}`.trim()}
      style={{ ['--reveal-delay' as string]: `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  )
}
