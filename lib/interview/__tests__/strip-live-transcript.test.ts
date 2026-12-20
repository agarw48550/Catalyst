import { describe, expect, it } from 'vitest'
import {
  filterLiveTranscriptScript,
  sanitizeLiveTranscriptChunk,
  stripLiveTranscriptToolXml,
} from '../strip-live-transcript'

describe('stripLiveTranscriptToolXml', () => {
  it('removes metadata blocks', () => {
    const input = 'Hello <metadata>{"q":1}</metadata> world'
    expect(stripLiveTranscriptToolXml(input)).toBe('Hello  world')
  })

  it('removes function_call and tool_call blocks', () => {
    const input = 'Thanks.<tool_call>update</tool_call> Next? <function_call name="x"/> Done'
    expect(stripLiveTranscriptToolXml(input)).toBe('Thanks. Next?  Done')
  })

  it('strips orphan opening tags', () => {
    expect(stripLiveTranscriptToolXml('Hi <metadata>there')).toBe('Hi there')
  })
})

describe('filterLiveTranscriptScript', () => {
  it('keeps Devanagari and Latin for Hindi', () => {
    const input = 'नमस्ते Google — 2024! ழ'
    expect(filterLiveTranscriptScript(input, 'hi')).toBe('नमस्ते Google — 2024!')
  })

  it('keeps Odia script and ASCII names', () => {
    const input = 'ନମସ୍କାର TCS!'
    expect(filterLiveTranscriptScript(input, 'or')).toBe('ନମସ୍କାର TCS!')
  })

  it('keeps Tamil script', () => {
    const input = 'வணக்கம் Python'
    expect(filterLiveTranscriptScript(input, 'ta')).toBe('வணக்கம் Python')
  })

  it('keeps Arabic script', () => {
    const input = 'مرحبا AWS'
    expect(filterLiveTranscriptScript(input, 'ar')).toBe('مرحبا AWS')
  })

  it('leaves English unchanged', () => {
    const input = 'Hello 世界'
    expect(filterLiveTranscriptScript(input, 'en')).toBe('Hello 世界')
  })
})

describe('sanitizeLiveTranscriptChunk', () => {
  it('strips tool XML then filters script', () => {
    const input = '<metadata>x</metadata>नमस्ते ழ'
    expect(sanitizeLiveTranscriptChunk(input, 'hi')).toBe('नमस्ते')
  })
})