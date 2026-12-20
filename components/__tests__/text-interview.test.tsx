/** @vitest-environment jsdom */
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TextInterview } from '../text-interview'

vi.mock('@/lib/i18n/context', () => ({
  useLanguage: () => ({
    t: (key: string) =>
      ({
        'interview.textTitle': 'Text practice',
        'interview.exitText': 'Exit',
        'interview.startText': 'Start text practice',
        'interview.textStarting': 'Starting…',
        'interview.textEmpty': 'Your conversation will show here.',
        'interview.textThinking': 'Thinking…',
        'interview.sendAnswer': 'Send answer',
        'interview.yourAnswer': 'Your answer',
        'interview.interviewer': 'Interviewer',
        'interview.you': 'You',
        'interview.textTimeout': 'Text practice took too long to start. Check your connection, then retry.',
        'interview.textFailed': 'Text practice could not continue. Please try again.',
        'interview.retry': 'Retry',
        'interview.endAndFeedback': 'End & get feedback',
        'interview.endOffer': 'You have answered several questions. End now to get coaching feedback.',
        'interview.reportTitle': 'Interview report',
        'interview.generatingReport': 'Generating your coaching report from the transcript...',
        'interview.reportFallback': 'This is a generic starter report because a personal coaching report could not be generated. Retry for a fuller review.',
        'interview.reportTimeout': 'The coaching report took too long. Retry to generate it again.',
        'interview.topics': 'What you talked about',
        'interview.strengths': 'What went well',
        'interview.gaps': 'Gaps / holes',
        'interview.improvements': 'How to improve',
        'apiError.TEXT_INTERVIEW_FAILED': 'Text practice could not continue. Please try again.',
        'apiError.REPORT_FAILED': 'Failed to generate interview report.',
      })[key] || key,
    lang: 'en',
  }),
}))

describe('TextInterview', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ reply: 'Hello — tell me about a project you led.' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('auto-starts and posts to /api/interview/text-turn without AbortSignal.timeout', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout')
    render(
      <TextInterview
        applicationId="app-1"
        jobRole="Design Intern"
        company="Acme"
        language="en"
        onExit={() => undefined}
        autoStart
      />
    )

    await waitFor(() => {
      expect(fetch).toHaveBeenCalled()
    })
    const call = vi.mocked(fetch).mock.calls[0]
    expect(String(call[0])).toContain('/api/interview/text-turn')
    const init = call[1] as RequestInit
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(timeoutSpy).not.toHaveBeenCalled()
    timeoutSpy.mockRestore()
    await screen.findByText(/tell me about a project/i)
  })

  it('shows a friendly timeout message and Retry instead of raw signal timed out', async () => {
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          const err = new Error('signal timed out')
          err.name = 'TimeoutError'
          reject(err)
        })
    )

    render(
      <TextInterview
        applicationId="app-1"
        jobRole="Design Intern"
        company="Acme"
        language="en"
        onExit={() => undefined}
        autoStart
      />
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(/took too long to start/i)
    expect(screen.queryByText(/signal timed out/i)).toBeNull()
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  })

  it('still posts the first turn after a Strict Mode remount', async () => {
    render(
      <StrictMode>
        <TextInterview
          applicationId="app-1"
          jobRole="Design Intern"
          company="Acme"
          language="en"
          onExit={() => undefined}
          autoStart
        />
      </StrictMode>
    )
    await screen.findByText(/tell me about a project/i)
    expect(fetch).toHaveBeenCalled()
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain('/api/interview/text-turn')
  })

  it('ends practice and shows a coaching report', async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/interview/report')) {
        return new Response(
          JSON.stringify({
            fallback: false,
            report: {
              summary: 'You explained a classroom project clearly.',
              topicsDiscussed: ['Project work'],
              strengths: ['Clear example'],
              gaps: ['Add numbers'],
              improvements: ['Use a STAR story'],
              overallScore: 72,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return new Response(JSON.stringify({ reply: 'Hello — tell me about a project you led.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    render(
      <TextInterview
        applicationId="app-1"
        jobRole="Design Intern"
        company="Acme"
        language="en"
        onExit={() => undefined}
        autoStart
      />
    )
    await screen.findByText(/tell me about a project/i)
    fireEvent.change(screen.getByLabelText(/your answer/i), {
      target: { value: 'I led a poster redesign for a school club.' },
    })
    fireEvent.click(screen.getByRole('button', { name: /send answer/i }))
    await screen.findByRole('button', { name: /end & get feedback/i })
    fireEvent.click(screen.getByRole('button', { name: /end & get feedback/i }))
    expect(await screen.findByText(/explained a classroom project/i)).toBeTruthy()
    expect(screen.getByText('72/100')).toBeTruthy()
  })
})
