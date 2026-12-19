-- Expand application language check for the public multilingual launch.
ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_language_check;
ALTER TABLE job_applications
  ADD CONSTRAINT job_applications_language_check
  CHECK (language IN ('en', 'hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw'));
