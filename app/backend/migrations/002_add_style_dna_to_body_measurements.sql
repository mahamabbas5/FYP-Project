-- FitCheck: persist the AI-derived Style DNA values alongside each body scan.
-- Safe to run more than once; existing measurement records remain unchanged.
ALTER TABLE body_measurements
  ADD COLUMN IF NOT EXISTS body_shape TEXT,
  ADD COLUMN IF NOT EXISTS skin_tone TEXT;
