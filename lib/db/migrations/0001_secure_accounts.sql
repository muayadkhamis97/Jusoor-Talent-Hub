-- Additive and idempotent. Legacy demo ownership stays NULL: never claim by name/email.
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('jusoor_secure_accounts_migration'));
CREATE TABLE IF NOT EXISTS jusoor_accounts (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('candidate','employer','recruiter','admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE jusoor_accounts DROP CONSTRAINT IF EXISTS jusoor_accounts_role_check;
ALTER TABLE jusoor_accounts ADD CONSTRAINT jusoor_accounts_role_check CHECK (role IN ('candidate','employer','recruiter','admin'));
-- Preserve the earlier account implementation without inferring ownership:
-- these rows already use authenticated Clerk IDs, not names or emails.
CREATE TABLE IF NOT EXISTS jusoor_users (
  clerk_user_id text PRIMARY KEY,
  role text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE jusoor_users ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE jusoor_users ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
-- Preserve existing access decisions; do not overwrite a disabled or demoted user
-- with an older ownership-table copy.
INSERT INTO jusoor_users(clerk_user_id,role,created_at)
  SELECT user_id,CASE WHEN role='candidate' THEN 'talent' ELSE role END,created_at
  FROM jusoor_accounts ON CONFLICT(clerk_user_id) DO NOTHING;
INSERT INTO jusoor_accounts(user_id,role,created_at)
  SELECT clerk_user_id, CASE WHEN role='talent' THEN 'candidate' ELSE role END, created_at
  FROM jusoor_users WHERE role IN ('talent','employer','recruiter','admin')
  ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role;
CREATE OR REPLACE FUNCTION jusoor_sync_account_identity() RETURNS trigger AS $$
BEGIN
  INSERT INTO jusoor_accounts(user_id,role,created_at)
  VALUES (NEW.clerk_user_id,CASE WHEN NEW.role='talent' THEN 'candidate' ELSE NEW.role END,NEW.created_at)
  ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS jusoor_sync_account_identity ON jusoor_users;
CREATE TRIGGER jusoor_sync_account_identity AFTER INSERT OR UPDATE OF role ON jusoor_users
  FOR EACH ROW EXECUTE FUNCTION jusoor_sync_account_identity();
CREATE TABLE IF NOT EXISTS jusoor_invitations (
  id serial PRIMARY KEY,
  email text NOT NULL,
  role text NOT NULL,
  clerk_invitation_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  invited_by text NOT NULL REFERENCES jusoor_users(clerk_user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS jusoor_invitations_pending_email
  ON jusoor_invitations(email) WHERE status='pending';
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS owner_id text REFERENCES jusoor_accounts(user_id);
ALTER TABLE jusoor_jobs ADD COLUMN IF NOT EXISTS owner_id text REFERENCES jusoor_accounts(user_id);
ALTER TABLE jusoor_applications ADD COLUMN IF NOT EXISTS cover_note text NOT NULL DEFAULT '';
ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS is_example boolean NOT NULL DEFAULT false;
ALTER TABLE jusoor_jobs ADD COLUMN IF NOT EXISTS is_example boolean NOT NULL DEFAULT false;
ALTER TABLE jusoor_applications ADD COLUMN IF NOT EXISTS is_example boolean NOT NULL DEFAULT false;
ALTER TABLE jusoor_activity ADD COLUMN IF NOT EXISTS is_example boolean NOT NULL DEFAULT false;
ALTER TABLE jusoor_activity ADD COLUMN IF NOT EXISTS owner_id text REFERENCES jusoor_users(clerk_user_id) ON DELETE CASCADE;
-- Switch only the earlier owner-ID foreign keys, keeping every ownership value.
DO $$
DECLARE target regclass; old_key record;
BEGIN
  FOREACH target IN ARRAY ARRAY['jusoor_talents'::regclass,'jusoor_jobs'::regclass] LOOP
    FOR old_key IN
      SELECT c.conname FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
      WHERE c.conrelid=target AND c.confrelid='jusoor_users'::regclass
        AND c.contype='f' AND a.attname='owner_id'
    LOOP
      EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',target,old_key.conname);
    END LOOP;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
      WHERE c.conrelid=target AND c.confrelid='jusoor_accounts'::regclass
        AND c.contype='f' AND a.attname='owner_id'
    ) THEN
      EXECUTE format('ALTER TABLE %s ADD FOREIGN KEY (owner_id) REFERENCES jusoor_accounts(user_id)',target);
    END IF;
  END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS jusoor_talents_owner_idx ON jusoor_talents(owner_id);
CREATE INDEX IF NOT EXISTS jusoor_jobs_owner_idx ON jusoor_jobs(owner_id);
COMMIT;
