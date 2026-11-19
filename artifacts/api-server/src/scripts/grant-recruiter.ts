import { clerkClient } from "@clerk/express";
import { pool } from "@workspace/db";
import { logger } from "../lib/logger";

// Explicit operator action only. Never run automatically or grant the first sign-up.
const email = process.argv[2]?.trim().toLowerCase();
try {
  if (!email || !email.includes("@")) throw new Error("Usage: pnpm --filter @workspace/api-server grant:recruiter <verified-email>");
  const users = await clerkClient.users.getUserList({ emailAddress: [email] });
  const matches = users.data.filter((user) => user.emailAddresses.some((address) =>
    address.emailAddress.toLowerCase() === email && address.verification?.status === "verified"));
  if (matches.length !== 1) throw new Error("Exactly one existing Clerk user with this verified email is required. Ask the user to sign up and verify first.");
  const user = matches[0]!;
  await pool.query(`INSERT INTO jusoor_users (clerk_user_id,role) VALUES ($1,'recruiter')
    ON CONFLICT (clerk_user_id) DO UPDATE SET role='recruiter' WHERE jusoor_users.role <> 'admin'`, [user.id]);
  logger.info("Recruiter access granted in the currently configured environment.");
} catch (err) {
  // Do not log the email or raw provider responses.
  logger.error({ message: err instanceof Error ? err.message : "Grant failed" }, "Could not grant recruiter access");
  process.exitCode = 1;
} finally { await pool.end(); }
