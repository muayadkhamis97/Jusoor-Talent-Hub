import { Router, type IRouter, type RequestHandler } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { pool } from "@workspace/db";
import {
  GetCurrentAccountResponse, CreateCurrentAccountBody, CreateCurrentAccountResponse,
  CreateTalentBody, UpdateTalentBody, UpdateTalentParams, DeleteTalentParams,
  ListTalentsResponse, CreateTalentResponse, UpdateTalentResponse,
  CreateJobBody, UpdateJobBody, UpdateJobParams, DeleteJobParams,
  ListJobsResponse, CreateJobResponse, UpdateJobResponse,
  CreateApplicationBody, UpdateApplicationBody, UpdateApplicationParams, DeleteApplicationParams,
  ListApplicationsResponse, CreateApplicationResponse, UpdateApplicationResponse,
  GetSummaryResponse, ListActivityResponse,
  GetAdminOverviewResponse, CreateAdminInviteBody, CreateAdminInviteResponse,
  DeleteAdminInviteParams, UpdateAdminAccountParams, UpdateAdminAccountBody,
  UpdateAdminAccountResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();
type AccountRole = "admin" | "recruiter" | "talent" | "employer";
const currentUserId = (req: Parameters<RequestHandler>[0]) => getAuth(req).userId;
const requireAuth: RequestHandler = (req, res, next) => {
  const userId = currentUserId(req);
  if (!userId) { res.status(401).json({ error: "Sign in to continue." }); return; }
  void pool.query("SELECT is_active FROM jusoor_users WHERE clerk_user_id=$1", [userId])
    .then(({ rows }) => {
      if (rows[0]?.is_active === false) { res.status(403).json({ error: "This account's access has been disabled." }); return; }
      next();
    })
    .catch(next);
};
const requireRole = (...roles: AccountRole[]): RequestHandler => async (req, res, next) => {
  const userId = currentUserId(req);
  if (!userId) { res.status(401).json({ error: "Sign in to continue." }); return; }
  const result = await pool.query("SELECT role FROM jusoor_users WHERE clerk_user_id=$1", [userId]);
  if (!result.rows[0]) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  if (!roles.includes(result.rows[0].role as AccountRole)) { res.status(403).json({ error: "You do not have permission to do that." }); return; }
  next();
};

async function verifiedPrimaryEmail(userId: string) {
  const user = await clerkClient.users.getUser(userId);
  const primary = user.emailAddresses.find((entry) => entry.id === user.primaryEmailAddressId);
  if (!primary || primary.verification?.status !== "verified") return null;
  return primary.emailAddress.trim().toLowerCase();
}

async function accountRole(userId: string): Promise<AccountRole | null> {
  const result = await pool.query("SELECT role FROM jusoor_users WHERE clerk_user_id=$1 AND is_active=true", [userId]);
  const role = result.rows[0]?.role;
  return role === "admin" || role === "recruiter" || role === "talent" || role === "employer" ? role : null;
}

async function resolveAccount(userId: string, email: string, requestedRole?: "talent" | "employer") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT clerk_user_id AS "userId",role,email,is_active AS "isActive"
       FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE`, [userId]);
    const bootstrapEmail = process.env.JUSOOR_INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
    if (existing.rows[0]) {
      const otherAdmin = await client.query(
        "SELECT 1 FROM jusoor_users WHERE role='admin' AND clerk_user_id<>$1 LIMIT 1", [userId]);
      const role = bootstrapEmail && bootstrapEmail === email && !otherAdmin.rowCount
        ? "admin"
        : existing.rows[0].role;
      const result = await client.query(
        `UPDATE jusoor_users SET email=$2,role=$3 WHERE clerk_user_id=$1
         RETURNING clerk_user_id AS "userId",role,email,is_active AS "isActive"`,
        [userId,email,role]);
      await client.query("COMMIT");
      return { account: result.rows[0], created: false };
    }

    let role: AccountRole | null = null;
    if (bootstrapEmail && bootstrapEmail === email) {
      const admin = await client.query("SELECT 1 FROM jusoor_users WHERE role='admin' LIMIT 1");
      if (!admin.rowCount) role = "admin";
    }
    if (!role) {
      const invite = await client.query(
        `SELECT id,role FROM jusoor_invitations
         WHERE email=$1 AND status='pending' ORDER BY id DESC LIMIT 1 FOR UPDATE`, [email]);
      if (invite.rows[0]) {
        const invitedRole = invite.rows[0].role;
        if (invitedRole === "recruiter" || invitedRole === "talent") {
          role = invitedRole;
          const created = await client.query(
            `INSERT INTO jusoor_users (clerk_user_id,email,role) VALUES ($1,$2,$3)
             ON CONFLICT (clerk_user_id) DO NOTHING
             RETURNING clerk_user_id AS "userId",role,email,is_active AS "isActive"`,
            [userId,email,role]);
          if (!created.rows[0]) {
            await client.query("ROLLBACK");
            const raced = await pool.query(
              `SELECT clerk_user_id AS "userId",role,email,is_active AS "isActive"
               FROM jusoor_users WHERE clerk_user_id=$1`, [userId]);
            return raced.rows[0] ? { account: raced.rows[0], created: false } : null;
          }
          await client.query("UPDATE jusoor_invitations SET status='accepted' WHERE id=$1", [invite.rows[0].id]);
          await client.query("COMMIT");
          return { account: created.rows[0], created: true };
        }
        await client.query("UPDATE jusoor_invitations SET status='cancelled' WHERE id=$1", [invite.rows[0].id]);
      }
    }
    if (!role && requestedRole) role = requestedRole;
    if (!role) { await client.query("ROLLBACK"); return null; }
    const result = await client.query(
      `INSERT INTO jusoor_users (clerk_user_id,email,role) VALUES ($1,$2,$3)
       ON CONFLICT (clerk_user_id) DO NOTHING
       RETURNING clerk_user_id AS "userId",role,email,is_active AS "isActive"`,
      [userId,email,role]);
    await client.query("COMMIT");
    if (result.rows[0]) return { account: result.rows[0], created: true };
    const raced = await pool.query(
      `SELECT clerk_user_id AS "userId",role,email,is_active AS "isActive"
       FROM jusoor_users WHERE clerk_user_id=$1`, [userId]);
    return raced.rows[0] ? { account: raced.rows[0], created: false } : null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

const talentSelect = `SELECT t.id,t.name,t.role,t.location,t.category,t.skills,t.experience,t.bio,t.availability,
 t.created_at::text AS "createdAt", COALESCE(t.owner_id=$1 OR (SELECT role='admin' FROM jusoor_users WHERE clerk_user_id=$1),false) AS "isOwner"
 FROM jusoor_talents t WHERE t.is_example=false`;
const jobSelect = `SELECT j.id,j.title,j.company,j.location,j.type,j.category,j.salary,j.description,j.status,
 j.created_at::text AS "createdAt",
 (SELECT count(*)::int FROM jusoor_applications a WHERE a.job_id=j.id AND a.is_example=false) AS "applicationCount",
 COALESCE(j.owner_id=$1 OR (SELECT role='admin' FROM jusoor_users WHERE clerk_user_id=$1),false) AS "isOwner" FROM jusoor_jobs j WHERE j.is_example=false`;
const appSelect = `SELECT a.id,a.talent_id AS "talentId",a.job_id AS "jobId",a.stage,
 CASE WHEN t.owner_id=$1 AND (SELECT role FROM jusoor_users WHERE clerk_user_id=$1) <> 'admin' THEN '' ELSE a.notes END AS notes,
 a.created_at::text AS "createdAt",t.name AS "talentName",t.role AS "talentRole",
 j.title AS "jobTitle",j.company,
 COALESCE(t.owner_id=$1 OR j.owner_id=$1 OR (SELECT role='admin' FROM jusoor_users WHERE clerk_user_id=$1),false) AS "isOwner",
 COALESCE(j.owner_id=$1 OR (SELECT role='admin' FROM jusoor_users WHERE clerk_user_id=$1),false) AS "canManage"
 FROM jusoor_applications a JOIN jusoor_talents t ON a.talent_id=t.id
 JOIN jusoor_jobs j ON a.job_id=j.id WHERE a.is_example=false`;

async function insertRecord(table: string, fields: string[], values: unknown[], message: string, userId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO ${table} (${fields.join(",")},owner_id) VALUES (${values.map((_, i) => `$${i + 1}`).join(",")},$${values.length + 1}) RETURNING id`,
      [...values, userId]);
    await client.query("INSERT INTO jusoor_activity (message,owner_id) VALUES ($1,$2)", [message, userId]);
    await client.query("COMMIT");
    return rows[0].id as number;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
async function updateRecord(table: string, id: number, fields: string[], values: unknown[], message: string, userId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE ${table} SET ${fields.map((f, i) => `${f}=$${i + 1}`).join(",")}
       WHERE id=$${values.length + 1} AND owner_id=$${values.length + 2} AND is_example=false RETURNING id`,
      [...values, id, userId]);
    if (result.rowCount) await client.query("INSERT INTO jusoor_activity (message,owner_id) VALUES ($1,$2)", [message,userId]);
    await client.query("COMMIT");
    return !!result.rowCount;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
const talentFields = ["name", "role", "location", "category", "skills", "experience", "bio", "availability"];
const jobFields = ["title", "company", "location", "type", "category", "salary", "description", "status"];

router.get("/me", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const email = await verifiedPrimaryEmail(userId);
  if (!email) { res.status(403).json({ error: "Verify your primary email address to continue." }); return; }
  const result = await resolveAccount(userId,email);
  if (!result) { res.status(404).json({ error: "Choose an account type to continue." }); return; }
  res.json(GetCurrentAccountResponse.parse(result.account));
});
router.post("/me", requireAuth, async (req, res) => {
  const parsed = CreateCurrentAccountBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Choose talent or employer." }); return; }
  const userId = currentUserId(req)!;
  const email = await verifiedPrimaryEmail(userId);
  if (!email) { res.status(403).json({ error: "Verify your primary email address to continue." }); return; }
  const result = await resolveAccount(userId,email,parsed.data.role);
  if (!result) { res.status(400).json({ error: "Could not set up this account." }); return; }
  if (!result.created) { res.status(409).json({ error: "This account is already set up." }); return; }
  res.status(201).json(CreateCurrentAccountResponse.parse(result.account));
});

router.get("/talents", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const role = await accountRole(userId);
  if (!role) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const scope = role === "talent" || role === "recruiter" ? " AND t.owner_id=$1" : "";
  res.json(ListTalentsResponse.parse((await pool.query(`${talentSelect}${scope} ORDER BY t.id DESC`, [userId])).rows));
});
router.post("/talents", requireAuth, requireRole("talent", "recruiter", "admin"), async (req, res) => {
  const parsed = CreateTalentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Please complete all profile fields correctly." }); return; }
  const d = parsed.data, userId = currentUserId(req)!;
  const id = await insertRecord("jusoor_talents", talentFields, [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability], `${d.name} joined the talent directory`, userId);
  res.status(201).json(CreateTalentResponse.parse((await pool.query(`${talentSelect} AND t.id=$2`, [userId,id])).rows[0]));
});
router.patch("/talents/:id", requireAuth, requireRole("talent", "recruiter", "admin"), async (req, res) => {
  const params = UpdateTalentParams.safeParse(req.params), parsed = UpdateTalentBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid profile details." }); return; }
  const d = parsed.data, id = params.data.id, userId = currentUserId(req)!;
  const role = await accountRole(userId);
  const updated = role === "admin"
    ? await pool.query(
      `UPDATE jusoor_talents SET ${talentFields.map((f, i) => `${f}=$${i + 1}`).join(",")}
       WHERE id=$${talentFields.length + 1} AND is_example=false RETURNING id`,
      [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability,id])
    : null;
  if (!updated?.rowCount && !await updateRecord("jusoor_talents", id, talentFields, [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability], "A talent profile was updated", userId)) {
    res.status(404).json({ error: "Profile not found or you do not own it." }); return;
  }
  res.json(UpdateTalentResponse.parse((await pool.query(`${talentSelect} AND t.id=$2`, [userId,id])).rows[0]));
});
router.get("/jobs", async (req, res) => {
  const userId = currentUserId(req) ?? "";
  res.json(ListJobsResponse.parse((await pool.query(`${jobSelect} ORDER BY j.id DESC`, [userId])).rows));
});
router.post("/jobs", requireAuth, requireRole("employer", "recruiter", "admin"), async (req, res) => {
  const parsed = CreateJobBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Please complete all opening fields correctly." }); return; }
  const d = parsed.data, userId = currentUserId(req)!;
  const id = await insertRecord("jusoor_jobs", jobFields, [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status], `${d.company} posted ${d.title}`, userId);
  res.status(201).json(CreateJobResponse.parse((await pool.query(`${jobSelect} AND j.id=$2`, [userId,id])).rows[0]));
});
router.patch("/jobs/:id", requireAuth, requireRole("employer", "recruiter", "admin"), async (req, res) => {
  const params = UpdateJobParams.safeParse(req.params), parsed = UpdateJobBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid opening details." }); return; }
  const d = parsed.data, id = params.data.id, userId = currentUserId(req)!;
  const role = await accountRole(userId);
  const updated = role === "admin"
    ? await pool.query(
      `UPDATE jusoor_jobs SET ${jobFields.map((f, i) => `${f}=$${i + 1}`).join(",")}
       WHERE id=$${jobFields.length + 1} AND is_example=false RETURNING id`,
      [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status,id])
    : null;
  if (!updated?.rowCount && !await updateRecord("jusoor_jobs", id, jobFields, [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status], `${d.title} at ${d.company} was updated`, userId)) {
    res.status(404).json({ error: "Opening not found or you do not own it." }); return;
  }
  res.json(UpdateJobResponse.parse((await pool.query(`${jobSelect} AND j.id=$2`, [userId,id])).rows[0]));
});

router.delete("/talents/:id", requireAuth, requireRole("talent", "recruiter", "admin"), async (req, res) => {
  const params = DeleteTalentParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
  const userId = currentUserId(req)!, role = await accountRole(userId);
  const result = role === "admin"
    ? await pool.query("DELETE FROM jusoor_talents WHERE id=$1 AND is_example=false RETURNING id", [params.data.id])
    : await pool.query("DELETE FROM jusoor_talents WHERE id=$1 AND owner_id=$2 AND is_example=false RETURNING id", [params.data.id,userId]);
  if (!result.rowCount) { res.status(404).json({ error: "Profile not found or you do not own it." }); return; }
  res.sendStatus(204);
});
router.delete("/jobs/:id", requireAuth, requireRole("employer", "recruiter", "admin"), async (req, res) => {
  const params = DeleteJobParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
  const userId = currentUserId(req)!, role = await accountRole(userId);
  const result = role === "admin"
    ? await pool.query("DELETE FROM jusoor_jobs WHERE id=$1 AND is_example=false RETURNING id", [params.data.id])
    : await pool.query("DELETE FROM jusoor_jobs WHERE id=$1 AND owner_id=$2 AND is_example=false RETURNING id", [params.data.id,userId]);
  if (!result.rowCount) { res.status(404).json({ error: "Opening not found or you do not own it." }); return; }
  res.sendStatus(204);
});
router.get("/applications", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const role = await accountRole(userId);
  if (!role) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const ownership = role === "admin" ? "" : role === "talent" ? " AND t.owner_id=$1"
    : role === "recruiter" ? " AND (t.owner_id=$1 OR j.owner_id=$1)" : " AND j.owner_id=$1";
  res.json(ListApplicationsResponse.parse((await pool.query(`${appSelect}${ownership} ORDER BY a.id DESC`, [userId])).rows));
});
router.post("/applications", requireAuth, requireRole("talent"), async (req, res) => {
  const parsed = CreateApplicationBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Select an opening to apply for." }); return; }
  const userId = currentUserId(req)!, client = await pool.connect();
  try {
    await client.query("BEGIN");
    const talent = (await client.query("SELECT id,name FROM jusoor_talents WHERE owner_id=$1 AND is_example=false ORDER BY id LIMIT 1", [userId])).rows[0];
    if (!talent) { await client.query("ROLLBACK"); res.status(409).json({ error: "Create your talent profile before applying." }); return; }
    const job = (await client.query("SELECT id,title,status FROM jusoor_jobs WHERE id=$1 AND is_example=false FOR UPDATE", [parsed.data.jobId])).rows[0];
    if (!job) { await client.query("ROLLBACK"); res.status(404).json({ error: "Opening not found." }); return; }
    if (job.status !== "Open") { await client.query("ROLLBACK"); res.status(409).json({ error: "This opening is closed." }); return; }
    const result = await client.query(`INSERT INTO jusoor_applications (talent_id,job_id,notes) VALUES ($1,$2,$3)
      ON CONFLICT (talent_id,job_id) DO NOTHING RETURNING id`, [talent.id,job.id,parsed.data.notes]);
    if (!result.rows[0]) { await client.query("ROLLBACK"); res.status(409).json({ error: "You have already applied to this opening." }); return; }
    await client.query("INSERT INTO jusoor_activity (message,owner_id) VALUES ($1,$2)", [`${talent.name} applied for ${job.title}`,userId]);
    const application = (await client.query(`${appSelect} AND a.id=$2`, [userId,result.rows[0].id])).rows[0];
    await client.query("COMMIT");
    res.status(201).json(CreateApplicationResponse.parse(application));
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
});
router.patch("/applications/:id", requireAuth, requireRole("employer", "recruiter", "admin"), async (req, res) => {
  const params = UpdateApplicationParams.safeParse(req.params), parsed = UpdateApplicationBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid application details." }); return; }
  const id = params.data.id, d = parsed.data, userId = currentUserId(req)!;
  const role = await accountRole(userId);
  const result = role === "admin"
    ? await pool.query("UPDATE jusoor_applications SET stage=$1,notes=$2 WHERE id=$3 AND is_example=false RETURNING id", [d.stage,d.notes,id])
    : await pool.query(
      `UPDATE jusoor_applications a SET stage=$1,notes=$2 FROM jusoor_jobs j
       WHERE a.id=$3 AND a.job_id=j.id AND j.owner_id=$4 AND a.is_example=false RETURNING a.id`,
      [d.stage,d.notes,id,userId]);
  if (!result.rowCount) { res.status(404).json({ error: "Application not found or you do not own its opening." }); return; }
  res.json(UpdateApplicationResponse.parse((await pool.query(`${appSelect} AND a.id=$2`, [userId,id])).rows[0]));
});
router.delete("/applications/:id", requireAuth, async (req, res) => {
  const params = DeleteApplicationParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
  const userId = currentUserId(req)!, role = await accountRole(userId);
  if (!role) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const ownership = role === "admin" ? "true" : role === "talent" ? "t.owner_id=$2"
    : role === "recruiter" ? "(t.owner_id=$2 OR j.owner_id=$2)" : "j.owner_id=$2";
  const result = await pool.query(
    `DELETE FROM jusoor_applications a USING jusoor_talents t,jusoor_jobs j
     WHERE a.id=$1 AND a.talent_id=t.id AND a.job_id=j.id AND a.is_example=false
       AND ${ownership} RETURNING a.id`,
    role === "admin" ? [params.data.id] : [params.data.id,userId]);
  if (!result.rowCount) { res.status(404).json({ error: "Application not found or you do not have access." }); return; }
  res.sendStatus(204);
});
router.get("/summary", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const role = await accountRole(userId);
  if (!role) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const ownedScope = role === "talent" || role === "recruiter";
  const appScope = role === "admin" ? "" : role === "talent" ? " WHERE t.owner_id=$1"
    : role === "recruiter" ? " WHERE (t.owner_id=$1 OR j.owner_id=$1)" : " WHERE j.owner_id=$1";
  const appParams = role === "admin" ? [] : [userId];
  const [talents, jobs, apps, stages, categories] = await Promise.all([
    pool.query(ownedScope ? "SELECT count(*)::int AS count FROM jusoor_talents WHERE owner_id=$1 AND is_example=false" : "SELECT count(*)::int AS count FROM jusoor_talents WHERE is_example=false", ownedScope ? [userId] : []),
    pool.query(role === "talent" || role === "admin" ? "SELECT count(*)::int AS count FROM jusoor_jobs WHERE status='Open' AND is_example=false" : "SELECT count(*)::int AS count FROM jusoor_jobs WHERE owner_id=$1 AND status='Open' AND is_example=false", role === "talent" || role === "admin" ? [] : [userId]),
    pool.query(
      `SELECT count(*)::int AS count,count(*) FILTER(WHERE a.stage='Hired')::int AS hired
       FROM jusoor_applications a JOIN jusoor_talents t ON t.id=a.talent_id JOIN jusoor_jobs j ON j.id=a.job_id
       ${appScope}${appScope ? " AND" : " WHERE"} a.is_example=false`, appParams),
    pool.query(
      `SELECT a.stage AS name,count(*)::int AS count
       FROM jusoor_applications a JOIN jusoor_talents t ON t.id=a.talent_id JOIN jusoor_jobs j ON j.id=a.job_id
       ${appScope}${appScope ? " AND" : " WHERE"} a.is_example=false GROUP BY a.stage`, appParams),
    pool.query(ownedScope ? "SELECT category AS name,count(*)::int AS count FROM jusoor_talents WHERE owner_id=$1 AND is_example=false GROUP BY category" : "SELECT category AS name,count(*)::int AS count FROM jusoor_talents WHERE is_example=false GROUP BY category", ownedScope ? [userId] : []),
  ]);
  res.json(GetSummaryResponse.parse({ talents: talents.rows[0].count, openJobs: jobs.rows[0].count, applications: apps.rows[0].count, hired: apps.rows[0].hired, stages: stages.rows, categories: categories.rows }));
});
router.get("/activity", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const role = await accountRole(userId);
  if (!role) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const scope = role === "admin" ? "" : " WHERE owner_id=$1";
  res.json(ListActivityResponse.parse((await pool.query(
    `SELECT id,message,created_at::text AS "createdAt" FROM jusoor_activity${scope}${scope ? " AND" : " WHERE"} is_example=false ORDER BY id DESC LIMIT 12`,
    role === "admin" ? [] : [userId])).rows));
});
router.get("/admin/overview", requireAuth, requireRole("admin"), async (_req, res) => {
  const [accounts, invites, talents, jobs, applications] = await Promise.all([
    pool.query(
      `SELECT clerk_user_id AS "userId",COALESCE(email,'') AS email,role,is_active AS "isActive",created_at::text AS "createdAt"
       FROM jusoor_users ORDER BY created_at DESC,clerk_user_id`),
    pool.query(
      `SELECT id,email,role,created_at::text AS "createdAt" FROM jusoor_invitations
       WHERE status='pending' ORDER BY created_at DESC`),
    pool.query("SELECT count(*)::int AS count FROM jusoor_talents WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_jobs WHERE is_example=false"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_applications WHERE is_example=false"),
  ]);
  res.json(GetAdminOverviewResponse.parse({
    accounts: accounts.rows,
    invites: invites.rows,
    counts: {
      talents: talents.rows[0].count,
      jobs: jobs.rows[0].count,
      applications: applications.rows[0].count,
    },
  }));
});
router.post("/admin/invites", requireAuth, requireRole("admin"), async (req, res) => {
  const parsed = CreateAdminInviteBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Enter a valid email and choose recruiter or talent." }); return; }
  const email = parsed.data.email.trim().toLowerCase();
  const userId = currentUserId(req)!;
  const initialAdminEmail = process.env.JUSOOR_INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (email === initialAdminEmail) { res.status(409).json({ error: "That address is reserved for the initial platform administrator." }); return; }
  const [existingUser, existingInvite] = await Promise.all([
    pool.query("SELECT 1 FROM jusoor_users WHERE email=$1 LIMIT 1", [email]),
    pool.query("SELECT 1 FROM jusoor_invitations WHERE email=$1 AND status='pending' LIMIT 1", [email]),
  ]);
  if (existingUser.rowCount || existingInvite.rowCount) {
    res.status(409).json({ error: "An account or pending invitation already exists for that email." }); return;
  }

  let clerkInvitationId: string | null = null;
  try {
    const invitation = await clerkClient.invitations.createInvitation({
      emailAddress: email,
      redirectUrl: "/welcome",
      expiresInDays: 30,
      ignoreExisting: false,
      notify: true,
    });
    clerkInvitationId = invitation.id;
    const saved = await pool.query(
      `INSERT INTO jusoor_invitations (email,role,clerk_invitation_id,invited_by)
       VALUES ($1,$2,$3,$4) RETURNING id,email,role,created_at::text AS "createdAt"`,
      [email,parsed.data.role,clerkInvitationId,userId]);
    res.status(201).json(CreateAdminInviteResponse.parse(saved.rows[0]));
  } catch (error) {
    if (clerkInvitationId) {
      try { await clerkClient.invitations.revokeInvitation(clerkInvitationId); } catch { /* Keep the app-side invite uncreated. */ }
    }
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      res.status(409).json({ error: "A pending invitation already exists for that email." }); return;
    }
    req.log.error("Account invitation could not be created");
    res.status(502).json({ error: "The invitation could not be sent. Please try again." });
  }
});
router.delete("/admin/invites/:id", requireAuth, requireRole("admin"), async (req, res) => {
  const params = DeleteAdminInviteParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid invitation ID." }); return; }
  const result = await pool.query(
    "SELECT clerk_invitation_id FROM jusoor_invitations WHERE id=$1 AND status='pending'",
    [params.data.id]);
  if (!result.rows[0]) { res.status(404).json({ error: "Pending invitation not found." }); return; }
  try {
    await clerkClient.invitations.revokeInvitation(result.rows[0].clerk_invitation_id);
  } catch (error) {
    req.log.error("Account invitation could not be revoked");
    res.status(502).json({ error: "The invitation could not be cancelled. Please try again." }); return;
  }
  await pool.query("UPDATE jusoor_invitations SET status='cancelled' WHERE id=$1", [params.data.id]);
  res.sendStatus(204);
});
router.patch("/admin/accounts/:userId", requireAuth, requireRole("admin"), async (req, res) => {
  const params = UpdateAdminAccountParams.safeParse(req.params);
  const parsed = UpdateAdminAccountBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid account update." }); return; }
  const userId = currentUserId(req)!;
  if (params.data.userId === userId) { res.status(400).json({ error: "You cannot change your own platform access." }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT role,is_active FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE", [params.data.userId]);
    if (!existing.rows[0] || existing.rows[0].role === "admin") {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Account not found or cannot be changed." }); return;
    }
    const result = await client.query(
      `UPDATE jusoor_users SET is_active=$1,role=COALESCE($2,role)
       WHERE clerk_user_id=$3
       RETURNING clerk_user_id AS "userId",COALESCE(email,'') AS email,role,is_active AS "isActive",created_at::text AS "createdAt"`,
      [parsed.data.isActive,parsed.data.role ?? null,params.data.userId]);
    if (parsed.data.role && existing.rows[0].role !== parsed.data.role) {
      await client.query("INSERT INTO jusoor_activity (message,owner_id) VALUES ($1,$2)", ["A member's account type was updated",userId]);
    }
    if (existing.rows[0].is_active !== parsed.data.isActive) {
      await client.query("INSERT INTO jusoor_activity (message,owner_id) VALUES ($1,$2)", ["A member's platform access was updated",userId]);
    }
    await client.query("COMMIT");
    res.json(UpdateAdminAccountResponse.parse(result.rows[0]));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
});
router.use((err: unknown, req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
  req.log.error({ err }, "Recruitment request failed");
  res.status(500).json({ error: "We couldn't save or load this information. Please try again." });
});
export default router;
