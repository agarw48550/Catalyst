'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function queryFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  )
}

function resolveInertTargets(menuBtn: HTMLButtonElement | null): HTMLElement[] {
  const mainContent = document.getElementById('main-content')
  if (mainContent) return [mainContent]

  const header = menuBtn?.closest('header')
  if (header?.parentElement) {
    const siblings = Array.from(header.parentElement.children).filter(
      (el) => el !== header && el instanceof HTMLElement,
    ) as HTMLElement[]
    if (siblings.length > 0) return siblings
  }

  const main = document.querySelector('main')
  return main instanceof HTMLElement ? [main] : []
}

export type UseNavSheetOptions = {
  menuId: string
}

export function useNavSheet({ menuId }: UseNavSheetOptions) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuBtnRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), [])

  useEffect(() => {
    const close = () => setMenuOpen(false)
    window.addEventListener('resize', close)
    window.addEventListener('orientationchange', close)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('orientationchange', close)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return

    const inerted = resolveInertTargets(menuBtnRef.current)
    for (const el of inerted) {
      el.setAttribute('inert', '')
    }

    const frame = requestAnimationFrame(() => {
      const sheet = sheetRef.current
      if (!sheet) return
      const firstLink = sheet.querySelector<HTMLElement>('a[href]')
      firstLink?.focus()
    })

    const getTrapFocusables = (): HTMLElement[] => {
      const sheet = sheetRef.current
      const btn = menuBtnRef.current
      const inSheet = sheet ? queryFocusables(sheet) : []
      const list = [...inSheet]
      if (btn && !list.includes(btn)) list.push(btn)
      return list
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setMenuOpen(false)
        queueMicrotask(() => menuBtnRef.current?.focus())
        return
      }

      if (event.key !== 'Tab') return

      const focusables = getTrapFocusables()
      if (focusables.length === 0) return

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement

      if (event.shiftKey) {
        if (active === first || (active instanceof HTMLElement && !focusables.includes(active))) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || (active instanceof HTMLElement && !focusables.includes(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    const isInsideChrome = (target: Node | null) => {
      if (!target) return false
      const btn = menuBtnRef.current
      const sheet = sheetRef.current
      return Boolean(btn?.contains(target) || sheet?.contains(target))
    }

    const onPointerDown = (event: PointerEvent) => {
      if (isInsideChrome(event.target as Node)) return
      setMenuOpen(false)
    }

    const onClick = (event: MouseEvent) => {
      if (isInsideChrome(event.target as Node)) return
      setMenuOpen(false)
    }

    window.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('click', onClick, true)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('click', onClick, true)
      for (const el of inerted) {
        el.removeAttribute('inert')
      }
    }
  }, [menuOpen])

  return {
    menuOpen,
    setMenuOpen,
    closeMenu,
    toggleMenu,
    menuBtnRef,
    sheetRef,
    menuId,
  }
}