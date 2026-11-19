import { pool } from "@workspace/db";
import { logger } from "../lib/logger";
import { migrateAccounts } from "../lib/migrate-accounts";

try {
  await migrateAccounts();
  logger.info("Account and role-audit migrations applied; legacy demo records remain unowned.");
} catch (err) {
  logger.error({ err }, "Secure account migration failed");
  process.exitCode = 1;
} finally { await pool.end(); }
