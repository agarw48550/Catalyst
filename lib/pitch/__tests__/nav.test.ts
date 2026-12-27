import { describe, expect, it } from 'vitest'
import { clampSlide, pitchNavFromKey } from '@/lib/pitch/nav'

describe('pitchNavFromKey', () => {
  it('advances with arrows, space, and page keys', () => {
    expect(pitchNavFromKey('ArrowRight')).toBe('next')
    expect(pitchNavFromKey(' ')).toBe('next')
    expect(pitchNavFromKey('PageDown')).toBe('next')
    expect(pitchNavFromKey('ArrowLeft')).toBe('prev')
    expect(pitchNavFromKey('Home')).toBe('first')
    expect(pitchNavFromKey('End')).toBe('last')
    expect(pitchNavFromKey('f')).toBe('fullscreen')
    expect(pitchNavFromKey('Escape')).toBe('exit')
  })

  it('does not steal keys while typing in a demo field', () => {
    expect(pitchNavFromKey('ArrowRight', { tagName: 'INPUT' })).toBeNull()
    expect(pitchNavFromKey(' ', { tagName: 'TEXTAREA' })).toBeNull()
    expect(pitchNavFromKey('Escape', { tagName: 'INPUT' })).toBe('exit')
  })
})

describe('clampSlide', () => {
  it('keeps the index inside the deck', () => {
    expect(clampSlide(-2, 8)).toBe(0)
    expect(clampSlide(3, 8)).toBe(3)
    expect(clampSlide(99, 8)).toBe(7)
    expect(clampSlide(0, 0)).toBe(0)
  })
})
