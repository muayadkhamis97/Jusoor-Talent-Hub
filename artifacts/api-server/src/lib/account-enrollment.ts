import { clerkClient } from "@clerk/express";
import { pool } from "@workspace/db";

export type VerifiedEmail = (userId: string) => Promise<string | null>;
export const verifiedPrimaryEmail: VerifiedEmail = async (userId) => {
  const user = await clerkClient.users.getUser(userId);
  const primary = user.emailAddresses.find((entry) => entry.id === user.primaryEmailAddressId);
  return primary?.verification?.status === "verified" ? primary.emailAddress.trim().toLowerCase() : null;
};

// Users is the access-control authority. Its trigger maintains the ownership FK
// identity table, including when an administrator changes a member's role.
export async function resolveAccount(userId: string, email: string, requestedRole?: "talent" | "employer") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize initial-admin selection and invitation redemption, including
    // concurrent requests for a not-yet-enrolled identity.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('jusoor_account_enrollment'))");
    const existing = await client.query(
      `SELECT clerk_user_id AS "userId",role,email,is_active AS "isActive"
       FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE`, [userId]);
    if (existing.rows[0]?.isActive === false) {
      await client.query("ROLLBACK");
      return null;
    }
    const bootstrap = process.env.JUSOOR_INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
    const initialAdmin = bootstrap === email && !(await client.query(
      "SELECT 1 FROM jusoor_users WHERE role='admin' AND clerk_user_id<>$1", [userId])).rowCount;
    if (existing.rows[0]) {
      const result = await client.query(
        `UPDATE jusoor_users SET email=$2,role=$3 WHERE clerk_user_id=$1
         RETURNING clerk_user_id AS "userId",role,email,is_active AS "isActive"`,
        [userId,email,initialAdmin ? "admin" : existing.rows[0].role]);
      await client.query("COMMIT");
      return { account: result.rows[0], created: false };
    }
    const invitation = await client.query(
      "SELECT id,role FROM jusoor_invitations WHERE email=$1 AND status='pending' ORDER BY id DESC LIMIT 1 FOR UPDATE", [email]);
    const invited = invitation.rows[0];
    const role = initialAdmin ? "admin" :
      invited && ["talent", "recruiter"].includes(invited.role) ? invited.role : requestedRole;
    if (!role) { await client.query("ROLLBACK"); return null; }
    const result = await client.query(
      `INSERT INTO jusoor_users(clerk_user_id,email,role) VALUES ($1,$2,$3)
       RETURNING clerk_user_id AS "userId",role,email,is_active AS "isActive"`, [userId,email,role]);
    if (invited && !initialAdmin) await client.query("UPDATE jusoor_invitations SET status='accepted' WHERE id=$1", [invited.id]);
    await client.query("COMMIT");
    return { account: result.rows[0], created: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally { client.release(); }
}
