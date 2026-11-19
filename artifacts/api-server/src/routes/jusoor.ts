import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  CreateTalentBody, UpdateTalentBody, UpdateTalentParams, DeleteTalentParams,
  ListTalentsResponse, CreateTalentResponse, UpdateTalentResponse,
  CreateJobBody, UpdateJobBody, UpdateJobParams, DeleteJobParams,
  ListJobsResponse, CreateJobResponse, UpdateJobResponse,
  CreateApplicationBody, UpdateApplicationBody, UpdateApplicationParams, DeleteApplicationParams,
  ListApplicationsResponse, CreateApplicationResponse, UpdateApplicationResponse,
  GetSummaryResponse, ListActivityResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();
const talentSelect = `SELECT *, created_at::text AS "createdAt" FROM jusoor_talents`;
const jobSelect = `SELECT j.*, j.created_at::text AS "createdAt",
 (SELECT count(*)::int FROM jusoor_applications a WHERE a.job_id=j.id) AS "applicationCount" FROM jusoor_jobs j`;
const appSelect = `SELECT a.id, a.talent_id AS "talentId", a.job_id AS "jobId", a.stage, a.notes,
 a.created_at::text AS "createdAt", t.name AS "talentName", t.role AS "talentRole",
 j.title AS "jobTitle", j.company FROM jusoor_applications a
 JOIN jusoor_talents t ON a.talent_id=t.id JOIN jusoor_jobs j ON a.job_id=j.id`;

// Fixed allowlisted identifiers only; all values are bound parameters.
async function insertRecord(table: string, fields: string[], values: unknown[], message: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO ${table} (${fields.join(",")}) VALUES (${values.map((_, i) => `$${i + 1}`).join(",")}) RETURNING id`, values);
    await client.query("INSERT INTO jusoor_activity (message) VALUES ($1)", [message]);
    await client.query("COMMIT");
    return rows[0].id as number;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
async function updateRecord(table: string, id: number, fields: string[], values: unknown[], message: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(`UPDATE ${table} SET ${fields.map((f, i) => `${f}=$${i + 1}`).join(",")} WHERE id=$${values.length + 1} RETURNING id`, [...values, id]);
    if (result.rowCount) await client.query("INSERT INTO jusoor_activity (message) VALUES ($1)", [message]);
    await client.query("COMMIT");
    return !!result.rowCount;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
const talentFields = ["name", "role", "location", "category", "skills", "experience", "bio", "availability"];
const jobFields = ["title", "company", "location", "type", "category", "salary", "description", "status"];

router.get("/talents", async (_req, res) => {
  res.json(ListTalentsResponse.parse((await pool.query(`${talentSelect} ORDER BY id DESC`)).rows));
});
router.post("/talents", async (req, res) => {
  const parsed = CreateTalentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Please complete all talent fields correctly." }); return; }
  const d = parsed.data;
  const id = await insertRecord("jusoor_talents", talentFields, [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability], `${d.name} joined the talent directory`);
  res.status(201).json(CreateTalentResponse.parse((await pool.query(`${talentSelect} WHERE id=$1`, [id])).rows[0]));
});
router.patch("/talents/:id", async (req, res) => {
  const params = UpdateTalentParams.safeParse(req.params), parsed = UpdateTalentBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid talent details." }); return; }
  const d = parsed.data, id = params.data.id;
  if (!await updateRecord("jusoor_talents", id, talentFields, [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability], `${d.name}'s talent profile was updated`)) {
    res.status(404).json({ error: "Talent not found." }); return;
  }
  res.json(UpdateTalentResponse.parse((await pool.query(`${talentSelect} WHERE id=$1`, [id])).rows[0]));
});
router.get("/jobs", async (_req, res) => {
  res.json(ListJobsResponse.parse((await pool.query(`${jobSelect} ORDER BY j.id DESC`)).rows));
});
router.post("/jobs", async (req, res) => {
  const parsed = CreateJobBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Please complete all job fields correctly." }); return; }
  const d = parsed.data;
  const id = await insertRecord("jusoor_jobs", jobFields, [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status], `${d.company} posted ${d.title}`);
  res.status(201).json(CreateJobResponse.parse((await pool.query(`${jobSelect} WHERE j.id=$1`, [id])).rows[0]));
});
router.patch("/jobs/:id", async (req, res) => {
  const params = UpdateJobParams.safeParse(req.params), parsed = UpdateJobBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid job details." }); return; }
  const d = parsed.data, id = params.data.id;
  if (!await updateRecord("jusoor_jobs", id, jobFields, [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status], `${d.title} at ${d.company} was updated`)) {
    res.status(404).json({ error: "Job not found." }); return;
  }
  res.json(UpdateJobResponse.parse((await pool.query(`${jobSelect} WHERE j.id=$1`, [id])).rows[0]));
});

for (const config of [
  { route: "talents", table: "jusoor_talents", schema: DeleteTalentParams },
  { route: "jobs", table: "jusoor_jobs", schema: DeleteJobParams },
  { route: "applications", table: "jusoor_applications", schema: DeleteApplicationParams },
]) {
  router.delete(`/${config.route}/:id`, async (req, res) => {
    const params = config.schema.safeParse(req.params);
    if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(`DELETE FROM ${config.table} WHERE id=$1 RETURNING id`, [params.data.id]);
      if (!result.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ error: "Record not found." }); return; }
      await client.query("INSERT INTO jusoor_activity (message) VALUES ($1)", [`A record was removed from ${config.route}`]);
      await client.query("COMMIT");
      res.sendStatus(204);
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  });
}
router.get("/applications", async (_req, res) => {
  res.json(ListApplicationsResponse.parse((await pool.query(`${appSelect} ORDER BY a.id DESC`)).rows));
});
router.post("/applications", async (req, res) => {
  const parsed = CreateApplicationBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Select a talent profile and job." }); return; }
  const d = parsed.data, client = await pool.connect();
  try {
    await client.query("BEGIN");
    const job = (await client.query("SELECT title,status FROM jusoor_jobs WHERE id=$1 FOR UPDATE", [d.jobId])).rows[0];
    const talent = (await client.query("SELECT name FROM jusoor_talents WHERE id=$1 FOR KEY SHARE", [d.talentId])).rows[0];
    if (!job || !talent) { await client.query("ROLLBACK"); res.status(404).json({ error: "Talent or job no longer exists." }); return; }
    if (job.status !== "Open") { await client.query("ROLLBACK"); res.status(409).json({ error: "This job is closed." }); return; }
    const result = await client.query(`INSERT INTO jusoor_applications (talent_id,job_id,notes) VALUES ($1,$2,$3) ON CONFLICT (talent_id,job_id) DO NOTHING RETURNING id`, [d.talentId,d.jobId,d.notes]);
    if (!result.rows[0]) { await client.query("ROLLBACK"); res.status(409).json({ error: "This talent has already applied to this job." }); return; }
    await client.query("INSERT INTO jusoor_activity (message) VALUES ($1)", [`${talent.name} applied for ${job.title}`]);
    const application = (await client.query(`${appSelect} WHERE a.id=$1`, [result.rows[0].id])).rows[0];
    await client.query("COMMIT");
    res.status(201).json(CreateApplicationResponse.parse(application));
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
});
router.patch("/applications/:id", async (req, res) => {
  const params = UpdateApplicationParams.safeParse(req.params), parsed = UpdateApplicationBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid application details." }); return; }
  const id = params.data.id, d = parsed.data;
  if (!await updateRecord("jusoor_applications", id, ["stage", "notes"], [d.stage,d.notes], `An application moved to ${d.stage}`)) {
    res.status(404).json({ error: "Application not found." }); return;
  }
  res.json(UpdateApplicationResponse.parse((await pool.query(`${appSelect} WHERE a.id=$1`, [id])).rows[0]));
});
router.get("/summary", async (_req, res) => {
  const [talents, jobs, apps, stages, categories] = await Promise.all([
    pool.query("SELECT count(*)::int AS count FROM jusoor_talents"),
    pool.query("SELECT count(*)::int AS count FROM jusoor_jobs WHERE status='Open'"),
    pool.query("SELECT count(*)::int AS count, count(*) FILTER (WHERE stage='Hired')::int AS hired FROM jusoor_applications"),
    pool.query("SELECT stage AS name,count(*)::int AS count FROM jusoor_applications GROUP BY stage"),
    pool.query("SELECT category AS name,count(*)::int AS count FROM jusoor_talents GROUP BY category"),
  ]);
  res.json(GetSummaryResponse.parse({ talents: talents.rows[0].count, openJobs: jobs.rows[0].count, applications: apps.rows[0].count, hired: apps.rows[0].hired, stages: stages.rows, categories: categories.rows }));
});
router.get("/activity", async (_req, res) => {
  res.json(ListActivityResponse.parse((await pool.query(`SELECT id,message,created_at::text AS "createdAt" FROM jusoor_activity ORDER BY id DESC LIMIT 12`)).rows));
});
router.use((err: unknown, req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
  req.log.error({ err }, "Recruitment request failed");
  res.status(500).json({ error: "We couldn't save or load this information. Please try again." });
});
export default router;
