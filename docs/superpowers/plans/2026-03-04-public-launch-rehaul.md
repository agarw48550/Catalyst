---
name: Public Launch Rehaul
overview: "Sequenced five-phase public launch: Gemini 4 Live + Gemma/Nemotron reliability, interview pace/transcript fixes, dual-path resume + stronger AI resume checker, full en/hi/mr/or i18n, then Hallmark UI rehaul."
todos:
  - id: phase-1-live-model
    content: "Phase 1: Switch Live primary to gemini-4-live + fallbacks"
    status: pending
  - id: phase-1-openrouter
    content: "Phase 1: Text chain gemma-31B → gemma-26B → OpenRouter nvidia/nemotron-3.5-super-vl:free (no Flash Lite, no DeepSeek)"
    status: pending
  - id: phase-2-vad-lang
    content: "Phase 2: VAD pace, language_code, vocabulary, thinking, repeat, reconnect"
    status: pending
  - id: phase-3-resume
    content: "Phase 3: Dual-path resume + improved AI resume checker/tailor feedback"
    status: pending
  - id: phase-4-i18n
    content: "Phase 4: Full en/hi/mr/or chrome, fonts, errors, reports, marketing audit"
    status: pending
  - id: phase-5-hallmark
    content: "Phase 5: Hallmark marketing + app chrome rehaul after behavior ships"
    status: pending
isProject: false
---

# Public Launch Rehaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan phase-by-phase. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Catalyst ready for public use with Gemini 4 Live interviews, Gemma 4 31B text with OpenRouter Nemotron Free fallback, a stronger AI resume checker, trustworthy multilingual interview UX, a dual-path resume flow, full UI i18n (en/hi/mr/or), and a Hallmark-quality public surface.

**Architecture:** Keep the application hub (`job_applications` → Resume Tailor + Live Interview). Upgrade Live to `gemini-4-live`, run text AI as Gemma 31B → Gemma 26B → OpenRouter `nvidia/nemotron-3.5-super-vl:free` only (no Flash Lite, no DeepSeek), harden interview turn-taking/transcripts, ship dual-path resume plus richer checker feedback, expand i18n, then Hallmark UI last.

**Tech Stack:** Next.js App Router, Clerk, Supabase, Gemini Live (`gemini-4-live`), Gemma 4 31B / 26B via Google AI, OpenRouter Free (`nvidia/nemotron-3.5-super-vl:free`), custom `lib/i18n`, Tailwind + CSS tokens, Hallmark for Phase 5 visuals.

## Global Constraints

- Live primary model ID is exactly `gemini-4-live` (not “Gemini Live 4”).
- Text primary remains `gemma-4-31b-it`; Google-only chain before OpenRouter: `gemma-4-31b-it` → `gemma-4-26b-a4b-it`.
- Do **not** use `gemini-3.1-flash-lite` in any product fallback chain.
- After Google failure/429, the only provider fallback is OpenRouter Free model `nvidia/nemotron-3.5-super-vl:free`.
- Do **not** call DeepSeek; remove DeepSeek from `smartGenerate` / product generate paths.
- Supported product languages: English, Hindi, Marathi, Odia (`en`/`hi`/`mr`/`or`).
- Resume **content for applications/ATS stays English by default** when the user is building or uploading for job applications; UI chrome and interview speech follow the selected locale.
- Resume checker must return actionable ranked feedback and a clearly improved tailored draft (not a vague score alone).
- After login, users still land on the job applications dashboard.
- Do not advertise unshipped features; marketing copy must match each phase as it ships.
- Phase 5 (Hallmark) must not start until Phases 1–4 behavior is merged; Hallmark redesign keeps wiring/routes, replaces visuals.
- On completion of each phase: commit, push, verify Vercel deploy (per workspace preference).

## Launch Sequence

```mermaid
flowchart LR
  P1[Phase1_AI_Stack] --> P2[Phase2_Interview_UX]
  P2 --> P3[Phase3_Resume_DualPath]
  P3 --> P4[Phase4_Product_i18n]
  P4 --> P5[Phase5_Hallmark_UI]
```

Each phase ships independently testable software. Detailed task checklists below are the implementation source of truth; at execution time also save copies under `docs/superpowers/plans/2026-03-04-phase-N-*.md` if splitting agent runs.

---

## Phase 1 — AI stack (Gemini 4 Live + Gemma → Nemotron)

**Files**

- Modify: [`config/index.ts`](config/index.ts) — `liveModel` → `gemini-4-live`; OpenRouter `defaultModel` → `nvidia/nemotron-3.5-super-vl:free`
- Modify: [`components/voice-interview.tsx`](components/voice-interview.tsx) — `LIVE_MODEL_FALLBACKS` lead with `gemini-4-live`
- Modify: [`lib/ai/gemini.ts`](lib/ai/gemini.ts) — drop Flash Lite from candidates; `generateWithFallback` / `smartGenerate` = Google then OpenRouter Nemotron only; remove DeepSeek product path
- Modify: [`app/api/resume/tailor/route.ts`](app/api/resume/tailor/route.ts), [`app/api/resume/parse-pdf/route.ts`](app/api/resume/parse-pdf/route.ts), [`app/api/interview/report/route.ts`](app/api/interview/report/route.ts), [`lib/research/company-research.ts`](lib/research/company-research.ts) — use `generateWithFallback`
- Modify: [`.env.local.example`](.env.local.example) — `GEMINI_LIVE_MODEL=gemini-4-live`, `OPENROUTER_API_KEY`; do not document DeepSeek as a product fallback
- Test: extend [`app/api/resume/__tests__/tailor.test.ts`](app/api/resume/__tests__/tailor.test.ts) and add `lib/ai/__tests__/fallback.test.ts`

**Locked behavior**

- Preferred Live model: `gemini-4-live`.
- Live client fallbacks: `gemini-4-live` → `gemini-3.1-flash-live-preview` → `gemini-3-flash-live`.
- Interview setup: omit `thinking_level` (or `MINIMAL`).
- Text product chain: `gemma-4-31b-it` → `gemma-4-26b-a4b-it` → OpenRouter `nvidia/nemotron-3.5-super-vl:free`.
- `config.optional.openrouter.defaultModel = 'nvidia/nemotron-3.5-super-vl:free'`; no second OpenRouter model.
- No DeepSeek in `smartGenerate` or `generateWithFallback`.

### Task 1.1: Point Live config at Gemini 4 Live

- [ ] Update `config.gemini.liveModel` default to `'gemini-4-live'`.
- [ ] Update `LIVE_MODEL_FALLBACKS` in `voice-interview.tsx` to `['gemini-4-live', 'gemini-3.1-flash-live-preview', 'gemini-3-flash-live']`.
- [ ] Update `.env.local.example` comments for `GEMINI_LIVE_MODEL`.
- [ ] Manual smoke: start Live Interview; confirm `activeModel` shows `gemini-4-live` (or logged fallback).
- [ ] Commit: `feat: switch live interview primary model to gemini-4-live`

### Task 1.2: Gemma → Nemotron text fallback (no Flash Lite / DeepSeek)

- [ ] Write failing tests: after Google candidates exhaust/429, OpenRouter is called with exactly `nvidia/nemotron-3.5-super-vl:free`; DeepSeek is never called; Flash Lite is not in `RESUME_MODEL_CANDIDATES`.
- [ ] Set `RESUME_MODEL_CANDIDATES` to `['gemma-4-31b-it', 'gemma-4-26b-a4b-it']` and update `MODEL_FALLBACKS` accordingly (remove `gemini-3.1-flash-lite`).
- [ ] Set OpenRouter default to `nvidia/nemotron-3.5-super-vl:free`; implement/adjust `generateWithFallback` = Google candidates then `callOpenRouter` only.
- [ ] Remove DeepSeek branch from `smartGenerate` (or make `smartGenerate` delegate to `generateWithFallback`).
- [ ] Switch tailor, report, company-research (and text-capable parse paths) to `generateWithFallback`.
- [ ] Run unit tests; fix mocks.
- [ ] Commit: `feat: fallback product AI to OpenRouter Nemotron free after Gemma`

---

## Phase 2 — Live interview reliability (pace, turn-taking, transcript, recovery)

**Files**

- Modify: [`components/voice-interview.tsx`](components/voice-interview.tsx) — setup VAD, states, controls, reconnect
- Modify: [`components/live-interview-panel.tsx`](components/live-interview-panel.tsx) — speed selector UI
- Modify: [`lib/interview/prompts.ts`](lib/interview/prompts.ts) — pace + language + repeat-question instructions
- Modify: [`app/api/interview/voice-session/route.ts`](app/api/interview/voice-session/route.ts) — pass language BCP-47 + pace into session payload
- Add: `lib/interview/live-config.ts` — map locale → `language_code`, pace → VAD + prompt pace
- Modify: [`lib/i18n/translations.ts`](lib/i18n/translations.ts) — strings for thinking/repeat/speed
- Test: `lib/interview/__tests__/live-config.test.ts`

**Locked behavior**

| Pace | `silenceDurationMs` | Prompt pace |
| --- | --- | --- |
| Slow | 1400 | Speak slowly; wait for full answers |
| Normal | 1000 | Clear, moderate pace |
| Fast | 700 | Concise, still wait for end of answer |

- Setup includes `realtimeInputConfig.automaticActivityDetection` with `prefixPaddingMs: 300` and pace-based `silenceDurationMs` (avoid 100–200ms fragmentation).
- Setup includes `speechConfig.language_code` from map: `en`→`en-IN`, `hi`→`hi-IN`, `mr`→`mr-IN`, `or`→`or-IN`.
- `inputAudioTranscription.customVocabulary`: job title, company, and top skills from the application.
- Connection states add `thinking` between user turn end and first AI audio (also honor `interaction_status` if present).
- Visible **Repeat question** control sends a client content turn: “Please repeat your last question only, without advancing.”
- Unexpected WS close: up to 2 automatic reconnect attempts with same session context before ending; show reconnecting status.
- Mic gating while AI speaks remains (echo control).

### Task 2.1: Live config helpers + tests

- [ ] Create `lib/interview/live-config.ts` exporting `toBcp47(lang)`, `paceToVad(pace)`, `buildCustomVocabulary(...)`.
- [ ] Unit tests for all four languages and three paces.
- [ ] Commit: `feat: add live interview language and pace config helpers`

### Task 2.2: Wire VAD, language_code, vocabulary into WS setup

- [ ] Extend voice-session response and `VoiceInterview` setup JSON with `realtimeInputConfig`, `language_code`, vocabulary.
- [ ] Update prompts for pace + “do not advance until the candidate finishes.”
- [ ] Manual test en + Odia short answers with mid-sentence pauses.
- [ ] Commit: `fix: configure Gemini 4 Live VAD and language_code for interviews`

### Task 2.3: UX controls — speed, thinking, repeat

- [ ] Add pace control on `LiveInterviewPanel` (default Normal).
- [ ] Add `thinking` status UI copy in four languages.
- [ ] Add Repeat question button active only while `listening` or `thinking`.
- [ ] Commit: `feat: add interview pace, thinking state, and repeat question`

### Task 2.4: Session recovery

- [ ] On unexpected close after `setupComplete`, attempt reconnect (new WS, same system instruction + short resume prompt with transcript summary), max 2 tries.
- [ ] If reconnect fails, existing finish/report path.
- [ ] Commit: `fix: reconnect live interview websocket before ending session`

---

## Phase 3 — Resume dual path + improved AI resume checker

**Files**

- Modify: [`components/job-application-form.tsx`](components/job-application-form.tsx) — path chooser + paste/edit
- Add: `components/resume-builder-wizard.tsx` — sectioned guided builder
- Add: `lib/resume/builder-schema.ts` — section shapes + English example snippets
- Add: `lib/resume/checker-schema.ts` — Zod schema for expanded tailor/checker JSON
- Modify: [`lib/validations.ts`](lib/validations.ts) — allow builder-assembled `resumeText`
- Modify: [`app/api/resume/tailor/route.ts`](app/api/resume/tailor/route.ts) — richer checker prompt + schema validation
- Modify: [`components/resume-tailor-panel.tsx`](components/resume-tailor-panel.tsx) — render score breakdown, priority fixes, bullet rewrites, skills
- Modify: [`lib/i18n/translations.ts`](lib/i18n/translations.ts) — builder + checker UI keys
- Modify: [`app/api/resume/__tests__/tailor.test.ts`](app/api/resume/__tests__/tailor.test.ts) — assert new fields
- Test: `components/__tests__/resume-builder-wizard.test.tsx` (or RTL tests matching repo style)

**Locked UX — dual path**

1. On `/dashboard/new`, first step: **I have a resume** | **I want to build one**.
2. Have one: PDF upload **and** paste/edit textarea; preview extracted text before submit.
3. Build one: wizard Contact → Summary → Experience → Education → Skills → Review; English examples; UI chrome translated; **assembled resume text stored in English**.
4. Creating an application still requires non-empty `resumeText`.

**Locked UX — AI resume checker (improves today’s tailor)**

Today [`app/api/resume/tailor/route.ts`](app/api/resume/tailor/route.ts) returns a thin JSON blob (`atsScore`, skills, short suggestions, 2000-char tailoredResume) and the panel mostly shows score + draft. Replace with a checker that both diagnoses and rewrites.

Expanded JSON contract (validate with Zod in `lib/resume/checker-schema.ts`):

```ts
{
  offTopic: boolean
  tailoredResume: string // improved full draft, max 6000 chars; preserve truth, strengthen bullets
  atsScore: number // 0-100 overall
  scoreBreakdown: {
    keywords: number
    impact: number // quantified achievements
    structure: number
    relevance: number
  }
  matchedSkills: string[]
  missingSkills: string[]
  priorityFixes: Array<{ priority: 1 | 2 | 3; title: string; detail: string }> // top 5
  bulletRewrites: Array<{ before: string; after: string; why: string }> // up to 5 concrete rewrites
  suggestions: string[] // keep for compat; mirror priorityFixes titles if needed
  summary: string // 2-3 sentences of what changed and why score moved
}
```

Prompt rules locked in the tailor route:

- Indian job-market ATS: keyword alignment to JD, clear section headers, no tables/graphics assumptions.
- Never invent employers, degrees, or metrics; if a number is missing, rewrite for clarity and suggest what metric to add in `priorityFixes`.
- Prefer action + scope + result bullets; fold missing high-priority JD keywords into existing true experience.
- Rank `priorityFixes` so the first item is the highest-impact change.
- Write `tailoredResume`, `summary`, `priorityFixes`, `bulletRewrites`, `suggestions` in the selected `resumeLanguage`; keep skill arrays literal.

UI locked in `ResumeTailorPanel`:

- Overall ATS score + four breakdown bars.
- Priority fixes list (numbered).
- Before/after bullet rewrite cards.
- Matched vs missing skills.
- Full tailored draft + copy/download as today.
- Reuse `resume.before.*` / ATS explainer strings for first-run guidance.

### Task 3.1: Path chooser + upload/paste path

- [ ] Add path state to job application form; enable paste/edit for resume.
- [ ] Show parse preview; keep 5MB PDF limit.
- [ ] Commit: `feat: add have-resume path with paste and preview`

### Task 3.2: Guided builder wizard

- [ ] Implement section wizard with examples; serialize to plain-text resume.
- [ ] Tests for serialization completeness.
- [ ] Commit: `feat: add guided English resume builder wizard`

### Task 3.3: Stronger resume checker API

- [ ] Add Zod `resumeCheckerResultSchema` and failing tailor tests for `scoreBreakdown`, `priorityFixes`, `bulletRewrites`.
- [ ] Rewrite tailor prompt + raise `tailoredResume` cap to 6000; parse/validate with Zod.
- [ ] Commit: `feat: expand resume checker feedback schema and prompt`

### Task 3.4: Checker results UI

- [ ] Render breakdown, priority fixes, bullet rewrites, skills; keep copy/PDF export.
- [ ] Add i18n keys for new labels in en/hi/mr/or.
- [ ] Commit: `feat: show rich resume checker feedback in tailor panel`

---

## Phase 4 — Full product i18n

**Files**

- Modify: [`lib/i18n/translations.ts`](lib/i18n/translations.ts) — complete keys for interview controls, builder, checker, errors, tooltips
- Modify: [`lib/i18n/__tests__/translations.test.ts`](lib/i18n/__tests__/translations.test.ts) — assert new keys in all 4 locales
- Modify: [`app/layout.tsx`](app/layout.tsx) — add Noto Sans Devanagari + Noto Sans Oriya (or equivalent) alongside Poppins
- Modify: API error mapping in parse-pdf/tailor/voice-session to return **codes**; client maps via `t()`
- Modify: [`app/api/interview/report/route.ts`](app/api/interview/report/route.ts) — accept language; prompt report sections in that language while keeping skill keywords literal
- Audit: marketing pages (`app/page.tsx`, `about`, `features`) for paste/builder claims vs shipped reality

**Locked behavior**

- One UI language toggle drives nav, instructions, tooltips, empty states, interview chrome, resume checker chrome.
- Application language still drives interview speech + AI output language overrides.
- Resume **PDF/ATS body** remains English when built via wizard; tailor output language stays user-selectable as today.

### Task 4.1: Dictionary + font coverage

- [ ] Add missing keys (interview pace/thinking/repeat, builder, checker, tooltips); keep 4-locale parity tests green.
- [ ] Load Indic font subsets; verify `document.documentElement.lang` on toggle.
- [ ] Commit: `feat: expand i18n keys and Indic font support`

### Task 4.2: Client-localized errors + report language

- [ ] Replace hard-coded English API error strings with stable codes + client `t()`.
- [ ] Pass session/UI language into report generation.
- [ ] Commit: `fix: localize API errors and interview reports`

### Task 4.3: Marketing copy audit

- [ ] Align landing/features with dual-path resume + Live interview only.
- [ ] Commit: `docs: align marketing copy with shipped multilingual product`

---

## Phase 5 — Public UI/UX rehaul (Hallmark)

**Prerequisite:** Before coding Phase 5, run Hallmark flow (`/hallmark`): ask material/audience/use/tone once; deal theme; redesign marketing first viewport + app chrome with motion; preserve routes and Clerk/dashboard wiring.

**Files (expected)**

- Modify: [`app/globals.css`](app/globals.css), [`app/page.tsx`](app/page.tsx), [`app/about/page.tsx`](app/about/page.tsx), [`app/features/page.tsx`](app/features/page.tsx)
- Modify: [`components/app-header.tsx`](components/app-header.tsx), dashboard + application shell components
- Add: Hallmark `tokens` import / `.hallmark/` preflight artifacts as Hallmark requires
- Sweep: `sloplint --render` against local routes

**Locked intent**

- Creative, motion-rich, multilingual-ready surfaces; one idea per screen; no purple-glow AI clichés; brand-first landing; app screens stay task-clear (dashboard = applications hub).
- Lots of intentional motion (2–3+), all with `prefers-reduced-motion` fallbacks.
- Do not re-break interview/resume behavior while restyling.

### Task 5.1: Hallmark preflight + picks

- [ ] Preflight existing Bright Harbor tokens; deal/load theme; record Picks.
- [ ] User approves Picks before build.

### Task 5.2: Marketing hero + pages

- [ ] Rebuild landing hero first; sloplint hero; then about/features.
- [ ] Capture product screenshots for imagery where possible.

### Task 5.3: App chrome + motion

- [ ] Restyle header, dashboard, application tabs, interview/resume panels without changing control logic.
- [ ] Full sloplint + reduced-motion pass.
- [ ] Commit: `feat: hallmark public UI and app chrome rehaul`

---

## Verification Matrix (public launch)

- Live session connects on `gemini-4-live`; falls back if needed.
- With Google 429/exhaustion and `OPENROUTER_API_KEY` set, tailor/report succeed on `nvidia/nemotron-3.5-super-vl:free`; no Flash Lite or DeepSeek in logs.
- Resume checker returns breakdown + priority fixes + bullet rewrites; tailored draft is visibly stronger than input without invented facts.
- Slow pace does not cut Odia/Hindi answers mid-pause; Repeat works; thinking visible.
- New user can build a resume with zero PDF and create an application.
- Toggle hi/mr/or: nav, tooltips, interview chrome, builder chrome all translate; resume builder output English.
- Landing passes Hallmark floor; signed-in users still redirect to dashboard.

## Out of Scope

- Re-enabling retired `/jobs`, `/research`, `/settings` product surfaces beyond copy/coming-soon polish.
- Gemini 4 Live Translate product mode (separate model); interview stays conversational `gemini-4-live`.
- DOCX upload (PDF + paste + builder only).
- DeepSeek or `gemini-3.1-flash-lite` as product fallbacks.
