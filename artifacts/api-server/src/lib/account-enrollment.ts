import { clerkClient } from "@clerk/express";
import { pool } from "@workspace/db";
import { isConfiguredOwner } from "./jusoor-access";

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
    // Serialize invitation redemption, including
    // concurrent requests for a not-yet-enrolled identity.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('jusoor_account_enrollment'))");
    const existing = await client.query(
      `SELECT clerk_user_id AS "userId",role,email,is_active AS "isActive"
          ,EXISTS(SELECT 1 FROM jusoor_admin_grants g WHERE g.user_id=jusoor_users.clerk_user_id) AS "hasAdminGrant"
       FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE`, [userId]);
    if (existing.rows[0]?.isActive === false) {
      await client.query("ROLLBACK");
      return null;
    }
    const configuredOwner = isConfiguredOwner(userId);
    if (existing.rows[0]) {
      const result = await client.query(
        `UPDATE jusoor_users SET email=$2,role=$3 WHERE clerk_user_id=$1
         RETURNING clerk_user_id AS "userId",role,email,is_active AS "isActive"`,
        [userId,email,configuredOwner ? "admin" : existing.rows[0].role]);
      await client.query("COMMIT");
      return {
        account: {
          ...result.rows[0],
          hasAdminAccess: configuredOwner || (result.rows[0].role === "admin" && existing.rows[0].hasAdminGrant),
        },
        created: false,
      };
    }
    const invitation = await client.query(
      `SELECT id,role,invited_by AS "invitedBy" FROM jusoor_invitations
       WHERE email=$1 AND status='pending'
         AND (role <> 'admin' OR NOT EXISTS (
           SELECT 1 FROM jusoor_invitations accepted
           WHERE accepted.email=jusoor_invitations.email
             AND accepted.role='admin' AND accepted.status='accepted'
         ))
       ORDER BY id DESC LIMIT 1 FOR UPDATE`, [email]);
    const invited = invitation.rows[0];
    const role = configuredOwner ? "admin" :
      invited && ["admin", "talent", "recruiter"].includes(invited.role) ? invited.role : requestedRole;
    if (!role) { await client.query("ROLLBACK"); return null; }
    const result = await client.query(
      `INSERT INTO jusoor_users(clerk_user_id,email,role) VALUES ($1,$2,$3)
       RETURNING clerk_user_id AS "userId",role,email,is_active AS "isActive"`, [userId,email,role]);
    if (role === "admin" && !configuredOwner) {
      await client.query("INSERT INTO jusoor_admin_grants(user_id) VALUES ($1) ON CONFLICT DO NOTHING", [userId]);
      if (invited?.role === "admin") {
        await client.query(
          `INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role)
           VALUES ($1,$2,'unassigned','admin')`,
          [invited.invitedBy,userId],
        );
      }
    }
    if (invited && !configuredOwner) await client.query("UPDATE jusoor_invitations SET status='accepted' WHERE id=$1", [invited.id]);
    await client.query("COMMIT");
    return { account: { ...result.rows[0], hasAdminAccess: role === "admin" }, created: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally { client.release(); }
}
