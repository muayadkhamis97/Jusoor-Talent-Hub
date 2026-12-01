ALTER TABLE jusoor_talents
  ADD COLUMN IF NOT EXISTS deactivation_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS deactivation_requested_at timestamptz;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'jusoor_talents_deactivation_status_check'
      AND conrelid = 'jusoor_talents'::regclass
  ) THEN
    ALTER TABLE jusoor_talents
      ADD CONSTRAINT jusoor_talents_deactivation_status_check
      CHECK (deactivation_status IN ('active', 'pending', 'deactivated', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS jusoor_talents_deactivation_review_idx
  ON jusoor_talents (deactivation_requested_at, id)
  WHERE deactivation_status = 'pending';
