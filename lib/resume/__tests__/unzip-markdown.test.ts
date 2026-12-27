import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { extractMarkdownFromZip } from '@/lib/resume/unzip-markdown'

function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (const byte of buf) {
    crc ^= byte
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function zipWithMarkdown(name: string, markdown: string): Uint8Array {
  const uncompressed = Buffer.from(markdown, 'utf8')
  const compressed = deflateRawSync(uncompressed)
  const nameBuf = Buffer.from(name, 'utf8')
  const crc = crc32(uncompressed)

  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(0, 6)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(compressed.length, 18)
  local.writeUInt32LE(uncompressed.length, 22)
  local.writeUInt16LE(nameBuf.length, 26)
  local.writeUInt16LE(0, 28)

  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt16LE(0, 8)
  central.writeUInt16LE(8, 10)
  central.writeUInt32LE(crc, 16)
  central.writeUInt32LE(compressed.length, 20)
  central.writeUInt32LE(uncompressed.length, 24)
  central.writeUInt16LE(nameBuf.length, 28)
  central.writeUInt32LE(0, 42)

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

describe('extractMarkdownFromZip', () => {
  it('reads full.md from a deflated MinerU-style archive', () => {
    const zip = zipWithMarkdown('full.md', '# Priya Shah\n\n## Experience\n- Intern')
    expect(extractMarkdownFromZip(zip)).toContain('Priya Shah')
  })

  it('prefers markdown.md when that is the MinerU 4 output name', () => {
    const zip = zipWithMarkdown('nested/markdown.md', '## Skills\n- SQL')
    expect(extractMarkdownFromZip(zip)).toContain('SQL')
  })
})
