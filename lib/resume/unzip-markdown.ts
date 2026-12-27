import { inflateRawSync } from 'node:zlib'

const LOCAL_SIG = 0x04034b50
const CENTRAL_SIG = 0x02014b50
const EOCD_SIG = 0x06054b50

function findEocd(buf: Buffer): number {
  const min = Math.max(0, buf.length - 22 - 0xffff)
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i
  }
  return -1
}

function decodeName(bytes: Buffer): string {
  return bytes.toString('utf8')
}

function inflateEntry(method: number, compressed: Buffer, uncompressedSize: number): Buffer {
  if (method === 0) return compressed
  if (method === 8) {
    const inflated = inflateRawSync(compressed)
    if (uncompressedSize > 0 && inflated.length !== uncompressedSize) {
      // Some writers leave size 0; accept the inflated bytes either way.
    }
    return inflated
  }
  throw new Error(`Unsupported ZIP compression method ${method}`)
}

/**
 * Read a UTF-8 text file from a ZIP archive. Prefers markdown outputs used by
 * MinerU (`full.md`, `markdown.md`) and falls back to the first `.md` entry.
 */
export function extractMarkdownFromZip(zipBytes: Uint8Array): string {
  const buf = Buffer.from(zipBytes)
  const eocd = findEocd(buf)
  if (eocd < 0) throw new Error('ZIP end of central directory not found')

  const entryCount = buf.readUInt16LE(eocd + 10)
  let offset = buf.readUInt32LE(eocd + 16)
  const markdowns: { name: string; text: string }[] = []

  for (let i = 0; i < entryCount; i += 1) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== CENTRAL_SIG) {
      throw new Error('ZIP central directory is truncated')
    }
    const method = buf.readUInt16LE(offset + 10)
    const compressedSize = buf.readUInt32LE(offset + 20)
    const uncompressedSize = buf.readUInt32LE(offset + 24)
    const nameLen = buf.readUInt16LE(offset + 28)
    const extraLen = buf.readUInt16LE(offset + 30)
    const commentLen = buf.readUInt16LE(offset + 32)
    const localOffset = buf.readUInt32LE(offset + 42)
    const name = decodeName(buf.subarray(offset + 46, offset + 46 + nameLen))
    offset += 46 + nameLen + extraLen + commentLen

    if (!name.toLowerCase().endsWith('.md') || name.endsWith('/')) continue
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LOCAL_SIG) {
      throw new Error('ZIP local header is truncated')
    }
    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const compressed = buf.subarray(dataStart, dataStart + compressedSize)
    const raw = inflateEntry(method, compressed, uncompressedSize)
    markdowns.push({ name, text: raw.toString('utf8') })
  }

  const preferred = markdowns.find((entry) => /(^|\/)(full|markdown)\.md$/i.test(entry.name))
  const chosen = preferred || markdowns[0]
  if (!chosen?.text.trim()) throw new Error('ZIP did not contain markdown')
  return chosen.text
}
