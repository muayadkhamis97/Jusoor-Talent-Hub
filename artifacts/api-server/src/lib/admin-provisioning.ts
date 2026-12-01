import { pool } from "@workspace/db";
import { isConfiguredOwner } from "./jusoor-access";

export type ClerkEmailUser = {
  id: string;
  primaryEmailAddressId: string | null;
  emailAddresses: Array<{
    id: string;
    emailAddress: string;
    verification?: { status?: string | null } | null;
  }>;
};

export function findVerifiedPrimaryEmailUser(users: ClerkEmailUser[], email: string): ClerkEmailUser {
  const normalizedEmail = email.trim().toLowerCase();
  const matches = users.filter((user) => {
    const primary = user.emailAddresses.find((entry) => entry.id === user.primaryEmailAddressId);
    return primary?.emailAddress.trim().toLowerCase() === normalizedEmail
      && primary.verification?.status === "verified";
  });
  if (matches.length !== 1) {
    throw new Error(matches.length === 0
      ? "No user has this verified primary email in the current Clerk environment."
      : "More than one user has this verified primary email; no account was changed.");
  }
  return matches[0];
}

export async function grantAdminUser(input: {
  userId: string;
  email: string;
  operatorUserId: string;
}, connection?: Awaited<ReturnType<typeof pool.connect>>) {
  const email = input.email.trim().toLowerCase();
  const operatorUserId = input.operatorUserId.trim();
  if (!email || !operatorUserId) throw new Error("A verified email and operator user ID are required.");
  if (isConfiguredOwner(input.userId)) return { granted: false, protectedOwner: true };

  const ownClient = connection ? null : await pool.connect();
  const client = connection ?? ownClient!;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('jusoor_admin_bootstrap'))");
    const operatorIsOwner = isConfiguredOwner(operatorUserId);
    const operator = await client.query(
      `SELECT u.role,u.is_active,
        EXISTS(SELECT 1 FROM jusoor_admin_grants g WHERE g.user_id=u.clerk_user_id) AS "hasAdminGrant"
       FROM jusoor_users u WHERE u.clerk_user_id=$1`, [operatorUserId]);
    const activeAdmins = await client.query(
      `SELECT count(*)::int AS count FROM jusoor_users u
       JOIN jusoor_admin_grants g ON g.user_id=u.clerk_user_id
       WHERE u.is_active=true AND u.role='admin'`,
    );
    const bootstrapAvailable = !process.env.JUSOOR_OWNER_USER_ID?.trim() && activeAdmins.rows[0].count === 0;
    const isSelfBootstrap = operatorUserId === input.userId;
    if (isSelfBootstrap && !bootstrapAvailable) {
      throw new Error("Self-bootstrap is allowed only when no owner or active admin exists.");
    }
    if (!isSelfBootstrap && !operatorIsOwner && (!operator.rows[0] || operator.rows[0].is_active === false)) {
      throw new Error("The operator must be an active account in the current environment.");
    }
    const operatorIsAdmin = operatorIsOwner
      || (operator.rows[0]?.role === "admin" && operator.rows[0]?.hasAdminGrant === true);
    if (!isSelfBootstrap && !operatorIsAdmin && !bootstrapAvailable) {
      throw new Error("Only an existing admin or configured owner can grant admin access.");
    }
    const pendingInvite = await client.query(
      "SELECT 1 FROM jusoor_invitations WHERE email=$1 AND status='pending' LIMIT 1", [email]);
    if (pendingInvite.rowCount) {
      throw new Error("Cancel or complete the pending invitation before granting admin access.");
    }
    const existing = await client.query(
      `SELECT role,is_active,
        EXISTS(SELECT 1 FROM jusoor_admin_grants g WHERE g.user_id=jusoor_users.clerk_user_id) AS "hasAdminGrant"
       FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE`, [input.userId]);
    if (existing.rows[0]?.is_active === false) {
      throw new Error("This account is disabled; restore it through an authorized admin first.");
    }
    const previousRole = existing.rows[0]?.role === "admin" && !existing.rows[0]?.hasAdminGrant
      ? "unassigned"
      : existing.rows[0]?.role ?? "unassigned";
    const alreadyGranted = existing.rows[0]?.role === "admin" && existing.rows[0]?.hasAdminGrant === true;
    if (alreadyGranted) {
      await client.query("COMMIT");
      return { granted: false, protectedOwner: false };
    }
    if (existing.rows[0]) {
      await client.query("UPDATE jusoor_users SET email=$2,role='admin' WHERE clerk_user_id=$1", [input.userId,email]);
    } else {
      await client.query("INSERT INTO jusoor_users(clerk_user_id,email,role) VALUES ($1,$2,'admin')", [input.userId,email]);
    }
    await client.query("INSERT INTO jusoor_admin_grants(user_id) VALUES ($1) ON CONFLICT DO NOTHING", [input.userId]);
    await client.query(
      `INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role)
       VALUES ($1,$2,$3,'admin')`, [operatorUserId,input.userId,previousRole]);
    await client.query("COMMIT");
    return { granted: true, protectedOwner: false };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    ownClient?.release();
  }
}
