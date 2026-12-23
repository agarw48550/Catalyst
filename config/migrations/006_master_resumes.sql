-- Master resume per user (reused across job applications). Clerk JWT + RLS.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS master_resumes (
  user_id TEXT PRIMARY KEY,
  resume_text TEXT NOT NULL DEFAULT '',
  structured_json JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_master_resumes_updated
  ON master_resumes(updated_at DESC);

ALTER TABLE master_resumes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own master resume" ON master_resumes;
DROP POLICY IF EXISTS "Users can insert own master resume" ON master_resumes;
DROP POLICY IF EXISTS "Users can update own master resume" ON master_resumes;
DROP POLICY IF EXISTS "Users can delete own master resume" ON master_resumes;

CREATE POLICY "Users can view own master resume"
  ON master_resumes FOR SELECT
  USING (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can insert own master resume"
  ON master_resumes FOR INSERT
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can update own master resume"
  ON master_resumes FOR UPDATE
  USING (auth.jwt()->>'sub' = user_id)
  WITH CHECK (auth.jwt()->>'sub' = user_id);

CREATE POLICY "Users can delete own master resume"
  ON master_resumes FOR DELETE
  USING (auth.jwt()->>'sub' = user_id);

DROP TRIGGER IF EXISTS update_master_resumes_updated_at ON master_resumes;
CREATE TRIGGER update_master_resumes_updated_at
  BEFORE UPDATE ON master_resumes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
