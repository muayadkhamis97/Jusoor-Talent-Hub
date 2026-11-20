import { pool } from "@workspace/db";
import { logger } from "../lib/logger";
import { cancelOwnerHandoff, completeOwnerHandoff, prepareOwnerHandoff } from "../lib/owner-handoff";

function option(name: string): string {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  if (!value || value.startsWith("--")) throw new Error(`Missing ${name}.`);
  return value;
}

const [command, value] = process.argv.slice(2);

try {
  if (command === "prepare" && value) {
    const id = await prepareOwnerHandoff({
      newOwnerUserId: value,
      confirmedNewOwnerUserId: option("--confirm-new-owner"),
      operatorId: option("--operator"),
      reason: option("--reason"),
    });
    logger.info({ handoffId: id }, "Owner handoff prepared. Change the configured secret, restart the API, then complete this handoff.");
  } else if (command === "complete" && value) {
    await completeOwnerHandoff(value, option("--operator"));
    logger.info({ handoffId: value }, "Owner handoff completed and audited.");
  } else if (command === "cancel" && value) {
    await cancelOwnerHandoff(value, option("--operator"), option("--reason"));
    logger.info({ handoffId: value }, "Owner handoff cancelled and audited.");
  } else {
    throw new Error(
      "Usage: pnpm --filter @workspace/api-server owner:handoff prepare <new-owner-clerk-user-id> --confirm-new-owner <same-id> --operator <trusted-operator-id> --reason <reason> | complete <handoff-id> --operator <trusted-operator-id> | cancel <handoff-id> --operator <trusted-operator-id> --reason <reason>",
    );
  }
} catch (error) {
  logger.error({ message: error instanceof Error ? error.message : "Owner handoff failed" }, "Owner handoff operation failed");
  process.exitCode = 1;
} finally {
  await pool.end();
}
