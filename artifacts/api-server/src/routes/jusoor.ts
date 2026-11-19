import { Router, type IRouter, type RequestHandler } from "express";
import { getAuth } from "@clerk/express";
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
} from "@workspace/api-zod";

const router: IRouter = Router();
const currentUserId = (req: Parameters<RequestHandler>[0]) => getAuth(req).userId;
const requireAuth: RequestHandler = (req, res, next) => {
  if (!currentUserId(req)) { res.status(401).json({ error: "Sign in to continue." }); return; }
  next();
};
const requireRole = (role: "talent" | "employer"): RequestHandler => async (req, res, next) => {
  const userId = currentUserId(req);
  if (!userId) { res.status(401).json({ error: "Sign in to continue." }); return; }
  const result = await pool.query("SELECT role FROM jusoor_users WHERE clerk_user_id=$1", [userId]);
  if (!result.rows[0]) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  if (result.rows[0].role !== role) { res.status(403).json({ error: role === "talent" ? "Talent accounts only." : "Employer accounts only." }); return; }
  next();
};

const talentSelect = `SELECT t.id,t.name,t.role,t.location,t.category,t.skills,t.experience,t.bio,t.availability,
 t.created_at::text AS "createdAt", COALESCE(t.owner_id=$1,false) AS "isOwner"
 FROM jusoor_talents t WHERE t.is_example=false`;
const jobSelect = `SELECT j.id,j.title,j.company,j.location,j.type,j.category,j.salary,j.description,j.status,
 j.created_at::text AS "createdAt",
 (SELECT count(*)::int FROM jusoor_applications a WHERE a.job_id=j.id AND a.is_example=false) AS "applicationCount",
 COALESCE(j.owner_id=$1,false) AS "isOwner" FROM jusoor_jobs j WHERE j.is_example=false`;
const appSelect = `SELECT a.id,a.talent_id AS "talentId",a.job_id AS "jobId",a.stage,
 CASE WHEN t.owner_id=$1 THEN '' ELSE a.notes END AS notes,
 a.created_at::text AS "createdAt",t.name AS "talentName",t.role AS "talentRole",
 j.title AS "jobTitle",j.company,COALESCE(t.owner_id=$1 OR j.owner_id=$1,false) AS "isOwner",
 COALESCE(j.owner_id=$1,false) AS "canManage"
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
  const result = await pool.query("SELECT clerk_user_id AS \"userId\",role FROM jusoor_users WHERE clerk_user_id=$1", [userId]);
  if (!result.rows[0]) { res.status(404).json({ error: "Choose an account type to continue." }); return; }
  res.json(GetCurrentAccountResponse.parse(result.rows[0]));
});
router.post("/me", requireAuth, async (req, res) => {
  const parsed = CreateCurrentAccountBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Choose talent or employer." }); return; }
  const userId = currentUserId(req)!;
  const result = await pool.query(
    "INSERT INTO jusoor_users (clerk_user_id,role) VALUES ($1,$2) ON CONFLICT (clerk_user_id) DO NOTHING RETURNING clerk_user_id AS \"userId\",role",
    [userId, parsed.data.role]);
  if (!result.rows[0]) { res.status(409).json({ error: "This account is already set up." }); return; }
  res.status(201).json(CreateCurrentAccountResponse.parse(result.rows[0]));
});

router.get("/talents", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const account = await pool.query("SELECT role FROM jusoor_users WHERE clerk_user_id=$1", [userId]);
  if (!account.rows[0]) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const scope = account.rows[0].role === "talent" ? " AND t.owner_id=$1" : "";
  res.json(ListTalentsResponse.parse((await pool.query(`${talentSelect}${scope} ORDER BY t.id DESC`, [userId])).rows));
});
router.post("/talents", requireAuth, requireRole("talent"), async (req, res) => {
  const parsed = CreateTalentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Please complete all profile fields correctly." }); return; }
  const d = parsed.data, userId = currentUserId(req)!;
  const id = await insertRecord("jusoor_talents", talentFields, [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability], `${d.name} joined the talent directory`, userId);
  res.status(201).json(CreateTalentResponse.parse((await pool.query(`${talentSelect} AND t.id=$2`, [userId,id])).rows[0]));
});
router.patch("/talents/:id", requireAuth, requireRole("talent"), async (req, res) => {
  const params = UpdateTalentParams.safeParse(req.params), parsed = UpdateTalentBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid profile details." }); return; }
  const d = parsed.data, id = params.data.id, userId = currentUserId(req)!;
  if (!await updateRecord("jusoor_talents", id, talentFields, [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability], "A talent profile was updated", userId)) {
    res.status(404).json({ error: "Profile not found or you do not own it." }); return;
  }
  res.json(UpdateTalentResponse.parse((await pool.query(`${talentSelect} AND t.id=$2`, [userId,id])).rows[0]));
});
router.get("/jobs", async (req, res) => {
  const userId = currentUserId(req) ?? "";
  res.json(ListJobsResponse.parse((await pool.query(`${jobSelect} ORDER BY j.id DESC`, [userId])).rows));
});
router.post("/jobs", requireAuth, requireRole("employer"), async (req, res) => {
  const parsed = CreateJobBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Please complete all opening fields correctly." }); return; }
  const d = parsed.data, userId = currentUserId(req)!;
  const id = await insertRecord("jusoor_jobs", jobFields, [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status], `${d.company} posted ${d.title}`, userId);
  res.status(201).json(CreateJobResponse.parse((await pool.query(`${jobSelect} AND j.id=$2`, [userId,id])).rows[0]));
});
router.patch("/jobs/:id", requireAuth, requireRole("employer"), async (req, res) => {
  const params = UpdateJobParams.safeParse(req.params), parsed = UpdateJobBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid opening details." }); return; }
  const d = parsed.data, id = params.data.id, userId = currentUserId(req)!;
  if (!await updateRecord("jusoor_jobs", id, jobFields, [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status], `${d.title} at ${d.company} was updated`, userId)) {
    res.status(404).json({ error: "Opening not found or you do not own it." }); return;
  }
  res.json(UpdateJobResponse.parse((await pool.query(`${jobSelect} AND j.id=$2`, [userId,id])).rows[0]));
});

router.delete("/talents/:id", requireAuth, requireRole("talent"), async (req, res) => {
  const params = DeleteTalentParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
  const result = await pool.query("DELETE FROM jusoor_talents WHERE id=$1 AND owner_id=$2 AND is_example=false RETURNING id", [params.data.id,currentUserId(req)]);
  if (!result.rowCount) { res.status(404).json({ error: "Profile not found or you do not own it." }); return; }
  res.sendStatus(204);
});
router.delete("/jobs/:id", requireAuth, requireRole("employer"), async (req, res) => {
  const params = DeleteJobParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
  const result = await pool.query("DELETE FROM jusoor_jobs WHERE id=$1 AND owner_id=$2 AND is_example=false RETURNING id", [params.data.id,currentUserId(req)]);
  if (!result.rowCount) { res.status(404).json({ error: "Opening not found or you do not own it." }); return; }
  res.sendStatus(204);
});
router.get("/applications", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const account = await pool.query("SELECT role FROM jusoor_users WHERE clerk_user_id=$1", [userId]);
  if (!account.rows[0]) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const ownership = account.rows[0].role === "talent" ? "t.owner_id=$1" : "j.owner_id=$1";
  res.json(ListApplicationsResponse.parse((await pool.query(`${appSelect} AND ${ownership} ORDER BY a.id DESC`, [userId])).rows));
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
router.patch("/applications/:id", requireAuth, requireRole("employer"), async (req, res) => {
  const params = UpdateApplicationParams.safeParse(req.params), parsed = UpdateApplicationBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid application details." }); return; }
  const id = params.data.id, d = parsed.data, userId = currentUserId(req)!;
  const result = await pool.query(
    `UPDATE jusoor_applications a SET stage=$1,notes=$2 FROM jusoor_jobs j
     WHERE a.id=$3 AND a.job_id=j.id AND j.owner_id=$4 AND a.is_example=false RETURNING a.id`,
    [d.stage,d.notes,id,userId]);
  if (!result.rowCount) { res.status(404).json({ error: "Application not found or you do not own its opening." }); return; }
  res.json(UpdateApplicationResponse.parse((await pool.query(`${appSelect} AND a.id=$2`, [userId,id])).rows[0]));
});
router.delete("/applications/:id", requireAuth, async (req, res) => {
  const params = DeleteApplicationParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
  const result = await pool.query(
    `DELETE FROM jusoor_applications a USING jusoor_talents t,jusoor_jobs j
     WHERE a.id=$1 AND a.talent_id=t.id AND a.job_id=j.id AND a.is_example=false
       AND (t.owner_id=$2 OR j.owner_id=$2) RETURNING a.id`,
    [params.data.id,currentUserId(req)]);
  if (!result.rowCount) { res.status(404).json({ error: "Application not found or you do not have access." }); return; }
  res.sendStatus(204);
});
router.get("/summary", requireAuth, async (req, res) => {
  const userId = currentUserId(req)!;
  const account = await pool.query("SELECT role FROM jusoor_users WHERE clerk_user_id=$1", [userId]);
  if (!account.rows[0]) { res.status(403).json({ error: "Choose an account type to continue." }); return; }
  const role = account.rows[0].role;
  const [talents, jobs, apps, stages, categories] = await Promise.all([
    pool.query(role === "talent" ? "SELECT count(*)::int AS count FROM jusoor_talents WHERE owner_id=$1 AND is_example=false" : "SELECT count(*)::int AS count FROM jusoor_talents WHERE is_example=false", role === "talent" ? [userId] : []),
    pool.query(role === "talent" ? "SELECT count(*)::int AS count FROM jusoor_jobs WHERE status='Open' AND is_example=false" : "SELECT count(*)::int AS count FROM jusoor_jobs WHERE owner_id=$1 AND status='Open' AND is_example=false", role === "talent" ? [] : [userId]),
    pool.query(role === "talent" ? "SELECT count(*)::int AS count,count(*) FILTER(WHERE stage='Hired')::int AS hired FROM jusoor_applications a JOIN jusoor_talents t ON t.id=a.talent_id WHERE t.owner_id=$1 AND a.is_example=false" : "SELECT count(*)::int AS count,count(*) FILTER(WHERE a.stage='Hired')::int AS hired FROM jusoor_applications a JOIN jusoor_jobs j ON j.id=a.job_id WHERE j.owner_id=$1 AND a.is_example=false", [userId]),
    pool.query(role === "talent" ? "SELECT a.stage AS name,count(*)::int AS count FROM jusoor_applications a JOIN jusoor_talents t ON t.id=a.talent_id WHERE t.owner_id=$1 AND a.is_example=false GROUP BY a.stage" : "SELECT a.stage AS name,count(*)::int AS count FROM jusoor_applications a JOIN jusoor_jobs j ON j.id=a.job_id WHERE j.owner_id=$1 AND a.is_example=false GROUP BY a.stage", [userId]),
    pool.query(role === "talent" ? "SELECT category AS name,count(*)::int AS count FROM jusoor_talents WHERE owner_id=$1 AND is_example=false GROUP BY category" : "SELECT category AS name,count(*)::int AS count FROM jusoor_talents WHERE is_example=false GROUP BY category", role === "talent" ? [userId] : []),
  ]);
  res.json(GetSummaryResponse.parse({ talents: talents.rows[0].count, openJobs: jobs.rows[0].count, applications: apps.rows[0].count, hired: apps.rows[0].hired, stages: stages.rows, categories: categories.rows }));
});
router.get("/activity", requireAuth, async (req, res) => {
  res.json(ListActivityResponse.parse((await pool.query(
    `SELECT id,message,created_at::text AS "createdAt" FROM jusoor_activity WHERE owner_id=$1 AND is_example=false ORDER BY id DESC LIMIT 12`,
    [currentUserId(req)])).rows));
});
router.use((err: unknown, req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
  req.log.error({ err }, "Recruitment request failed");
  res.status(500).json({ error: "We couldn't save or load this information. Please try again." });
});
export default router;
