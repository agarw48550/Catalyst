-- Allow MinerU resume PDF upgrades to reuse resume_ai_jobs.
-- Apply manually — do not auto-run from the agent.

ALTER TABLE resume_ai_jobs DROP CONSTRAINT IF EXISTS resume_ai_jobs_kind_check;
ALTER TABLE resume_ai_jobs
  ADD CONSTRAINT resume_ai_jobs_kind_check
  CHECK (kind IN ('resume_tailor', 'resume_review', 'resume_pdf_parse'));
