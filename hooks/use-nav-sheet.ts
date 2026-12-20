'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function queryFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  )
}

/**
 * Inert every sibling along the path from body → sheet/close button.
 * That covers skip links, header controls (except close), main, and footer.
 */
export function collectInertTargets(
  keep: Array<HTMLElement | null | undefined>,
  root: HTMLElement = document.body,
): HTMLElement[] {
  const keepSet = new Set(keep.filter((el): el is HTMLElement => Boolean(el)))
  if (keepSet.size === 0) return []

  const out: HTMLElement[] = []
  const visit = (parent: HTMLElement) => {
    for (const child of Array.from(parent.children) as HTMLElement[]) {
      if (keepSet.has(child)) continue
      let holdsKeep = false
      for (const el of keepSet) {
        if (child.contains(el)) {
          holdsKeep = true
          break
        }
      }
      if (holdsKeep) {
        visit(child)
        continue
      }
      out.push(child)
    }
  }
  visit(root)
  return out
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

    const inerted = collectInertTargets([sheetRef.current, menuBtnRef.current])
    for (const el of inerted) {
      el.setAttribute('inert', '')
    }

    // Lock background scroll while the sheet is open (wheel + touch).
    const html = document.documentElement
    const body = document.body
    const prevHtmlOverflow = html.style.overflow
    const prevBodyOverflow = body.style.overflow
    const prevHtmlGutter = html.style.scrollbarGutter
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    html.style.scrollbarGutter = 'stable'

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
      // Close button is the last stop so Shift+Tab from the first sheet link lands on it.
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

      // Always cycle inside the trap — native order would otherwise reach language/footer.
      event.preventDefault()
      const active = document.activeElement
      const idx = active instanceof HTMLElement ? focusables.indexOf(active) : -1
      if (event.shiftKey) {
        const next = idx <= 0 ? focusables.length - 1 : idx - 1
        focusables[next]?.focus()
      } else {
        const next = idx < 0 || idx >= focusables.length - 1 ? 0 : idx + 1
        focusables[next]?.focus()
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
      html.style.overflow = prevHtmlOverflow
      body.style.overflow = prevBodyOverflow
      html.style.scrollbarGutter = prevHtmlGutter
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
