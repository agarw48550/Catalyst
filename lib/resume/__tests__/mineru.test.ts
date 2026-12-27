/** @vitest-environment node */
import { deflateRawSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractResumeWithMineru } from '@/lib/resume/mineru'

function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (const byte of buf) {
    crc ^= byte
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function zipMarkdown(markdown: string): Uint8Array {
  const uncompressed = Buffer.from(markdown, 'utf8')
  const compressed = deflateRawSync(uncompressed)
  const nameBuf = Buffer.from('full.md', 'utf8')
  const crc = crc32(uncompressed)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(compressed.length, 18)
  local.writeUInt32LE(uncompressed.length, 22)
  local.writeUInt16LE(nameBuf.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt16LE(8, 10)
  central.writeUInt32LE(crc, 16)
  central.writeUInt32LE(compressed.length, 20)
  central.writeUInt32LE(uncompressed.length, 24)
  central.writeUInt16LE(nameBuf.length, 28)
  const localFull = Buffer.concat([local, nameBuf, compressed])
  const centralFull = Buffer.concat([central, nameBuf])
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(1, 8)
  eocd.writeUInt16LE(1, 10)
  eocd.writeUInt32LE(centralFull.length, 12)
  eocd.writeUInt32LE(localFull.length, 16)
  return Buffer.concat([localFull, centralFull, eocd])
}

describe('extractResumeWithMineru', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    process.env.MINERU_API_TOKEN = 'test-token'
    delete process.env.MINERU_API_URL
    process.env.MINERU_TIMEOUT_MS = '8000'
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    delete process.env.MINERU_API_TOKEN
    delete process.env.MINERU_TIMEOUT_MS
    vi.restoreAllMocks()
  })

  it('uploads a PDF, polls the hosted task, and returns cleaned markdown text', async () => {
    const zip = zipMarkdown('# Jane Doe\n\n## Experience\nSoftware intern building campus tools for students.')
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/v4/file-urls/batch')) {
        return new Response(JSON.stringify({ code: 0, data: { batch_id: 'batch-1', file_urls: ['https://mineru.oss-cn-shanghai.aliyuncs.com/upload'] } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('aliyuncs.com/upload') && init?.method === 'PUT') {
        return new Response(null, { status: 200 })
      }
      if (url.includes('/api/v4/extract-results/batch/batch-1')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              extract_result: [
                {
                  state: 'done',
                  full_zip_url: 'https://cdn-mineru.openxlab.org.cn/pdf/result.zip',
                  extract_progress: { total_pages: 1 },
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('result.zip')) {
        return new Response(Buffer.from(zip), { status: 200, headers: { 'Content-Type': 'application/zip' } })
      }
      return new Response('not found', { status: 404 })
    }) as typeof fetch

    const result = await extractResumeWithMineru({
      bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]),
      fileName: 'resume.pdf',
      language: 'en',
      ocr: false,
    })
    const applyCall = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.find((call) =>
      String(call[0]).endsWith('/api/v4/file-urls/batch'),
    )
    const body = JSON.parse(String(applyCall?.[1]?.body || '{}'))
    expect(body.language).toBe('en')
    expect(body.files[0].is_ocr).toBe(false)
    expect(result.text).toContain('Jane Doe')
    expect(result.text).toContain('Experience')
    expect(result.markdown).toContain('# Jane Doe')
    expect(result.pageCount).toBe(1)
  })
})
