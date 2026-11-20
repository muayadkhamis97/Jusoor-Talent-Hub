import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { pool } from "@workspace/db";
import {
  GetAdminOverviewResponse, CreateAdminInviteBody, CreateAdminInviteResponse,
  DeleteAdminInviteParams, UpdateAdminAccountParams, UpdateAdminAccountBody, UpdateAdminAccountResponse,
  GetAdminRoleChangesQueryParams, GetAdminRoleChangesResponse,
  ExportAdminRoleChangesQueryParams,
} from "@workspace/api-zod";
import { actorOf, isConfiguredOwner, requireRoles } from "../lib/jusoor-access";

const router = Router();
router.use(requireRoles("admin"));
router.get("/overview", async (_req, res) => {
  const [accounts, invites, talents, jobs, applications, roleChanges] = await Promise.all([
    pool.query(`SELECT clerk_user_id AS "userId",COALESCE(email,'') AS email,role,is_active AS "isActive",created_at::text AS "createdAt" FROM jusoor_users ORDER BY created_at DESC,clerk_user_id`),
    pool.query(`SELECT id,email,role,created_at::text AS "createdAt" FROM jusoor_invitations WHERE status='pending' ORDER BY created_at DESC`),
    pool.query("SELECT count(*)::int AS count FROM jusoor_talents WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_jobs WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_applications WHERE is_example=false"),
    pool.query(`SELECT actor_user_id AS "actorUserId",target_user_id AS "targetUserId",
      from_role AS "fromRole",to_role AS "toRole",changed_at::text AS "changedAt"
      FROM jusoor_role_audit ORDER BY changed_at DESC,id DESC LIMIT 50`),
  ]);
  res.json(GetAdminOverviewResponse.parse({
    accounts: accounts.rows, invites: invites.rows,
    roleChanges: roleChanges.rows,
    counts: { talents: talents.rows[0].count, jobs: jobs.rows[0].count, applications: applications.rows[0].count },
  }));
});
router.get("/role-changes", async (req, res) => {
  const actor = actorOf(res);
  if (!actor || !isConfiguredOwner(actor.userId)) {
    res.status(403).json({ error: "Only the configured owner can view role-change history." }); return;
  }
  const parsed = GetAdminRoleChangesQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Invalid role-change history filters." }); return; }
  const requestedPage = parsed.data.page ?? 1;
  const pageSize = parsed.data.pageSize ?? 20;
  const staffUserId = parsed.data.staffUserId ?? null;
  const count = await pool.query(
    "SELECT count(*)::int AS total FROM jusoor_role_audit WHERE ($1::text IS NULL OR actor_user_id=$1)",
    [staffUserId],
  );
  const total = count.rows[0].total as number;
  const totalPages = Math.ceil(total / pageSize);
  const page = Math.min(requestedPage, Math.max(totalPages, 1));
  const changes = await pool.query(`SELECT actor_user_id AS "actorUserId",target_user_id AS "targetUserId",
    from_role AS "fromRole",to_role AS "toRole",changed_at::text AS "changedAt"
    FROM jusoor_role_audit WHERE ($1::text IS NULL OR actor_user_id=$1)
    ORDER BY changed_at DESC,id DESC LIMIT $2 OFFSET $3`,
  [staffUserId, pageSize, (page - 1) * pageSize]);
  res.json(GetAdminRoleChangesResponse.parse({
    roleChanges: changes.rows,
    page,
    pageSize,
    total,
    totalPages,
  }));
});
router.get("/role-changes/export", async (req, res): Promise<void> => {
  const actor = actorOf(res);
  if (!actor || !isConfiguredOwner(actor.userId)) {
    res.status(403).json({ error: "Only the configured owner can export role-change history." }); return;
  }
  const parsed = ExportAdminRoleChangesQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Invalid role-change history filters." }); return; }
  const staffUserId = parsed.data.staffUserId ?? null;
  const changes = await pool.query(`SELECT audit.actor_user_id AS "actorUserId",
      COALESCE(actor.email, '') AS "actorEmail",
      audit.target_user_id AS "targetUserId",
      COALESCE(target.email, '') AS "targetEmail",
      audit.from_role AS "fromRole",audit.to_role AS "toRole",
      to_char(audit.changed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "changedAt"
    FROM jusoor_role_audit audit
    LEFT JOIN jusoor_users actor ON actor.clerk_user_id=audit.actor_user_id
    LEFT JOIN jusoor_users target ON target.clerk_user_id=audit.target_user_id
    WHERE ($1::text IS NULL OR audit.actor_user_id=$1)
    ORDER BY audit.changed_at DESC,audit.id DESC`, [staffUserId]);
  const csvCell = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const rows = [
    ["Actor User ID", "Actor Email", "Target User ID", "Target Email", "Previous Role", "New Role", "Changed At (UTC)"],
    ...changes.rows.map((change) => [
      change.actorUserId as string,
      change.actorEmail as string,
      change.targetUserId as string,
      change.targetEmail as string,
      change.fromRole as string,
      change.toRole as string,
      change.changedAt as string,
    ]),
  ];
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="jusoor-role-change-history.csv"');
  res.send(`\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`);
});
router.post("/invites", async (req, res) => {
  const parsed = CreateAdminInviteBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Enter a valid email and choose recruiter or talent." }); return; }
  const email = parsed.data.email.trim().toLowerCase();
  const existing = await pool.query(
    `SELECT 1 FROM jusoor_users WHERE email=$1 UNION ALL SELECT 1 FROM jusoor_invitations WHERE email=$1 AND status='pending'`, [email]);
  if (existing.rowCount) { res.status(409).json({ error: "An account or pending invitation already exists for that email." }); return; }
  let invitationId: string | null = null;
  try {
    const invitation = await clerkClient.invitations.createInvitation({
      emailAddress: email, redirectUrl: "/welcome", expiresInDays: 30, ignoreExisting: false, notify: true,
    });
    invitationId = invitation.id;
    const saved = await pool.query(
      `INSERT INTO jusoor_invitations(email,role,clerk_invitation_id,invited_by) VALUES ($1,$2,$3,$4)
       RETURNING id,email,role,created_at::text AS "createdAt"`, [email,parsed.data.role,invitationId,actorOf(res)!.userId]);
    res.status(201).json(CreateAdminInviteResponse.parse(saved.rows[0]));
  } catch (error) {
    if (invitationId) {
      try { await clerkClient.invitations.revokeInvitation(invitationId); } catch { /* No app invitation was granted. */ }
    }
    const duplicate = error && typeof error === "object" && "code" in error && error.code === "23505";
    res.status(duplicate ? 409 : 502).json({ error: duplicate ? "A pending invitation already exists." : "The invitation could not be sent. Please try again." });
  }
});
router.delete("/invites/:id", async (req, res) => {
  const params = DeleteAdminInviteParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid invitation ID." }); return; }
  const result = await pool.query("SELECT clerk_invitation_id FROM jusoor_invitations WHERE id=$1 AND status='pending'", [params.data.id]);
  if (!result.rows[0]) { res.status(404).json({ error: "Pending invitation not found." }); return; }
  try { await clerkClient.invitations.revokeInvitation(result.rows[0].clerk_invitation_id); }
  catch { res.status(502).json({ error: "The invitation could not be cancelled. Please try again." }); return; }
  await pool.query("UPDATE jusoor_invitations SET status='cancelled' WHERE id=$1", [params.data.id]);
  res.sendStatus(204);
});
router.patch("/accounts/:userId", async (req, res) => {
  const params = UpdateAdminAccountParams.safeParse(req.params), parsed = UpdateAdminAccountBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid account update." }); return; }
  if (parsed.data.role !== undefined && parsed.data.confirmRoleChange !== true) {
    res.status(400).json({ error: "Confirm the account role change before submitting it." }); return;
  }
  const userId = actorOf(res)!.userId;
  if (params.data.userId === userId) { res.status(400).json({ error: "You cannot change your own platform access." }); return; }
  if (isConfiguredOwner(params.data.userId)) {
    res.status(400).json({ error: "The configured owner account cannot be changed here." }); return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT role,is_active FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE", [params.data.userId]);
    if (!existing.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Account not found or cannot be changed." }); return;
    }
    const result = await client.query(
      `UPDATE jusoor_users SET is_active=$1,role=COALESCE($2,role) WHERE clerk_user_id=$3
       RETURNING clerk_user_id AS "userId",COALESCE(email,'') AS email,role,is_active AS "isActive",created_at::text AS "createdAt"`,
      [parsed.data.isActive,parsed.data.role ?? null,params.data.userId]);
    if (parsed.data.role !== undefined && parsed.data.role !== existing.rows[0].role) {
      await client.query(`INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role)
        VALUES ($1,$2,$3,$4)`, [userId,params.data.userId,existing.rows[0].role,parsed.data.role]);
    }
    await client.query("COMMIT");
    res.json(UpdateAdminAccountResponse.parse(result.rows[0]));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally { client.release(); }
});
export default router;
