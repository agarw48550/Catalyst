import { describe, expect, it } from 'vitest'
import {
  applyTailorChanges,
  changesFromBulletRewrites,
  changesFromResumeDiff,
  changePairKey,
  isDestructiveFragmentChange,
  isLikelyBullet,
  isLikelyHeading,
  isMarkerOrWhitespaceOnlyChange,
  lineSimilarity,
  pairUnmatchedBySimilarity,
} from '@/lib/resume/tailor-changes'

describe('tailor change helpers', () => {
  it('builds pending changes and applies accept/reject', () => {
    const changes = changesFromBulletRewrites([
      { before: 'Built APIs', after: 'Built TypeScript APIs', why: 'Adds stack' },
    ])
    expect(changes[0].status).toBe('pending')

    const accepted = [{ ...changes[0], status: 'accepted' as const }]
    expect(applyTailorChanges('Intro\nBuilt APIs\nEnd', accepted)).toContain('Built TypeScript APIs')

    const rejected = [{ ...changes[0], status: 'rejected' as const }]
    expect(applyTailorChanges('Intro\nBuilt APIs\nEnd', rejected)).toContain('Built APIs')
    expect(applyTailorChanges('Intro\nBuilt APIs\nEnd', changes)).toContain('Built APIs')
  })
})

describe('similarity pairing for wording cards', () => {
  it('classifies headings vs bullets', () => {
    expect(isLikelyHeading('PROFESSIONAL SUMMARY')).toBe(true)
    expect(isLikelyHeading('Education')).toBe(true)
    expect(isLikelyHeading('• Built a school robotics club website — HTML, CSS, JavaScript')).toBe(false)
    expect(isLikelyBullet('• Built a school robotics club website — HTML, CSS, JavaScript')).toBe(true)
  })

  it('scores related bullets higher than unrelated lines', () => {
    const before = 'School robotics club website — HTML, CSS, JavaScript'
    const related = 'Built the school robotics club website with HTML, CSS, and JavaScript'
    const unrelated = '2025–2027, expected), HL Physics, CSS, JavaScript'
    expect(lineSimilarity(before, related)).toBeGreaterThan(lineSimilarity(before, unrelated))
  })

  it('never pairs a heading with a bullet and drops low-similarity pairs', () => {
    const pairs = pairUnmatchedBySimilarity(
      [
        'PROFESSIONAL SUMMARY',
        '• Built dashboards for campus tools with TypeScript',
        'School robotics club website — HTML, CSS, JavaScript',
      ],
      [
        '• Built TypeScript dashboards for campus tools',
        'Built the school robotics club website with HTML, CSS, JavaScript',
        '2025–2027, expected), HL Physics, CSS, JavaScript',
      ],
    )

    expect(pairs.every((pair) => !(isLikelyHeading(pair.before) && isLikelyBullet(pair.after)))).toBe(true)
    expect(pairs.some((pair) => pair.before.includes('robotics') && pair.after.includes('robotics'))).toBe(true)
    expect(pairs.some((pair) => pair.before === 'PROFESSIONAL SUMMARY')).toBe(false)
    expect(
      pairs.some(
        (pair) =>
          pair.before.includes('robotics') && pair.after.includes('HL Physics'),
      ),
    ).toBe(false)
  })

  it('does not emit wrong teen wording cards from index-shifted diffs', () => {
    const original = `Aanya Mehta
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
School robotics club website — HTML, CSS, JavaScript
• Mentored two classmates on Arduino basics
Skills
HTML, CSS, JavaScript`

    const tailored = `Aanya Mehta
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
Built the school robotics club website with HTML, CSS, and JavaScript
• Mentored two classmates on Arduino basics
Skills
HTML, CSS, JavaScript`

    const changes = changesFromResumeDiff(original, tailored)
    const wording = changes.filter((change) => change.why === 'Wording change from the tailored draft')

    expect(wording).toHaveLength(1)
    expect(wording[0].before).toContain('robotics club website')
    expect(wording[0].after).toContain('robotics club website')
    expect(wording[0].after).not.toMatch(/HL Physics/)

    const accepted = [{ ...wording[0], status: 'accepted' as const }]
    const applied = applyTailorChanges(original, accepted)
    expect(applied).toContain('Built the school robotics club website')
    expect(applied).toContain('IB Diploma (2025–2027, expected), HL Physics')
  })

  it('does not pair an adult dashboard bullet with PROFESSIONAL SUMMARY', () => {
    const original = `Priya Shah
PROFESSIONAL SUMMARY
Backend engineer with TypeScript APIs
Experience
• Built dashboards for campus tools with TypeScript`

    const tailored = `Priya Shah
PROFESSIONAL SUMMARY
Backend engineer focused on TypeScript APIs
Experience
• Built TypeScript dashboards for campus tools`

    const changes = changesFromResumeDiff(original, tailored)
    const wording = changes.filter((change) => change.why === 'Wording change from the tailored draft')

    expect(
      wording.every(
        (change) =>
          !(isLikelyHeading(change.before) && isLikelyBullet(change.after)) &&
          !(isLikelyBullet(change.before) && isLikelyHeading(change.after)),
      ),
    ).toBe(true)
    expect(wording.some((change) => change.before === 'PROFESSIONAL SUMMARY')).toBe(false)
  })
})

describe('destructive fragment and duplicate guards', () => {
  it('detects a short substring fragment that would delete most of a bullet', () => {
    const before =
      '• Built and launched a club website for the robotics team, then wrote the pages by hand and fixed layout bugs on phones.'
    const after = 'then wrote the pages by hand and fixed layout bugs on phones.'
    expect(isDestructiveFragmentChange(before, after)).toBe(true)

    const changes = changesFromResumeDiff(
      `Projects\n${before}`,
      `Projects\n${after}`,
    )
    expect(
      changes.some(
        (change) =>
          change.before.includes('Built and launched a club website') &&
          change.after.includes('then wrote the pages'),
      ),
    ).toBe(false)

    const accepted = [
      {
        id: 'bad',
        before,
        after,
        why: 'Wording change from the tailored draft',
        status: 'accepted' as const,
      },
    ]
    expect(applyTailorChanges(`Projects\n${before}`, accepted)).toContain('Built and launched a club website')
  })

  it('drops marker-only and whitespace-only cards', () => {
    expect(
      isMarkerOrWhitespaceOnlyChange(
        '• Arduino line-following robot for the school fair',
        'Arduino line-following robot for the school fair',
      ),
    ).toBe(true)

    const changes = changesFromResumeDiff(
      'Projects\n• Arduino line-following robot for the school fair',
      'Projects\nArduino line-following robot for the school fair',
    )
    expect(changes).toHaveLength(0)
  })

  it('dedupes the same change with and without a bullet marker', () => {
    expect(
      changePairKey(
        '• Built TypeScript dashboards for campus tools',
        'Built TypeScript dashboards for campus APIs',
      ),
    ).toBe(
      changePairKey(
        'Built TypeScript dashboards for campus tools',
        'Built TypeScript dashboards for campus APIs',
      ),
    )

    const changes = changesFromResumeDiff(
      'Experience\n• Built dashboards for campus tools with TypeScript',
      'Experience\nBuilt TypeScript dashboards for campus tools',
      [
        {
          before: '• Built dashboards for campus tools with TypeScript',
          after: 'Built TypeScript dashboards for campus tools',
          why: 'Clearer stack',
        },
        {
          before: 'Built dashboards for campus tools with TypeScript',
          after: 'Built TypeScript dashboards for campus tools',
          why: 'Clearer stack',
        },
      ],
    )

    const uniqueKeys = new Set(changes.map((change) => changePairKey(change.before, change.after)))
    expect(uniqueKeys.size).toBe(changes.length)
    expect(changes.length).toBeLessThanOrEqual(1)
  })
})
