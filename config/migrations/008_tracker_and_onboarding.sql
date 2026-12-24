-- Application / outreach tracker statuses + follow-ups, and goal-based onboarding.
-- Apply manually after review (Ayaan). Clerk JWT + RLS, same pattern as earlier migrations.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── Job application tracker ──────────────────────────────────────────
ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS tracker_status TEXT NOT NULL DEFAULT 'saved';

ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ;

ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS follow_up_note TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'job_applications_tracker_status_check'
  ) THEN
    ALTER TABLE job_applications
      ADD CONSTRAINT job_applications_tracker_status_check
      CHECK (tracker_status IN ('saved', 'applied', 'interviewing', 'offer', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_job_applications_user_tracker
  ON job_applications(user_id, tracker_status);

CREATE INDEX IF NOT EXISTS idx_job_applications_user_follow_up
  ON job_applications(user_id, follow_up_at)
  WHERE follow_up_at IS NOT NULL;

-- ── Cold-email outreach tracker ──────────────────────────────────────
ALTER TABLE cold_email_drafts
  ADD COLUMN IF NOT EXISTS outreach_status TEXT NOT NULL DEFAULT 'draft';

ALTER TABLE cold_email_drafts
  ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ;

ALTER TABLE cold_email_drafts
  ADD COLUMN IF NOT EXISTS follow_up_note TEXT;

ALTER TABLE cold_email_drafts
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cold_email_drafts_outreach_status_check'
  ) THEN
    ALTER TABLE cold_email_drafts
      ADD CONSTRAINT cold_email_drafts_outreach_status_check
      CHECK (outreach_status IN ('draft', 'sent', 'replied', 'no_reply'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cold_email_drafts_user_status
  ON cold_email_drafts(user_id, outreach_status);

CREATE INDEX IF NOT EXISTS idx_cold_email_drafts_user_follow_up
  ON cold_email_drafts(user_id, follow_up_at)
  WHERE follow_up_at IS NOT NULL;

-- ── Goal-based onboarding (per Clerk user id) ────────────────────────
CREATE TABLE IF NOT EXISTS user_onboarding (
  user_id TEXT PRIMARY KEY,
  completed_at TIMESTAMPTZ,
  skipped_at TIMESTAMPTZ,
  goal TEXT CHECK (goal IS NULL OR goal IN ('internship', 'job', 'reach_out', 'resume')),
  field TEXT,
  location TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE user_onboarding ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own onboarding" ON user_onboarding;
DROP POLICY IF EXISTS "Users can insert own onboarding" ON user_onboarding;
DROP POLICY IF EXISTS "Users can update own onboarding" ON user_onboarding;
DROP POLICY IF EXISTS "Users can delete own onboarding" ON user_onboarding;

CREATE POLICY "Users can view own onboarding"
  ON user_onboarding FOR SELECT
  USING (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can insert own onboarding"
  ON user_onboarding FOR INSERT
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can update own onboarding"
  ON user_onboarding FOR UPDATE
  USING (auth.jwt()->>'sub' = user_id)
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can delete own onboarding"
  ON user_onboarding FOR DELETE
  USING (auth.jwt()->>'sub' = user_id);

DROP TRIGGER IF EXISTS update_user_onboarding_updated_at ON user_onboarding;
CREATE TRIGGER update_user_onboarding_updated_at
  BEFORE UPDATE ON user_onboarding
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

NOTIFY pgrst, 'reload schema';
