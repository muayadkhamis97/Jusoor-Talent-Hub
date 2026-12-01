import { readFile } from "node:fs/promises";
import { pool } from "@workspace/db";

type MigrationClient = { query(sql: string): Promise<unknown> };
// Build copies both SQL files beside the bundled server. The CLI uses the
// workspace copies. An injected, pinned connection supports isolated-schema tests.
export async function migrateAccounts(
  directory = new URL("../../../../lib/db/migrations/", import.meta.url),
  connection?: MigrationClient,
) {
  const ownClient = connection ? null : await pool.connect();
  const client = connection ?? ownClient!;
  try {
    for (const filename of ["0000_recruitment_baseline.sql", "0001_secure_accounts.sql", "0002_role_audit.sql", "0003_owner_handoff_audit.sql", "0004_private_profile_media.sql", "0005_admin_grants.sql", "0006_talent_deactivation.sql"]) {
      await client.query(await readFile(new URL(filename, directory), "utf8"));
    }
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally { ownClient?.release(); }
}
