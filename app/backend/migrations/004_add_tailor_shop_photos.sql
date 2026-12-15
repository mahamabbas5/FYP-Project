-- FitCheck Module 8: store shop profile picture paths.
-- Image files remain in private Supabase Storage.

ALTER TABLE tailor_profiles
  ADD COLUMN IF NOT EXISTS shop_photo_path TEXT;

ALTER TABLE vendors
  ADD COLUMN IF NOT EXISTS shop_photo_path TEXT;

-- Store tailor portfolio photo references and administrator approval status.

CREATE TABLE IF NOT EXISTS portfolio_photos (
  id SERIAL PRIMARY KEY,
  tailor_profile_id INTEGER NOT NULL
    REFERENCES tailor_profiles(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);