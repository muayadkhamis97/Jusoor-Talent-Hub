BEGIN;
SELECT pg_advisory_xact_lock(hashtext('jusoor_owner_handoff_audit_migration'));
CREATE TABLE IF NOT EXISTS jusoor_owner_handoff_audit (
  id bigserial PRIMARY KEY,
  from_owner_user_id text NOT NULL,
  to_owner_user_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('prepared','completed','cancelled')),
  prepared_by text NOT NULL,
  reason text NOT NULL,
  prepared_at timestamptz NOT NULL DEFAULT now(),
  completed_by text,
  completed_at timestamptz,
  cancelled_by text,
  cancellation_reason text,
  cancelled_at timestamptz,
  CHECK (from_owner_user_id <> to_owner_user_id),
  CHECK (
    (status = 'prepared' AND completed_by IS NULL AND completed_at IS NULL AND cancelled_by IS NULL AND cancelled_at IS NULL)
    OR (status = 'completed' AND completed_by IS NOT NULL AND completed_at IS NOT NULL AND cancelled_by IS NULL AND cancelled_at IS NULL)
    OR (status = 'cancelled' AND completed_by IS NULL AND completed_at IS NULL AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS jusoor_owner_handoff_one_prepared_idx
  ON jusoor_owner_handoff_audit ((status)) WHERE status = 'prepared';
CREATE INDEX IF NOT EXISTS jusoor_owner_handoff_audit_created_idx
  ON jusoor_owner_handoff_audit(prepared_at DESC, id DESC);
COMMIT;
