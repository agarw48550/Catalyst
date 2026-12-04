# Task 2 Report: Gemma → Nemotron text fallback

## Status

Completed the Task 2 checklist only. Product text generation now tries Google `gemma-4-31b-it`, then `gemma-4-26b-a4b-it`, then OpenRouter `nvidia/nemotron-3.5-super-vl:free`. Flash Lite and the DeepSeek provider branch are no longer part of this product fallback flow.

## TDD evidence

Added `lib/ai/__tests__/gemini.test.ts` before changing production code.

The initial red run had three expected failures:

- `RESUME_MODEL_CANDIDATES` still contained `gemini-3.1-flash-lite`.
- `generateWithFallback` did not exist.
- `smartGenerate` still attempted DeepSeek after OpenRouter failed.

The resume-tailor tests were also changed first to expect `generateWithFallback`; their red run failed because the route still called `generateGeminiOnly`.

After implementation, the targeted suite passed: 3 files and 24 tests.

## Implementation

- Locked `RESUME_MODEL_CANDIDATES` to the two requested Gemma models.
- Removed Flash Lite from `GeminiModel` and `MODEL_FALLBACKS`.
- Set the OpenRouter default to exactly `nvidia/nemotron-3.5-super-vl:free`.
- Added `generateWithFallback`, which exhausts the two Google candidates and then calls OpenRouter only.
- Removed the direct DeepSeek call and made `smartGenerate` delegate to `generateWithFallback`.
- Switched resume tailoring, interview report generation, and company research to `generateWithFallback`.
- Updated resume-tailor mocks and smoke-test model expectations.
- Updated the PDF smoke check to validate the extraction method rather than a model header that the endpoint does not return.

## PDF parsing scope

The normal PDF path is a local parser and does not invoke text AI. The scanned-PDF fallback sends PDF binary content to Google as a multimodal request, so it remains on `generateGeminiOnlyWithContents`; the text-only OpenRouter helper cannot safely represent that request. Its candidate list is now limited to the two Gemma models.

## Verification

- `npm test`: 12 test files passed, 56 tests passed.
- `npm run typecheck`: passed.
- Targeted ESLint on all changed TypeScript files: passed.

Expected error-path tests still emit their intentional console warnings/errors, but all assertions pass.

## Concerns

- OpenRouter fallback requires `OPENROUTER_API_KEY` in the deployment environment.
- Scanned/image-only PDF extraction has no OpenRouter fallback because that path is multimodal, not a text-capable parse path.
