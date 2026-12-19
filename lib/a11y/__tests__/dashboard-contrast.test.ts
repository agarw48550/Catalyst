import { describe, expect, it } from 'vitest'
import {
  WCAG_AA_BODY,
  WCAG_AA_LARGE,
  contrastFromOklchPair,
  parseOklch,
} from '../contrast'

/** Mirror of light/dark Hum tokens used by the signed-in shell (app/tokens.css). */
const light = {
  paper: 'oklch(97% 0.012 95)',
  card: 'oklch(99% 0.004 95)',
  ink: 'oklch(20% 0.014 255)',
  ink2: 'oklch(28% 0.014 255)',
  muted: 'oklch(40% 0.014 255)',
  mintDeep: 'oklch(42% 0.11 155)',
  accentInk: 'oklch(20% 0.014 255)',
  accent: 'oklch(87% 0.175 96)',
}

const dark = {
  paper: 'oklch(17% 0.012 255)',
  card: 'oklch(22% 0.012 255)',
  ink: 'oklch(96% 0.008 95)',
  ink2: 'oklch(88% 0.01 95)',
  muted: 'oklch(78% 0.012 95)',
  mintDeep: 'oklch(82% 0.1 155)',
  accentInk: 'oklch(18% 0.014 255)',
  accent: 'oklch(84% 0.16 96)',
}

function expectAaBody(fg: string, bg: string, label: string) {
  const ratio = contrastFromOklchPair(fg, bg)
  expect(ratio, label).not.toBeNull()
  expect(ratio!, `${label} ratio ${ratio}`).toBeGreaterThanOrEqual(WCAG_AA_BODY)
}

function expectAaLarge(fg: string, bg: string, label: string) {
  const ratio = contrastFromOklchPair(fg, bg)
  expect(ratio, label).not.toBeNull()
  expect(ratio!, `${label} ratio ${ratio}`).toBeGreaterThanOrEqual(WCAG_AA_LARGE)
}

describe('dashboard Hum token contrast (WCAG AA)', () => {
  it('parses oklch token strings', () => {
    expect(parseOklch(light.ink)).toEqual({ l: 0.2, c: 0.014, h: 255 })
    expect(parseOklch(dark.paper)?.l).toBeCloseTo(0.17, 5)
  })

  it('meets AA body contrast for light-mode shell text on paper/card', () => {
    expectAaBody(light.ink, light.paper, 'ink on paper')
    expectAaBody(light.ink, light.card, 'ink on card')
    expectAaBody(light.ink2, light.paper, 'ink-2 on paper')
    expectAaBody(light.muted, light.paper, 'muted on paper')
    expectAaBody(light.muted, light.card, 'muted on card')
    expectAaBody(light.mintDeep, light.paper, 'mint-deep kicker on paper')
    expectAaBody(light.accentInk, light.accent, 'accent-ink on accent button')
  })

  it('meets AA body contrast for dark-mode shell text on paper/card', () => {
    expectAaBody(dark.ink, dark.paper, 'ink on paper')
    expectAaBody(dark.ink, dark.card, 'ink on card')
    expectAaBody(dark.ink2, dark.paper, 'ink-2 on paper')
    expectAaBody(dark.muted, dark.paper, 'muted on paper')
    expectAaBody(dark.muted, dark.card, 'muted on card')
    expectAaBody(dark.mintDeep, dark.paper, 'mint-deep kicker on paper')
    expectAaBody(dark.accentInk, dark.accent, 'accent-ink on accent button')
  })

  it('meets AA large-text contrast for headings (≥3:1)', () => {
    expectAaLarge(light.ink, light.paper, 'light heading')
    expectAaLarge(dark.ink, dark.paper, 'dark heading')
  })
})
