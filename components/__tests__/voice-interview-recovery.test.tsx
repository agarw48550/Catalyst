import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { VoiceInterview } from '../voice-interview'

vi.mock('@/lib/i18n/context', async () => {
  const { translations } = await import('@/lib/i18n/translations')
  return {
    useLanguage: () => ({
      lang: 'en',
      t: (key: string) => (translations.en as Record<string, string>)[key] || key,
    }),
  }
})

class MockWebSocket {
  static OPEN = 1
  static instances: MockWebSocket[] = []

  readyState = MockWebSocket.OPEN
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null

  constructor(public url: string) {
    MockWebSocket.instances.push(this)
  }

  send(payload: string) {
    this.sent.push(payload)
  }

  close() {
    this.readyState = 3
  }

  open() {
    this.onopen?.()
  }

  message(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) })
  }

  disconnect(code = 1006, reason = 'network lost') {
    this.readyState = 3
    this.onclose?.({ code, reason })
  }
}

const stream = {
  getTracks: () => [{ stop: vi.fn() }],
  getAudioTracks: () => [{ enabled: true }],
} as unknown as MediaStream

class MockAudioContext {
  state = 'running'
  destination = {}
  createMediaStreamSource = () => ({ connect: vi.fn() })
  createAnalyser = () => ({
    fftSize: 0,
    frequencyBinCount: 4,
    getByteFrequencyData: vi.fn(),
  })
  createScriptProcessor = () => ({ connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null })
  createGain = () => ({ connect: vi.fn(), gain: { value: 1 } })
  createBuffer = () => ({ getChannelData: () => new Float32Array(1) })
  createBufferSource = () => ({ connect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null, buffer: null })
  resume = vi.fn().mockResolvedValue(undefined)
  close = vi.fn().mockResolvedValue(undefined)
}

function sessionResponse() {
  return {
    ok: true,
    json: async () => ({
      authToken: 'auth_tokens/test-token',
      websocketUrl: 'wss://live.example.test/ws',
      model: 'gemini-live',
      systemInstruction: 'Interview the candidate for this role.',
      sessionId: 'session-1',
      language: 'en',
      pace: 'normal',
      customVocabulary: [],
    }),
  }
}

function renderInterview() {
  return render(
    <VoiceInterview
      applicationId="app-1"
      jobRole="Engineer"
      company="Catalyst"
      difficulty="normal"
      onComplete={vi.fn()}
    />,
  )
}

async function startAndConnect() {
  fireEvent.click(screen.getByRole('button', { name: /start interview/i }))
  await waitFor(() => expect(MockWebSocket.instances).toHaveLength(1))
  const ws = MockWebSocket.instances[0]
  act(() => {
    ws.open()
    ws.message({ setupComplete: {} })
  })
  await screen.findByText('Interview started')
  return ws
}

describe('VoiceInterview session recovery', () => {
  beforeEach(() => {
    MockWebSocket.instances = []
    vi.stubGlobal('WebSocket', MockWebSocket)
    vi.stubGlobal('AudioContext', MockAudioContext)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    })
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      if (url === '/api/interview/voice-session') return sessionResponse()
      if (url === '/api/interview/report') {
        return {
          ok: true,
          json: async () => ({
            report: {
              summary: 'Summary',
              topicsDiscussed: [],
              strengths: [],
              gaps: [],
              improvements: [],
              overallScore: 75,
            },
          }),
        }
      }
      return { ok: true, json: async () => ({}) }
    }))
  })

  it('reconnects with the same setup and a transcript resume prompt', async () => {
    renderInterview()
    const first = await startAndConnect()
    act(() => {
      first.message({
        serverContent: {
          outputTranscription: { text: 'Tell me about your experience.' },
          turnComplete: true,
        },
      })
      first.disconnect()
    })

    await screen.findByText('Reconnecting...')
    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(2))
    const second = MockWebSocket.instances[1]
    act(() => {
      second.open()
      second.message({ setupComplete: {} })
    })

    const firstSetup = JSON.parse(first.sent[0])
    const secondSetup = JSON.parse(second.sent[0])
    expect(secondSetup.setup.systemInstruction).toEqual(firstSetup.setup.systemInstruction)
    expect(second.sent.map((payload) => JSON.parse(payload))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          clientContent: expect.objectContaining({
            turns: [expect.objectContaining({
              parts: [expect.objectContaining({
                text: expect.stringMatching(/resume[\s\S]*Tell me about your experience/i),
              })],
            })],
          }),
        }),
      ]),
    )
  })

  it('finishes through the report path after two reconnect attempts fail', async () => {
    renderInterview()
    const first = await startAndConnect()
    act(() => {
      first.message({
        serverContent: {
          outputTranscription: { text: 'I enjoy solving customer problems.' },
          turnComplete: true,
        },
      })
    })
    await screen.findByText('I enjoy solving customer problems.')
    act(() => first.disconnect())

    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(2))
    act(() => {
      MockWebSocket.instances[1].open()
      MockWebSocket.instances[1].disconnect()
    })
    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(3))
    act(() => {
      MockWebSocket.instances[2].open()
      MockWebSocket.instances[2].disconnect()
    })

    await screen.findByText('Interview complete')
    expect(fetch).toHaveBeenCalledWith(
      '/api/interview/report',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(MockWebSocket.instances).toHaveLength(3)
  })

  it('retries reconnect setup errors twice, then finishes through the report path', async () => {
    renderInterview()
    const first = await startAndConnect()
    act(() => {
      first.message({
        serverContent: {
          outputTranscription: { text: 'My answer should be included in the report.' },
          turnComplete: true,
        },
      })
      first.disconnect()
    })

    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(2))
    act(() => {
      MockWebSocket.instances[1].open()
      MockWebSocket.instances[1].message({ error: { message: 'Reconnect setup failed' } })
    })

    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(3))
    act(() => {
      MockWebSocket.instances[2].open()
      MockWebSocket.instances[2].message({ error: { message: 'Reconnect setup failed again' } })
    })

    await screen.findByText('Interview complete')
    expect(fetch).toHaveBeenCalledWith(
      '/api/interview/report',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(MockWebSocket.instances).toHaveLength(3)
  })

  it('does not reconnect when the user ends the interview', async () => {
    renderInterview()
    const ws = await startAndConnect()
    fireEvent.click(screen.getByRole('button', { name: /end interview/i }))
    act(() => ws.disconnect(1000, 'closed by user'))

    await screen.findByText('Interview complete')
    expect(MockWebSocket.instances).toHaveLength(1)
  })
})
