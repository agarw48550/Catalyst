import { extractMarkdownFromZip } from '@/lib/resume/unzip-markdown'
import { markdownToResumeText } from '@/lib/resume/markdown-resume'
import { getMineruConfig, mineruLanguageFor, type MineruConfig } from '@/lib/resume/mineru-config'

const POLL_MS = 700
const MAX_ZIP_BYTES = 12 * 1024 * 1024
const MAX_MARKDOWN_BYTES = 1_500_000

export type MineruExtractResult = {
  markdown: string
  text: string
  pageCount: number | null
}

export class MineruError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MineruError'
  }
}

function remainingMs(deadline: number): number {
  return Math.max(0, deadline - Date.now())
}

function abortAfter(ms: number): AbortSignal {
  return AbortSignal.timeout(Math.max(1, ms))
}

function authHeaders(config: MineruConfig): HeadersInit {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (config.token) headers.Authorization = `Bearer ${config.token}`
  return headers
}

function isAllowedDownloadUrl(url: string, config: MineruConfig): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
  const host = parsed.hostname.toLowerCase()
  if (config.mode === 'hosted') {
    return (
      parsed.protocol === 'https:' &&
      (host === 'mineru.net' ||
        host.endsWith('.mineru.net') ||
        host.endsWith('.openxlab.org.cn') ||
        host.endsWith('.aliyuncs.com'))
    )
  }
  try {
    return host === new URL(config.baseUrl).hostname.toLowerCase()
  } catch {
    return false
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const payload = (await response.json()) as unknown
  if (!payload || typeof payload !== 'object') throw new MineruError('MinerU returned a non-JSON response')
  return payload as Record<string, unknown>
}

async function downloadBytes(url: string, config: MineruConfig, deadline: number, maxBytes: number): Promise<Uint8Array> {
  if (!isAllowedDownloadUrl(url, config)) throw new MineruError('MinerU returned an unexpected download host')
  const response = await fetch(url, { signal: abortAfter(remainingMs(deadline)) })
  if (!response.ok) throw new MineruError(`MinerU download failed (${response.status})`)
  const buf = new Uint8Array(await response.arrayBuffer())
  if (buf.byteLength > maxBytes) throw new MineruError('MinerU result was too large')
  return buf
}

function markdownFromUnknown(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const record = payload as Record<string, unknown>
  for (const key of ['markdown', 'md', 'md_content', 'full_md']) {
    if (typeof record[key] === 'string' && record[key].trim()) return record[key]
  }
  if (record.data && typeof record.data === 'object') return markdownFromUnknown(record.data)
  if (record.results && typeof record.results === 'object') {
    for (const value of Object.values(record.results as Record<string, unknown>)) {
      const nested = markdownFromUnknown(value)
      if (nested) return nested
    }
  }
  return null
}

async function markdownFromResponse(response: Response, config: MineruConfig, deadline: number): Promise<string> {
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    const payload = await readJson(response)
    const markdown = markdownFromUnknown(payload)
    if (markdown) return markdown
    throw new MineruError('MinerU JSON response did not include markdown')
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.byteLength > MAX_ZIP_BYTES) throw new MineruError('MinerU result was too large')
  if (contentType.includes('markdown') || contentType.includes('text/plain')) {
    return Buffer.from(bytes).toString('utf8')
  }
  return extractMarkdownFromZip(bytes)
}

async function pollUntil<T>(
  deadline: number,
  tick: () => Promise<T | null>,
): Promise<T> {
  while (remainingMs(deadline) > 0) {
    const value = await tick()
    if (value != null) return value
    const wait = Math.min(POLL_MS, remainingMs(deadline))
    if (wait <= 0) break
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
  throw new MineruError('MinerU timed out')
}

async function extractHosted(
  bytes: Uint8Array,
  fileName: string,
  language: string,
  ocr: boolean,
  config: MineruConfig,
  deadline: number,
): Promise<MineruExtractResult> {
  const apply = await fetch(`${config.baseUrl}/api/v4/file-urls/batch`, {
    method: 'POST',
    headers: { ...authHeaders(config), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      files: [{ name: fileName.endsWith('.pdf') ? fileName : 'resume.pdf', is_ocr: ocr, data_id: 'resume' }],
      model_version: config.modelVersion,
      enable_formula: false,
      enable_table: true,
      language,
      page_ranges: '1-20',
    }),
    signal: abortAfter(remainingMs(deadline)),
  })
  if (!apply.ok) throw new MineruError(`MinerU upload URL request failed (${apply.status})`)
  const applied = await readJson(apply)
  if (applied.code !== 0) throw new MineruError(String(applied.msg || 'MinerU rejected the upload request'))
  const data = applied.data as { batch_id?: string; file_urls?: string[] } | undefined
  const batchId = data?.batch_id
  const uploadUrl = data?.file_urls?.[0]
  if (!batchId || !uploadUrl) throw new MineruError('MinerU did not return an upload URL')

  const put = await fetch(uploadUrl, {
    method: 'PUT',
    body: Buffer.from(bytes),
    headers: { 'Content-Type': '' },
    signal: abortAfter(remainingMs(deadline)),
  })
  if (!put.ok) throw new MineruError(`MinerU file upload failed (${put.status})`)

  const zipUrl = await pollUntil(deadline, async () => {
    const poll = await fetch(`${config.baseUrl}/api/v4/extract-results/batch/${batchId}`, {
      headers: authHeaders(config),
      signal: abortAfter(remainingMs(deadline)),
    })
    if (!poll.ok) throw new MineruError(`MinerU status check failed (${poll.status})`)
    const payload = await readJson(poll)
    const result = (payload.data as { extract_result?: Array<Record<string, unknown>> } | undefined)?.extract_result?.[0]
    const state = String(result?.state || '')
    if (state === 'failed') throw new MineruError(String(result?.err_msg || 'MinerU parse failed'))
    if (state === 'done' && typeof result?.full_zip_url === 'string') {
      const pages = (result.extract_progress as { total_pages?: number } | undefined)?.total_pages
      return { zipUrl: result.full_zip_url, pageCount: typeof pages === 'number' ? pages : null }
    }
    return null
  })

  const zipBytes = await downloadBytes(zipUrl.zipUrl, config, deadline, MAX_ZIP_BYTES)
  const markdown = extractMarkdownFromZip(zipBytes)
  return { markdown, text: markdownToResumeText(markdown), pageCount: zipUrl.pageCount }
}

async function extractSelfHostedFileParse(
  bytes: Uint8Array,
  fileName: string,
  config: MineruConfig,
  deadline: number,
): Promise<MineruExtractResult | null> {
  const endpoints = [`${config.baseUrl}/v1/file_parse`, `${config.baseUrl}/file_parse`]
  for (const endpoint of endpoints) {
    const form = new FormData()
    form.append('file', new Blob([Buffer.from(bytes)], { type: 'application/pdf' }), fileName)
    form.append('ocr_mode', 'auto')
    form.append('wait_timeout', String(Math.max(1, Math.ceil(remainingMs(deadline) / 1000))))
    form.append('return_md', 'true')
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: config.token ? { Authorization: `Bearer ${config.token}` } : undefined,
      body: form,
      signal: abortAfter(remainingMs(deadline)),
    })
    if (response.status === 404 || response.status === 405) continue
    if (response.status === 202) {
      const payload = await readJson(response)
      const requestId = String(payload.request_id || '')
      if (!requestId) throw new MineruError('MinerU file-parse did not return a request id')
      const markdown = await pollUntil(deadline, async () => {
        const status = await fetch(`${config.baseUrl}/v1/file_parse/${requestId}`, {
          headers: authHeaders(config),
          signal: abortAfter(remainingMs(deadline)),
        })
        if (!status.ok) return null
        const body = await readJson(status)
        if (body.status === 'failed' || body.status === 'canceled') {
          throw new MineruError('Self-hosted MinerU parse failed')
        }
        if (body.status !== 'completed') return null
        const result = await fetch(`${config.baseUrl}/v1/file_parse/${requestId}/result`, {
          headers: config.token ? { Authorization: `Bearer ${config.token}` } : undefined,
          signal: abortAfter(remainingMs(deadline)),
        })
        if (!result.ok) throw new MineruError('Self-hosted MinerU result download failed')
        return markdownFromResponse(result, config, deadline)
      })
      return { markdown, text: markdownToResumeText(markdown), pageCount: null }
    }
    if (!response.ok) throw new MineruError(`Self-hosted MinerU parse failed (${response.status})`)
    const markdown = await markdownFromResponse(response, config, deadline)
    return { markdown, text: markdownToResumeText(markdown), pageCount: null }
  }
  return null
}

async function extractSelfHostedTasks(
  bytes: Uint8Array,
  fileName: string,
  config: MineruConfig,
  deadline: number,
): Promise<MineruExtractResult> {
  const create = await fetch(`${config.baseUrl}/v1/tasks`, {
    method: 'POST',
    headers: { ...authHeaders(config), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      files: [{ file_name: fileName, size: bytes.byteLength }],
      ocr_mode: 'auto',
      output_formats: ['default'],
    }),
    signal: abortAfter(remainingMs(deadline)),
  })
  if (!create.ok) throw new MineruError(`Self-hosted MinerU task create failed (${create.status})`)
  const created = await readJson(create)
  const taskId = String(created.task_id || created.id || '')
  const files = Array.isArray(created.files) ? (created.files as Array<Record<string, unknown>>) : []
  const upload = files[0]?.upload as { url?: string; headers?: Record<string, string> } | undefined
  if (!taskId) throw new MineruError('Self-hosted MinerU did not return a task id')
  if (upload?.url) {
    const put = await fetch(upload.url, {
      method: 'PUT',
      headers: upload.headers,
      body: Buffer.from(bytes),
      signal: abortAfter(remainingMs(deadline)),
    })
    if (!put.ok) throw new MineruError(`Self-hosted MinerU upload failed (${put.status})`)
  }

  const resultUrl = await pollUntil(deadline, async () => {
    const status = await fetch(`${config.baseUrl}/v1/tasks/${encodeURIComponent(taskId)}`, {
      headers: authHeaders(config),
      signal: abortAfter(remainingMs(deadline)),
    })
    if (!status.ok) throw new MineruError(`Self-hosted MinerU status failed (${status.status})`)
    const body = await readJson(status)
    const taskFiles = Array.isArray(body.files) ? (body.files as Array<Record<string, unknown>>) : []
    const file = taskFiles[0] || body
    const state = String(file.status || file.state || body.status || '')
    if (state === 'failed' || state === 'canceled') throw new MineruError('Self-hosted MinerU parse failed')
    if ((state === 'completed' || state === 'done') && typeof file.result_url === 'string') {
      return file.result_url
    }
    return null
  })

  const absolute = resultUrl.startsWith('http') ? resultUrl : `${config.baseUrl}${resultUrl.startsWith('/') ? '' : '/'}${resultUrl}`
  const download = await fetch(absolute, {
    headers: config.token ? { Authorization: `Bearer ${config.token}` } : undefined,
    signal: abortAfter(remainingMs(deadline)),
  })
  if (!download.ok) throw new MineruError('Self-hosted MinerU result download failed')
  const markdown = await markdownFromResponse(download, config, deadline)
  return { markdown, text: markdownToResumeText(markdown), pageCount: null }
}

export async function extractResumeWithMineru(opts: {
  bytes: Uint8Array
  fileName: string
  language?: string
  timeoutMs?: number
  ocr?: boolean
}): Promise<MineruExtractResult> {
  const config = getMineruConfig()
  if (!config.enabled) throw new MineruError('MinerU is not configured')
  const timeoutMs = opts.timeoutMs ?? config.timeoutMs
  const deadline = Date.now() + timeoutMs
  const language = mineruLanguageFor(opts.language || 'en')
  const fileName = opts.fileName.toLowerCase().endsWith('.pdf') ? opts.fileName : 'resume.pdf'

  const work =
    config.mode === 'hosted'
      ? extractHosted(opts.bytes, fileName, language, Boolean(opts.ocr), config, deadline)
      : extractSelfHostedFileParse(opts.bytes, fileName, config, deadline).then(
          (result) => result || extractSelfHostedTasks(opts.bytes, fileName, config, deadline),
        )

  const result = await Promise.race([
    work,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new MineruError('MinerU timed out')), timeoutMs)
    }),
  ])

  if (!result.text || result.text.trim().length < 40) {
    throw new MineruError('MinerU returned too little resume text')
  }
  if (result.markdown.length > MAX_MARKDOWN_BYTES) {
    throw new MineruError('MinerU markdown was too large')
  }
  return result
}

export { getMineruConfig }
