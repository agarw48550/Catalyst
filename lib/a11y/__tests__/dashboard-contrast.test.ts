import { describe, expect, it } from 'vitest'
import { WCAG_AA_BODY, WCAG_AA_LARGE, contrastRatio } from '../contrast'

/** Relative luminance from sRGB channel 0–1 */
function srgbLum(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function hslToLum(h: number, sPct: number, lPct: number): number {
  const s = sPct / 100
  const l = lPct / 100
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = h / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0]
  else if (hp < 2) [r, g, b] = [x, c, 0]
  else if (hp < 3) [r, g, b] = [0, c, x]
  else if (hp < 4) [r, g, b] = [0, x, c]
  else if (hp < 5) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const m = l - c / 2
  return srgbLum(r + m) * 0.2126 + srgbLum(g + m) * 0.7152 + srgbLum(b + m) * 0.0722
}

function contrastHsl(
  fg: [number, number, number],
  bg: [number, number, number]
): number {
  return contrastRatio(hslToLum(...fg), hslToLum(...bg))
}

/** Mirrors app/globals.css shell tokens. */
const light = {
  background: [220, 16, 97] as [number, number, number],
  foreground: [222, 22, 12] as [number, number, number],
  card: [0, 0, 100] as [number, number, number],
  cardForeground: [222, 22, 12] as [number, number, number],
  mutedForeground: [222, 12, 32] as [number, number, number],
  primary: [84, 78, 48] as [number, number, number],
  primaryForeground: [222, 22, 10] as [number, number, number],
  border: [220, 12, 78] as [number, number, number],
}

const dark = {
  background: [222, 16, 9] as [number, number, number],
  foreground: [40, 20, 96] as [number, number, number],
  card: [222, 14, 13] as [number, number, number],
  cardForeground: [40, 20, 96] as [number, number, number],
  mutedForeground: [40, 10, 78] as [number, number, number],
  primary: [84, 72, 48] as [number, number, number],
  primaryForeground: [222, 22, 8] as [number, number, number],
}

describe('dashboard theme token contrast (WCAG AA)', () => {
  it('light mode pairs meet AA body contrast', () => {
    expect(contrastHsl(light.foreground, light.background)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(light.cardForeground, light.card)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(light.mutedForeground, light.background)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(light.mutedForeground, light.card)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(light.primaryForeground, light.primary)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
  })

  it('dark mode pairs meet AA body contrast', () => {
    expect(contrastHsl(dark.foreground, dark.background)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(dark.cardForeground, dark.card)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(dark.mutedForeground, dark.background)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(dark.mutedForeground, dark.card)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
    expect(contrastHsl(dark.primaryForeground, dark.primary)).toBeGreaterThanOrEqual(WCAG_AA_BODY)
  })

  it('headings meet AA large-text contrast', () => {
    expect(contrastHsl(light.foreground, light.background)).toBeGreaterThanOrEqual(WCAG_AA_LARGE)
    expect(contrastHsl(dark.foreground, dark.background)).toBeGreaterThanOrEqual(WCAG_AA_LARGE)
  })
})
