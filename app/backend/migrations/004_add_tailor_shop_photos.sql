-- Module 8: shop profile picture paths and tailor portfolio photo approvals.
ALTER TABLE tailor_profiles ADD COLUMN IF NOT EXISTS shop_photo_path TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS shop_photo_path TEXT;

CREATE TABLE IF NOT EXISTS portfolio_photos (
  id SERIAL PRIMARY KEY,
  tailor_profile_id INTEGER NOT NULL REFERENCES tailor_profiles(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
