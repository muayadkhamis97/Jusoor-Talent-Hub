-- Preserve existing demo data. New databases receive the original recruitment
-- schema before the additive account/ownership migration runs.
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('jusoor_recruitment_baseline_migration'));
CREATE TABLE IF NOT EXISTS jusoor_talents (
  id serial PRIMARY KEY,
  name text NOT NULL,
  role text NOT NULL,
  location text NOT NULL,
  category text NOT NULL,
  skills text[] NOT NULL,
  experience integer NOT NULL,
  bio text NOT NULL,
  availability text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS jusoor_jobs (
  id serial PRIMARY KEY,
  title text NOT NULL,
  company text NOT NULL,
  location text NOT NULL,
  type text NOT NULL,
  category text NOT NULL,
  salary text NOT NULL,
  description text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS jusoor_applications (
  id serial PRIMARY KEY,
  talent_id integer NOT NULL REFERENCES jusoor_talents(id) ON DELETE CASCADE,
  job_id integer NOT NULL REFERENCES jusoor_jobs(id) ON DELETE CASCADE,
  stage text NOT NULL DEFAULT 'Applied',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jusoor_applications_talent_id_job_id_unique UNIQUE (talent_id, job_id)
);
CREATE TABLE IF NOT EXISTS jusoor_activity (
  id serial PRIMARY KEY,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
