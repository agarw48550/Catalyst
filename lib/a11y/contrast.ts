/** WCAG relative luminance helpers for design-token contrast checks. */

export type Oklch = { l: number; c: number; h: number }

/** Parse `oklch(40% 0.014 255)` or `oklch(0.4 0.014 255)`. */
export function parseOklch(value: string): Oklch | null {
  const match = value
    .trim()
    .match(/^oklch\(\s*([0-9.]+)%?\s+([0-9.]+)\s+([0-9.]+)\s*\)$/i)
  if (!match) return null
  let l = Number(match[1])
  if (l > 1) l = l / 100
  return { l, c: Number(match[2]), h: Number(match[3]) }
}

/**
 * Approximate sRGB relative luminance from OKLCH L (good enough for token gates).
 * Uses the WCAG sRGB transfer after treating OKLCH L ≈ perceptual lightness.
 */
export function relativeLuminanceFromOklchL(l: number): number {
  // Map OKLCH L to approximate linear light via sRGB gamma on the L channel.
  const srgb = Math.min(1, Math.max(0, l))
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

export function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

export function contrastFromOklchPair(fg: string, bg: string): number | null {
  const a = parseOklch(fg)
  const b = parseOklch(bg)
  if (!a || !b) return null
  return contrastRatio(relativeLuminanceFromOklchL(a.l), relativeLuminanceFromOklchL(b.l))
}

export const WCAG_AA_BODY = 4.5
export const WCAG_AA_LARGE = 3
