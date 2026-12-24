import { describe, expect, it } from 'vitest'
import { looksLikeJobDescription, looksLikeResume } from '@/lib/resume/looks-like-resume'
import { groundedSkills, stripInventedResumeFacts } from '@/lib/resume/truth-guard'

const source = `Asha Rao
asha@example.com
School student
Education
Class 12, National Public School
Skills
Python, HTML
Projects
School science fair website`

describe('resume truth guard', () => {
  it('strips skills, tools, and numbers that are not in the source resume', () => {
    const tailored = `Asha Rao
Skills
Python, HTML, C++ (Arduino), Arduino IDE, VS Code
Projects
School science fair website
• Built a full-stack club website for 80+ users
• Shipped an autonomous robot`
    const cleaned = stripInventedResumeFacts(source, tailored)
    expect(cleaned).toContain('Python')
    expect(cleaned).toContain('School science fair website')
    expect(cleaned).not.toMatch(/Arduino|VS Code|80\+|full-stack club|autonomous robot/i)
  })

  it('strips invented tools when skills share the heading line', () => {
    const cleaned = stripInventedResumeFacts(
      source,
      'Asha Rao\nSkills: Python, HTML, C++, Arduino IDE, VS Code\nBuilt a school notice board',
    )
    expect(cleaned).toMatch(/Python/)
    expect(cleaned).not.toMatch(/C\+\+|Arduino|VS Code/)
  })

  it('keeps only matched skills that appear in the source', () => {
    expect(groundedSkills(source, ['Python', 'Arduino IDE', 'VS Code'])).toEqual(['Python'])
  })
})

describe('resume input gates', () => {
  it('rejects greetings and accepts a short real resume', () => {
    expect(looksLikeResume('hi')).toBe(false)
    expect(looksLikeResume('asdf')).toBe(false)
    expect(looksLikeResume(source)).toBe(true)
    expect(looksLikeJobDescription('lol')).toBe(false)
    expect(
      looksLikeJobDescription('We are hiring a software intern to help with Python and HTML pages.'),
    ).toBe(true)
  })
})
