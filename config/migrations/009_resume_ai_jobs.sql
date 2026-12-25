-- Async resume AI jobs (tailor first; review can reuse later).
-- Clerk JWT + RLS. Apply manually — do not auto-run from the agent.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS resume_ai_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT NOT NULL,
  application_id UUID REFERENCES job_applications(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'resume_tailor'
    CHECK (kind IN ('resume_tailor', 'resume_review')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'complete', 'failed', 'cancelled')),
  input JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB,
  error_code TEXT,
  error_message TEXT,
  model TEXT,
  attempt INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_resume_ai_jobs_user_created
  ON resume_ai_jobs(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resume_ai_jobs_user_status
  ON resume_ai_jobs(user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resume_ai_jobs_application
  ON resume_ai_jobs(application_id)
  WHERE application_id IS NOT NULL;

ALTER TABLE resume_ai_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own resume ai jobs" ON resume_ai_jobs;
DROP POLICY IF EXISTS "Users can create own resume ai jobs" ON resume_ai_jobs;
DROP POLICY IF EXISTS "Users can update own resume ai jobs" ON resume_ai_jobs;
DROP POLICY IF EXISTS "Users can delete own resume ai jobs" ON resume_ai_jobs;

CREATE POLICY "Users can view own resume ai jobs"
  ON resume_ai_jobs FOR SELECT
  USING (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can create own resume ai jobs"
  ON resume_ai_jobs FOR INSERT
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can update own resume ai jobs"
  ON resume_ai_jobs FOR UPDATE
  USING (auth.jwt()->>'sub' = user_id)
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can delete own resume ai jobs"
  ON resume_ai_jobs FOR DELETE
  USING (auth.jwt()->>'sub' = user_id);

DROP TRIGGER IF EXISTS update_resume_ai_jobs_updated_at ON resume_ai_jobs;
CREATE TRIGGER update_resume_ai_jobs_updated_at
  BEFORE UPDATE ON resume_ai_jobs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
