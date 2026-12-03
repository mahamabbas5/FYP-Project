-- FitCheck: store the two-view hip circumference so scan-to-scan body proportions
-- can be compared before changing a user's body-shape classification.
ALTER TABLE body_measurements
  ADD COLUMN IF NOT EXISTS hip_circumference_cm NUMERIC;
