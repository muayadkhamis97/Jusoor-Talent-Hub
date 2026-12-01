-- Explicit grants separate trusted admins from legacy rows that happen to say "admin".
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('jusoor_admin_grants_migration'));
CREATE TABLE IF NOT EXISTS jusoor_admin_grants (
  user_id text PRIMARY KEY REFERENCES jusoor_users(clerk_user_id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
