import { ImageResponse } from 'next/og'

export const alt = 'Catalyst — calm career tools for India'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: 72,
          background: '#f4f6f8',
          color: '#1b1f27',
        }}
      >
        <div style={{ fontSize: 28, color: '#1f6b45', fontWeight: 700 }}>Catalyst</div>
        <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, marginTop: 16 }}>
          Build a resume for the job, then practice the interview.
        </div>
        <div style={{ fontSize: 28, marginTop: 24, color: '#3d4654' }}>
          Jobs, internships, resume drafts, and interview practice for students in India.
        </div>
      </div>
    ),
    size
  )
}
