-- Cold-email drafts for under-18 / outreach compose (Clerk JWT + RLS).
-- Keyed by user + company so a student can resume a draft across devices.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS cold_email_drafts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT NOT NULL,
  company_key TEXT NOT NULL,
  company TEXT NOT NULL,
  to_address TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  contact_page TEXT,
  interests TEXT,
  evidence_url TEXT,
  resume_application_id UUID REFERENCES job_applications(id) ON DELETE SET NULL,
  resume_attached BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, company_key)
);

CREATE INDEX IF NOT EXISTS idx_cold_email_drafts_user_updated
  ON cold_email_drafts(user_id, updated_at DESC);

ALTER TABLE cold_email_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own cold email drafts" ON cold_email_drafts;
DROP POLICY IF EXISTS "Users can insert own cold email drafts" ON cold_email_drafts;
DROP POLICY IF EXISTS "Users can update own cold email drafts" ON cold_email_drafts;
DROP POLICY IF EXISTS "Users can delete own cold email drafts" ON cold_email_drafts;

CREATE POLICY "Users can view own cold email drafts"
  ON cold_email_drafts FOR SELECT
  USING (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can insert own cold email drafts"
  ON cold_email_drafts FOR INSERT
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can update own cold email drafts"
  ON cold_email_drafts FOR UPDATE
  USING (auth.jwt()->>'sub' = user_id)
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can delete own cold email drafts"
  ON cold_email_drafts FOR DELETE
  USING (auth.jwt()->>'sub' = user_id);

DROP TRIGGER IF EXISTS update_cold_email_drafts_updated_at ON cold_email_drafts;
CREATE TRIGGER update_cold_email_drafts_updated_at
  BEFORE UPDATE ON cold_email_drafts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

NOTIFY pgrst, 'reload schema';
