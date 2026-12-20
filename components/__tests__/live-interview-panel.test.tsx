import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const voiceInterviewProps = vi.fn()

vi.mock('@/components/voice-interview', () => ({
  VoiceInterview: (props: unknown) => {
    voiceInterviewProps(props)
    return <div>Voice interview</div>
  },
}))

vi.mock('@/components/text-interview', () => ({
  TextInterview: () => <div>Text interview</div>,
}))

vi.mock('@/lib/i18n/context', () => ({
  LANG_CYCLE: ['en', 'hi', 'mr', 'or'],
  LANG_LABELS: { en: 'English', hi: 'Hindi', mr: 'Marathi', or: 'Odia' },
  useLanguage: () => ({ t: (key: string) => key }),
}))

import { LiveInterviewPanel } from '../live-interview-panel'

describe('LiveInterviewPanel pace control', () => {
  beforeEach(() => {
    voiceInterviewProps.mockClear()
  })

  it('defaults the interview pace to normal', () => {
    render(
      <LiveInterviewPanel applicationId="app-1" jobTitle="Engineer" company="Catalyst" />,
    )

    expect(screen.getByRole('radio', { name: 'apps.interviewPaceNormal' })).toBeChecked()
  })

  it('passes the selected pace to VoiceInterview', () => {
    render(
      <LiveInterviewPanel applicationId="app-1" jobTitle="Engineer" company="Catalyst" />,
    )

    fireEvent.click(screen.getByRole('radio', { name: 'interview.modeVoice' }))
    fireEvent.click(screen.getByRole('radio', { name: 'apps.interviewPaceFast' }))
    fireEvent.click(screen.getByRole('button', { name: 'apps.startInterview' }))

    expect(voiceInterviewProps).toHaveBeenCalledWith(
      expect.objectContaining({ pace: 'fast' }),
    )
  })
})
