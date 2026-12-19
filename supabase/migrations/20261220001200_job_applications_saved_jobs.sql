-- Bring job_applications in line with the saved-jobs code path.
-- Safe to re-run. Apply this in the Supabase SQL editor if Preview still errors on listing_kind.

ALTER TABLE job_applications
  ALTER COLUMN resume_text SET DEFAULT '';

ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS source_url TEXT;

ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS listing_kind TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'job_applications_listing_kind_check'
  ) THEN
    ALTER TABLE job_applications
      ADD CONSTRAINT job_applications_listing_kind_check
      CHECK (listing_kind IS NULL OR listing_kind IN ('job', 'internship'));
  END IF;
END $$;

ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_language_check;
ALTER TABLE job_applications
  ADD CONSTRAINT job_applications_language_check
  CHECK (language IN ('en', 'hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw'));

CREATE INDEX IF NOT EXISTS idx_job_applications_updated_at
  ON job_applications(updated_at DESC);

NOTIFY pgrst, 'reload schema';
