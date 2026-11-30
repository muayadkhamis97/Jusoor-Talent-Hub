-- Add private talent media and employer branding without changing existing records.
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('jusoor_profile_media_migration'));

ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS cv_path text;
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS cv_name text;
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS cv_size integer;
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS cv_content_type text;
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS photo_path text;
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS photo_name text;
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS photo_size integer;
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS photo_content_type text;

CREATE TABLE IF NOT EXISTS jusoor_media_uploads (
  id serial PRIMARY KEY,
  asset_type text NOT NULL CHECK (asset_type IN ('cv','talent-photo','employer-logo')),
  talent_id integer REFERENCES jusoor_talents(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES jusoor_users(clerk_user_id) ON DELETE CASCADE,
  object_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  file_size integer NOT NULL CHECK (file_size > 0),
  content_type text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jusoor_media_uploads_target_check CHECK (
    (asset_type IN ('cv','talent-photo') AND talent_id IS NOT NULL)
    OR (asset_type='employer-logo' AND talent_id IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS jusoor_media_uploads_owner_expiry_idx ON jusoor_media_uploads(owner_id, expires_at);

CREATE TABLE IF NOT EXISTS jusoor_employer_profiles (
  owner_id text PRIMARY KEY REFERENCES jusoor_accounts(user_id) ON DELETE CASCADE,
  logo_path text,
  logo_name text,
  logo_size integer,
  logo_content_type text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
