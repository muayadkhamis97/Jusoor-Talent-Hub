-- Keep an independent, durable record of owner-approved role changes.
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('jusoor_role_audit_migration'));
CREATE TABLE IF NOT EXISTS jusoor_role_audit (
  id bigserial PRIMARY KEY,
  actor_user_id text NOT NULL,
  target_user_id text NOT NULL,
  from_role text NOT NULL,
  to_role text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jusoor_role_audit_changed_at_idx
  ON jusoor_role_audit(changed_at DESC, id DESC);
COMMIT;
