import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockMaybeSingle, mockUpsert } = vi.hoisted(() => ({
  mockMaybeSingle: vi.fn(),
  mockUpsert: vi.fn(),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: vi.fn().mockResolvedValue('user_test'),
  createSupabaseServerClient: vi.fn(async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockMaybeSingle,
        }),
      }),
      upsert: (row: { resume_text?: string; structured_json?: unknown }) => {
        mockUpsert(row)
        return {
          select: () => ({
            single: vi.fn().mockResolvedValue({
              data: {
                resume_text: row.resume_text,
                structured_json: row.structured_json ?? null,
                updated_at: '2026-01-01T00:00:00.000Z',
              },
              error: null,
            }),
          }),
        }
      },
    }),
  })),
}))

import { PUT } from '../master/route'

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/resume/master', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

const resumeText = `Priya Shah
priya@example.com
Education
B.Des Interaction Design
Skills
Figma, research
Experience
Design club lead — built posters for campus events.`

describe('PUT /api/resume/master structured', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockMaybeSingle.mockResolvedValue({ data: null, error: null })
  })

  it('rejects unknown structured keys with 400 (strict)', async () => {
    const response = await PUT(
      makeRequest({
        resumeText,
        structured: {
          contact: {
            fullName: 'Priya Shah',
            email: 'priya@example.com',
            phone: '+91 98765 43210',
            location: 'Bengaluru',
            linkedin: '',
          },
          summary: 'Design student',
          education: [{ school: 'NID', degree: 'B.Des', year: '2026' }],
          skills: ['Figma'],
          unexpectedBlob: { hack: true },
        },
      }),
    )
    const payload = await response.json()
    expect(response.status).toBe(400)
    expect(payload.errorCode).toBe('INVALID_INPUT')
    expect(mockUpsert).not.toHaveBeenCalled()
  })
})
