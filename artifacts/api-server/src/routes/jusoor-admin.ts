import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { pool } from "@workspace/db";
import {
  GetAdminOverviewResponse, CreateAdminInviteBody, CreateAdminInviteResponse,
  DeleteAdminInviteParams, UpdateAdminAccountParams, UpdateAdminAccountBody, UpdateAdminAccountResponse,
} from "@workspace/api-zod";
import { actorOf, requireRoles } from "../lib/jusoor-access";

const router = Router();
router.use(requireRoles("admin"));
router.get("/overview", async (_req, res) => {
  const [accounts, invites, talents, jobs, applications] = await Promise.all([
    pool.query(`SELECT clerk_user_id AS "userId",COALESCE(email,'') AS email,role,is_active AS "isActive",created_at::text AS "createdAt" FROM jusoor_users ORDER BY created_at DESC,clerk_user_id`),
    pool.query(`SELECT id,email,role,created_at::text AS "createdAt" FROM jusoor_invitations WHERE status='pending' ORDER BY created_at DESC`),
    pool.query("SELECT count(*)::int AS count FROM jusoor_talents WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_jobs WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_applications WHERE is_example=false"),
  ]);
  res.json(GetAdminOverviewResponse.parse({
    accounts: accounts.rows, invites: invites.rows,
    counts: { talents: talents.rows[0].count, jobs: jobs.rows[0].count, applications: applications.rows[0].count },
  }));
});
router.post("/invites", async (req, res) => {
  const parsed = CreateAdminInviteBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Enter a valid email and choose recruiter or talent." }); return; }
  const email = parsed.data.email.trim().toLowerCase();
  if (email === process.env.JUSOOR_INITIAL_ADMIN_EMAIL?.trim().toLowerCase()) {
    res.status(409).json({ error: "That address is reserved for the initial platform administrator." }); return;
  }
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
  const userId = actorOf(res)!.userId;
  if (params.data.userId === userId) { res.status(400).json({ error: "You cannot change your own platform access." }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT role,is_active FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE", [params.data.userId]);
    if (!existing.rows[0] || existing.rows[0].role === "admin") {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Account not found or cannot be changed." }); return;
    }
    const result = await client.query(
      `UPDATE jusoor_users SET is_active=$1,role=COALESCE($2,role) WHERE clerk_user_id=$3
       RETURNING clerk_user_id AS "userId",COALESCE(email,'') AS email,role,is_active AS "isActive",created_at::text AS "createdAt"`,
      [parsed.data.isActive,parsed.data.role ?? null,params.data.userId]);
    await client.query("INSERT INTO jusoor_activity(message,owner_id) VALUES ($1,$2)", ["A member's platform access was updated",userId]);
    await client.query("COMMIT");
    res.json(UpdateAdminAccountResponse.parse(result.rows[0]));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally { client.release(); }
});
export default router;
