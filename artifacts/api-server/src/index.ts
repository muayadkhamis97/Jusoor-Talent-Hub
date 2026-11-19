import app from "./app";
import { logger } from "./lib/logger";
import { migrateAccounts } from "./lib/migrate-accounts";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Run against this environment's database, never at build time. Do not serve
// partially protected endpoints if the ownership schema cannot be established.
await migrateAccounts(new URL("./", import.meta.url));

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
