-- Shared rate-limit / daily-budget counters for serverless API routes.
-- Service-role only (no user RLS policies).

CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_updated_at
  ON api_rate_limits(updated_at);

CREATE TABLE IF NOT EXISTS job_advice_cache (
  cache_key TEXT PRIMARY KEY,
  advice TEXT NOT NULL,
  model TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_job_advice_cache_expires_at
  ON job_advice_cache(expires_at);

ALTER TABLE api_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_advice_cache ENABLE ROW LEVEL SECURITY;

-- No policies: only the service role (bypasses RLS) should touch these tables.
