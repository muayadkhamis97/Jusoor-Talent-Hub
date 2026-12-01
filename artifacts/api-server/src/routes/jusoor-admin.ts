import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { pool } from "@workspace/db";
import {
  GetAdminOverviewResponse, CreateAdminInviteBody, CreateAdminInviteResponse,
  GetAdminApprovalsResponse, ReviewAdminApprovalBody, ReviewAdminApprovalParams, ReviewAdminApprovalResponse,
  DeleteAdminInviteParams, UpdateAdminAccountParams, UpdateAdminAccountBody, UpdateAdminAccountResponse,
  GetAdminRoleChangesQueryParams, GetAdminRoleChangesResponse,
  ExportAdminRoleChangesQueryParams,
} from "@workspace/api-zod";
import { actorOf, canManageRecruiters, hasConfiguredOwner, isConfiguredOwner, requireRoles } from "../lib/jusoor-access";

const router = Router();
router.use(requireRoles("admin"));
router.get("/approvals", async (_req, res) => {
  const [talents, jobs, applications, deactivationRequests] = await Promise.all([
    pool.query(`SELECT t.id,t.name,t.role,t.location,t.created_at::text AS "createdAt"
      FROM jusoor_talents t
      WHERE t.approval_status='pending' AND t.is_example=false AND t.owner_id IS NOT NULL
      ORDER BY t.created_at,t.id`),
    pool.query(`SELECT j.id,j.title,j.company,j.location,j.status,j.created_at::text AS "createdAt"
      FROM jusoor_jobs j
      WHERE j.approval_status='pending' AND j.is_example=false AND j.owner_id IS NOT NULL
      ORDER BY j.created_at,j.id`),
    pool.query(`SELECT a.id,a.talent_id AS "talentId",t.name AS "talentName",t.role AS "talentRole",
        a.job_id AS "jobId",j.title AS "jobTitle",j.company,a.created_at::text AS "createdAt",
        a.cover_note AS "coverNote",
        (t.deactivation_status<>'deactivated' AND t.approval_status='approved' AND j.approval_status='approved' AND j.status='Open') AS "canApprove",
        CASE WHEN t.deactivation_status='deactivated' THEN 'Candidate profile has been deactivated.'
          WHEN t.approval_status<>'approved' THEN 'Candidate profile needs approval first.'
          WHEN j.approval_status<>'approved' THEN 'Job posting needs approval first.'
          WHEN j.status<>'Open' THEN 'Job is closed.'
          ELSE NULL END AS "blockedReason"
      FROM jusoor_applications a
      JOIN jusoor_talents t ON t.id=a.talent_id
      JOIN jusoor_jobs j ON j.id=a.job_id
      WHERE a.approval_status='pending' AND a.is_example=false
        AND t.is_example=false AND j.is_example=false
        AND t.owner_id IS NOT NULL AND j.owner_id IS NOT NULL
      ORDER BY a.created_at,a.id`),
    pool.query(`SELECT t.id,t.name,t.role,t.location,t.created_at::text AS "createdAt",
        t.deactivation_requested_at::text AS "requestedAt"
      FROM jusoor_talents t
      WHERE t.deactivation_status='pending' AND t.is_example=false AND t.owner_id IS NOT NULL
      ORDER BY t.deactivation_requested_at,t.id`),
  ]);
  res.json(GetAdminApprovalsResponse.parse({
    talents: talents.rows,
    jobs: jobs.rows,
    applications: applications.rows,
    deactivationRequests: deactivationRequests.rows,
  }));
});
router.patch("/approvals/:kind/:id", async (req, res): Promise<void> => {
  const params = ReviewAdminApprovalParams.safeParse(req.params);
  const parsed = ReviewAdminApprovalBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid review decision." }); return; }
  const { kind, id } = params.data;
  const { approvalStatus } = parsed.data;
  const actor = actorOf(res)!;
  const tables = { talents: "jusoor_talents", jobs: "jusoor_jobs", applications: "jusoor_applications" } as const;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (kind === "deactivations") {
      const pending = await client.query(
        `SELECT id FROM jusoor_talents
         WHERE id=$1 AND deactivation_status='pending' AND is_example=false AND owner_id IS NOT NULL
         FOR UPDATE`,
        [id],
      );
      if (!pending.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ error: "Pending deactivation request not found." }); return; }
      const deactivationStatus = approvalStatus === "approved" ? "deactivated" : "rejected";
      await client.query(
        `UPDATE jusoor_talents SET deactivation_status=$1 WHERE id=$2 AND deactivation_status='pending'`,
        [deactivationStatus,id],
      );
      await client.query("INSERT INTO jusoor_activity(message,owner_id) VALUES ($1,$2)", [
        `jusoor_talents: record ${id} deactivation ${approvalStatus}`,
        actor.userId,
      ]);
      await client.query("COMMIT");
      res.json(ReviewAdminApprovalResponse.parse({ kind, id, approvalStatus }));
      return;
    }
    if (kind === "applications") {
      const row = (await client.query(`SELECT a.id,t.approval_status AS "talentStatus",t.deactivation_status AS "talentDeactivationStatus",
          j.approval_status AS "jobApprovalStatus",j.status AS "jobStatus"
        FROM jusoor_applications a
        JOIN jusoor_talents t ON t.id=a.talent_id
        JOIN jusoor_jobs j ON j.id=a.job_id
        WHERE a.id=$1 AND a.approval_status='pending' AND a.is_example=false
          AND t.is_example=false AND j.is_example=false
          AND t.owner_id IS NOT NULL AND j.owner_id IS NOT NULL
        FOR UPDATE OF a,t,j`, [id])).rows[0] as {
          id: number; talentStatus: string; talentDeactivationStatus: string; jobApprovalStatus: string; jobStatus: string;
        } | undefined;
      if (!row) { await client.query("ROLLBACK"); res.status(404).json({ error: "Pending item not found." }); return; }
      if (approvalStatus === "approved" && row.talentDeactivationStatus === "deactivated") {
        await client.query("ROLLBACK"); res.status(409).json({ error: "The candidate profile has been deactivated." }); return;
      }
      if (approvalStatus === "approved" && row.talentStatus !== "approved") {
        await client.query("ROLLBACK"); res.status(409).json({ error: "Approve the candidate profile before approving this application." }); return;
      }
      if (approvalStatus === "approved" && (row.jobApprovalStatus !== "approved" || row.jobStatus !== "Open")) {
        await client.query("ROLLBACK"); res.status(409).json({ error: "Approve and open the job before approving this application." }); return;
      }
    } else {
      const row = await client.query(
        `SELECT id FROM ${tables[kind]} WHERE id=$1 AND approval_status='pending' AND is_example=false AND owner_id IS NOT NULL FOR UPDATE`,
        [id],
      );
      if (!row.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ error: "Pending item not found." }); return; }
    }
    const updated = await client.query(
      `UPDATE ${tables[kind]} SET approval_status=$1 WHERE id=$2 AND approval_status='pending' RETURNING id`,
      [approvalStatus,id],
    );
    if (!updated.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ error: "Pending item not found." }); return; }
    await client.query("INSERT INTO jusoor_activity(message,owner_id) VALUES ($1,$2)", [
      `${kind}: record ${id} ${approvalStatus}`,
      actor.userId,
    ]);
    await client.query("COMMIT");
    res.json(ReviewAdminApprovalResponse.parse({ kind, id, approvalStatus }));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});
router.get("/overview", async (_req, res) => {
  const actor = actorOf(res)!;
  const [accounts, invites, talents, jobs, applications, roleChanges] = await Promise.all([
    pool.query(`SELECT u.clerk_user_id AS "userId",COALESCE(u.email,'') AS email,u.role,u.is_active AS "isActive",u.created_at::text AS "createdAt",
        EXISTS(SELECT 1 FROM jusoor_admin_grants g WHERE g.user_id=u.clerk_user_id) AS "hasAdminGrant"
      FROM jusoor_users u ORDER BY u.created_at DESC,u.clerk_user_id`),
    pool.query(`SELECT id,email,role,created_at::text AS "createdAt" FROM jusoor_invitations WHERE status='pending' ORDER BY created_at DESC`),
    pool.query("SELECT count(*)::int AS count FROM jusoor_talents WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_jobs WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_applications WHERE is_example=false"),
    pool.query(`SELECT actor_user_id AS "actorUserId",target_user_id AS "targetUserId",
      from_role AS "fromRole",to_role AS "toRole",changed_at::text AS "changedAt"
      FROM jusoor_role_audit ORDER BY changed_at DESC,id DESC LIMIT 50`),
  ]);
  res.json(GetAdminOverviewResponse.parse({
    accounts: accounts.rows.map(({ hasAdminGrant, ...account }) => ({
      ...account,
      isProtectedOwner: isConfiguredOwner(account.userId),
      hasAdminAccess: account.role === "admin" && (isConfiguredOwner(account.userId) || hasAdminGrant),
    })),
    invites: invites.rows,
    roleChanges: roleChanges.rows,
    canManageRecruiters: canManageRecruiters(actor.userId),
    hasConfiguredOwner: hasConfiguredOwner(),
    counts: { talents: talents.rows[0].count, jobs: jobs.rows[0].count, applications: applications.rows[0].count },
  }));
});
router.get("/role-changes", async (req, res) => {
  const actor = actorOf(res);
  if (!actor || !canManageRecruiters(actor.userId)) {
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
  if (!actor || !canManageRecruiters(actor.userId)) {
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
  if (!parsed.success) { res.status(400).json({ error: "Enter a valid email and choose an allowed account role." }); return; }
  const actor = actorOf(res)!;
  if (parsed.data.role === "recruiter" && !canManageRecruiters(actor.userId)) {
    res.status(403).json({ error: "Only the configured owner can invite recruiters." }); return;
  }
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
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT clerk_invitation_id FROM jusoor_invitations WHERE id=$1 AND status='pending' FOR UPDATE",
      [params.data.id],
    );
    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Pending invitation not found." });
      return;
    }
    // Keep enrollment from accepting this invitation between Clerk revocation
    // and the database status change.
    try { await clerkClient.invitations.revokeInvitation(result.rows[0].clerk_invitation_id); }
    catch {
      await client.query("ROLLBACK");
      res.status(502).json({ error: "The invitation could not be cancelled. Please try again." });
      return;
    }
    const updated = await client.query(
      "UPDATE jusoor_invitations SET status='cancelled' WHERE id=$1 AND status='pending' RETURNING id",
      [params.data.id],
    );
    if (!updated.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Pending invitation not found." });
      return;
    }
    await client.query("COMMIT");
    res.sendStatus(204);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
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
    const existing = await client.query(
      `SELECT role,is_active,
        EXISTS(SELECT 1 FROM jusoor_admin_grants g WHERE g.user_id=jusoor_users.clerk_user_id) AS "hasAdminGrant"
       FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE`, [params.data.userId]);
    if (!existing.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Account not found or cannot be changed." }); return;
    }
    if ((existing.rows[0].role === "recruiter" || parsed.data.role === "recruiter") && !canManageRecruiters(userId)) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "Only the configured owner can grant or revoke recruiter access." }); return;
    }
    const previousRole = existing.rows[0].role === "admin" && !existing.rows[0].hasAdminGrant
      ? "unassigned"
      : existing.rows[0].role;
    const nextRole = parsed.data.role ?? existing.rows[0].role;
    const roleAccessChanged = parsed.data.role !== undefined && previousRole !== nextRole;
    const result = await client.query(
      `UPDATE jusoor_users SET is_active=$1,role=COALESCE($2,role) WHERE clerk_user_id=$3
       RETURNING clerk_user_id AS "userId",COALESCE(email,'') AS email,role,is_active AS "isActive",created_at::text AS "createdAt"`,
      [parsed.data.isActive,parsed.data.role ?? null,params.data.userId]);
    if (parsed.data.role === "admin") {
      await client.query("INSERT INTO jusoor_admin_grants(user_id) VALUES ($1) ON CONFLICT DO NOTHING", [params.data.userId]);
    } else if (parsed.data.role !== undefined) {
      await client.query("DELETE FROM jusoor_admin_grants WHERE user_id=$1", [params.data.userId]);
    }
    if (roleAccessChanged) {
      await client.query(`INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role)
        VALUES ($1,$2,$3,$4)`, [userId,params.data.userId,previousRole,nextRole]);
    }
    await client.query("COMMIT");
    res.json(UpdateAdminAccountResponse.parse({
      ...result.rows[0],
      isProtectedOwner: false,
      hasAdminAccess: result.rows[0].role === "admin" && (existing.rows[0].hasAdminGrant || parsed.data.role === "admin"),
    }));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally { client.release(); }
});
export default router;
