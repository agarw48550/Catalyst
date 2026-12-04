import { describe, expect, it } from 'vitest'
import { computeKeywordFit, fitBand, tokenizeFitCorpus } from '../fit'

describe('keyword fit', () => {
  it('tokenizes useful words and drops stopwords', () => {
    expect(tokenizeFitCorpus('The senior React engineer builds products')).toEqual([
      'senior',
      'react',
      'engineer',
      'builds',
      'products',
    ])
  })

  it('scores overlap between resume and listing', () => {
    const result = computeKeywordFit({
      query: 'react designer',
      resumeText: 'React designer with Figma and TypeScript experience in Bengaluru',
      job: {
        title: 'Senior React Designer',
        company: 'Paper Co',
        location: 'Bengaluru',
        workplace: 'remote',
        description: 'Design React product flows with Figma and TypeScript.',
      },
    })
    expect(result.score).toBeGreaterThan(30)
    expect(result.matched).toEqual(expect.arrayContaining(['react', 'figma']))
    expect(fitBand(result.score)).toMatch(/mid|high/)
  })

  it('returns zero without resume or query tokens', () => {
    const result = computeKeywordFit({
      job: {
        title: 'Engineer',
        company: 'Acme',
        location: 'Remote',
        workplace: 'remote',
        description: 'Build things',
      },
    })
    expect(result.score).toBe(0)
    expect(fitBand(0)).toBe('low')
  })
})
