# Resume import Phase 2 — what Ayaan needs to set up

Phase 1 (shipped) needs **no new secrets**: PDF upload and Google Docs links shared as “Anyone with the link can view” via `/export?format=txt|pdf`.

Phase 2 scaffolding is in the repo behind feature flags (APIs return 501 until OAuth is wired). Do **not** add env vars to Vercel until Ayaan is ready.

## Feature flags (default off)

| Flag | Effect |
| --- | --- |
| `NEXT_PUBLIC_RESUME_CANVA_IMPORT_ENABLED` | Shows Canva import UI + `/api/resume/import-canva` |
| `NEXT_PUBLIC_RESUME_DOCS_WRITEBACK_ENABLED` | Enables `/api/resume/writeback-docs` + UI button |
| `NEXT_PUBLIC_RESUME_CANVA_WRITEBACK_ENABLED` | Enables `/api/resume/writeback-canva` + UI button |

## OAuth keys (exact names)

Phase 2 needs:

## Google OAuth (private Docs + write-back)

1. **Google Cloud project** OAuth 2.0 Web client
2. **Authorized redirect URI** for the Catalyst production (and Preview) origin, e.g. `https://<catalyst-domain>/api/auth/callback/google-docs`
3. **Scopes**
   - `https://www.googleapis.com/auth/documents` (read + `batchUpdate` / suggested edits)
   - Optionally `https://www.googleapis.com/auth/drive.file` if we only touch files the user opens with the picker
4. **Vercel env vars** (Ayaan adds these; agents must not)
   - `GOOGLE_DOCS_CLIENT_ID`
   - `GOOGLE_DOCS_CLIENT_SECRET`
   - `GOOGLE_DOCS_REDIRECT_URI` (or derive from app URL)
5. **Clerk** (if we attach Google as a connected account) — confirm whether to use Clerk’s Google OAuth vs a separate Docs-only OAuth client

**Write-back approach:** after the student accepts tailored text, call Docs `documents.batchUpdate` with `replaceAllText` / delete+insert, or create suggested edits if we want review-before-accept.

## Canva Connect OAuth

1. **Canva developer app** (Connect API) with redirect URI on the Catalyst domain
2. **Scopes** for design read + export PDF (and autofill only if Enterprise brand templates apply)
3. **Vercel env vars**
   - `CANVA_CLIENT_ID`
   - `CANVA_CLIENT_SECRET`
   - `CANVA_REDIRECT_URI`

### Canva edit capability (important)

Autofill / dataset fill in Canva Connect works on **brand templates** and typically needs **Canva Enterprise**. It does **not** reliably edit arbitrary freeform student designs as “find text and rewrite.”

**Fallback if write-back is impossible for a given design:**

1. Export the original as PDF → parse → tailor in Catalyst (Phase 1 path)
2. Offer **download PDF + DOCX** of the tailored resume
3. Optionally **create a new Canva design** from a Catalyst-owned brand template (autofill) when Enterprise is available
4. Otherwise show a **change list** the student applies manually in Canva

Do not promise in-place Canva editing until Ayaan confirms Enterprise + template IDs.
