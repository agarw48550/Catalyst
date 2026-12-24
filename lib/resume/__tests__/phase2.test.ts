import { describe, expect, it } from 'vitest'
import { extractCanvaDesignId, prepareCanvaImport } from '../canva'
import {
  canvaOAuthConfigured,
  googleDocsOAuthConfigured,
  isCanvaImportEnabled,
  isDocsWritebackEnabled,
  PHASE2_OPTIONAL_KEYS,
} from '../phase2'

describe('resume phase2 flags', () => {
  it('defaults flags off', () => {
    expect(isCanvaImportEnabled({})).toBe(false)
    expect(isDocsWritebackEnabled({})).toBe(false)
    expect(canvaOAuthConfigured({})).toBe(false)
    expect(googleDocsOAuthConfigured({})).toBe(false)
  })

  it('parses Canva design ids and requires OAuth when enabled', () => {
    expect(extractCanvaDesignId('https://www.canva.com/design/DAGabc123XYZ/view')).toBe(
      'DAGabc123XYZ'
    )
    const blocked = prepareCanvaImport('https://www.canva.com/design/DAGabc123XYZ/view', {
      enabled: true,
      oauthConfigured: false,
    })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) expect(blocked.code).toBe('CANVA_OAUTH_REQUIRED')
  })

  it('lists the exact optional keys Ayaan must add', () => {
    expect(PHASE2_OPTIONAL_KEYS.googleDocs).toEqual([
      'GOOGLE_DOCS_CLIENT_ID',
      'GOOGLE_DOCS_CLIENT_SECRET',
      'GOOGLE_DOCS_REDIRECT_URI',
    ])
    expect(PHASE2_OPTIONAL_KEYS.canva).toEqual([
      'CANVA_CLIENT_ID',
      'CANVA_CLIENT_SECRET',
      'CANVA_REDIRECT_URI',
    ])
  })
})
