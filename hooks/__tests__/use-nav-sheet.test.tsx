import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useNavSheet, collectInertTargets } from '../use-nav-sheet'

function Fixture() {
  const { menuOpen, toggleMenu, menuBtnRef, sheetRef, menuId } = useNavSheet({
    menuId: 'test-nav-sheet',
  })
  return (
    <>
      <a href="#main-content">Skip</a>
      <header>
        <a href="/about" className="hm-nav__brand">
          Catalyst
        </a>
        <button type="button">Language</button>
        <button
          ref={menuBtnRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={toggleMenu}
        >
          Menu
        </button>
        <div ref={sheetRef} id={menuId} hidden={!menuOpen}>
          <a href="/about">About</a>
          <a href="/jobs">Jobs</a>
        </div>
      </header>
      <main id="main-content">
        <a href="/features">Features</a>
      </main>
      <footer>
        <a href="/auth/login">Login</a>
      </footer>
    </>
  )
}

describe('collectInertTargets', () => {
  it('inerts skip, brand, language, main, and footer while keeping sheet and close', () => {
    const { container } = render(<Fixture />)
    const sheet = container.querySelector('#test-nav-sheet') as HTMLElement
    const menuBtn = screen.getByRole('button', { name: 'Menu' })
    const inerted = collectInertTargets([sheet, menuBtn], document.body)
    const labels = inerted.map((el) => (el.textContent || el.tagName).slice(0, 24))
    expect(inerted.some((el) => el.tagName === 'A' && el.getAttribute('href') === '#main-content')).toBe(
      true
    )
    expect(inerted.some((el) => el.classList.contains('hm-nav__brand'))).toBe(true)
    expect(inerted.some((el) => el.textContent === 'Language')).toBe(true)
    expect(inerted.some((el) => el.id === 'main-content')).toBe(true)
    expect(inerted.some((el) => el.tagName === 'FOOTER')).toBe(true)
    expect(inerted).not.toContain(sheet)
    expect(inerted).not.toContain(menuBtn)
    expect(labels.length).toBeGreaterThan(3)
  })
})

describe('useNavSheet', () => {
  it('sets inert on sheet siblings, locks body scroll, and cycles Tab inside the sheet', () => {
    render(<Fixture />)
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.documentElement.style.scrollbarGutter).toBe('stable')
    expect(document.getElementById('main-content')).toHaveAttribute('inert')
    expect(screen.getByText('Skip').closest('a')).toHaveAttribute('inert')
    expect(screen.getByRole('link', { name: 'Catalyst' })).toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Language' })).toHaveAttribute('inert')
    expect(screen.getByRole('link', { name: 'Login' }).closest('footer')).toHaveAttribute('inert')

    const about = screen.getByRole('link', { name: 'About' })
    const jobs = screen.getByRole('link', { name: 'Jobs' })
    const menuBtn = screen.getByRole('button', { name: 'Menu' })
    about.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(jobs).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(menuBtn).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(about).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(menuBtn).toHaveFocus()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.documentElement.style.overflow).toBe('')
    expect(document.body.style.overflow).toBe('')
  })
})
