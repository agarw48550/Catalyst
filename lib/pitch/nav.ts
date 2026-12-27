export type PitchNavAction =
  | 'next'
  | 'prev'
  | 'first'
  | 'last'
  | 'fullscreen'
  | 'exit'
  | null

/** Map presenter keys to deck actions. Ignores typing targets. */
export function pitchNavFromKey(
  key: string,
  target?: { tagName?: string; isContentEditable?: boolean } | null
): PitchNavAction {
  const tag = target?.tagName?.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
    if (key === 'Escape') return 'exit'
    return null
  }

  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case ' ':
    case 'Enter':
      return 'next'
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
      return 'prev'
    case 'Home':
      return 'first'
    case 'End':
      return 'last'
    case 'f':
    case 'F':
      return 'fullscreen'
    case 'Escape':
      return 'exit'
    default:
      return null
  }
}

export function clampSlide(index: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(Math.max(index, 0), total - 1)
}
