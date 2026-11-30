import { Router, type IRouter } from "express";
import type { File } from "@google-cloud/storage";
import { pool } from "@workspace/db";
import {
  CreateTalentBody, UpdateTalentBody, UpdateTalentParams, DeleteTalentParams,
  ListTalentsResponse, CreateTalentResponse, UpdateTalentResponse,
  RequestTalentCvUploadBody, RequestTalentCvUploadResponse,
  CompleteTalentCvUploadBody, CompleteTalentCvUploadResponse,
  CreateJobBody, UpdateJobBody, UpdateJobParams, DeleteJobParams,
  ListJobsResponse, CreateJobResponse, UpdateJobResponse,
  CreateApplicationBody, UpdateApplicationBody, UpdateApplicationParams, DeleteApplicationParams,
  ListApplicationsResponse, CreateApplicationResponse, UpdateApplicationResponse,
  GetSummaryResponse, ListActivityResponse, EnrollAccountBody, GetAccountResponse,
  CreateCurrentAccountBody, GetCurrentAccountResponse,
} from "@workspace/api-zod";
import {
  actorOf, applicationScope, clerkIdentity, jobScope, loadActor, requireAccount,
  isConfiguredOwner, requireRoles, talentScope, type Actor, type IdentityResolver,
} from "../lib/jusoor-access";
import { resolveAccount, verifiedPrimaryEmail, type VerifiedEmail } from "../lib/account-enrollment";
import { createPrivateCvUpload, getPrivateCvFile } from "../lib/privateCvStorage";
import adminRouter from "./jusoor-admin";

const talentSelect = `SELECT t.*, t.created_at::text AS "createdAt",
 t.cv_name AS "cvName", t.cv_size AS "cvSize", t.cv_content_type AS "cvContentType",
 (t.cv_path IS NOT NULL) AS "hasCv" FROM jusoor_talents t`;
const jobSelect = `SELECT j.*, j.created_at::text AS "createdAt",
 (SELECT count(*)::int FROM jusoor_applications a WHERE a.job_id=j.id AND a.is_example=false) AS "applicationCount" FROM jusoor_jobs j`;

export type CvStorage = {
  createUpload: typeof createPrivateCvUpload;
  getFile: typeof getPrivateCvFile;
};
const defaultCvStorage: CvStorage = { createUpload: createPrivateCvUpload, getFile: getPrivateCvFile };
const CV_CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const MAX_CV_SIZE = 10 * 1024 * 1024;

function safeCvName(rawName: string): string {
  return rawName.normalize("NFKC").replace(/[\u0000-\u001f\u007f/\\]/g, "_").trim().slice(0, 180) || "resume.pdf";
}

function cvContentType(name: string): string | null {
  const extension = name.toLowerCase().match(/\.[^.]+$/)?.[0];
  return extension ? CV_CONTENT_TYPES[extension] ?? null : null;
}
function appSelect(actor: Actor) {
  // Recruiter notes and a candidate's submitted cover note are separate fields.
  return `SELECT a.id, a.talent_id AS "talentId", a.job_id AS "jobId", a.stage,
 ${actor.role === "candidate" ? "a.cover_note" : actor.role === "recruiter" ? "CASE WHEN j.owner_id=$1 THEN a.notes ELSE a.cover_note END" : "a.notes"} AS notes, a.cover_note AS "coverNote",
 ${actor.role === "admin" ? "true" : actor.role === "candidate" ? "false" : "COALESCE(j.owner_id=$1,false)"} AS "canManage",
 a.created_at::text AS "createdAt", t.name AS "talentName", t.role AS "talentRole",
 j.title AS "jobTitle", j.company FROM jusoor_applications a
 JOIN jusoor_talents t ON a.talent_id=t.id JOIN jusoor_jobs j ON a.job_id=j.id`;
}
function managed(row: Record<string, unknown>, actor: Actor | null, kind: "talent" | "job") {
  const canManage = !!actor?.role && (actor.role === "admin" ||
    ((actor.role === "recruiter" || actor.role === (kind === "talent" ? "candidate" : "employer")) && row.owner_id === actor.userId));
  return { ...row, canManage, ...(kind === "job" && !canManage ? { applicationCount: 0 } : {}) };
}

// All table/field/scope identifiers below are fixed in server code, never client input.
async function insertRecord(table: string, fields: string[], values: unknown[]) {
  const result = await pool.query(
    `WITH changed AS (INSERT INTO ${table} (${fields.join(",")}) VALUES (${values.map((_, i) => `$${i + 1}`).join(",")}) RETURNING id),
     logged AS (INSERT INTO jusoor_activity(message,owner_id) SELECT '${table}: record ' || id || ' created',$${values.length} FROM changed)
     SELECT id FROM changed`, values);
  return result.rows[0].id as number;
}
async function updateRecord(table: string, alias: string, id: number, fields: string[], values: unknown[], scope: string, userId: string) {
  const result = await pool.query(`WITH changed AS (UPDATE ${table} ${alias} SET ${fields.map((f, i) => `${f}=$${i + 2}`).join(",")}
    WHERE ${alias}.id=$${values.length + 2} AND (${scope}) RETURNING ${alias}.id),
    logged AS (INSERT INTO jusoor_activity(message,owner_id) SELECT '${table}: record ' || id || ' updated',$1 FROM changed)
    SELECT id FROM changed`, [userId, ...values, id]);
  return !!result.rowCount;
}
const talentFields = ["name", "role", "location", "category", "skills", "experience", "bio", "availability"];
const jobFields = ["title", "company", "location", "type", "category", "salary", "description", "status"];

// Identity is injectable only for isolated HTTP authorization tests. Production always uses Clerk.
export function createJusoorRouter(
  identity: IdentityResolver = clerkIdentity,
  verifiedEmail: VerifiedEmail = verifiedPrimaryEmail,
  cvStorage: CvStorage = defaultCvStorage,
): IRouter {
  const router: IRouter = Router();
  router.use(loadActor(identity));
  router.use("/admin", adminRouter);
  router.get("/account", async (req, res) => {
    const actor = actorOf(res);
    if (!actor) { res.status(401).json({ error: "Sign in to manage your account." }); return; }
    const email = await verifiedEmail(actor.userId);
    if (!email) { res.status(403).json({ error: "Verify your primary email to continue." }); return; }
    const resolved = await resolveAccount(actor.userId,email);
    if (resolved) actor.role = isConfiguredOwner(actor.userId)
      ? "admin"
      : resolved.account.role === "admin" ? null
        : resolved.account.role === "talent" ? "candidate" : resolved.account.role;
    res.json(GetAccountResponse.parse(actor));
  });
  router.post("/account", async (req, res) => {
    const actor = actorOf(res);
    if (!actor) { res.status(401).json({ error: "Sign in to choose an account." }); return; }
    const parsed = EnrollAccountBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Choose candidate or employer." }); return; }
    const email = await verifiedEmail(actor.userId);
    if (!email) { res.status(403).json({ error: "Verify your primary email to continue." }); return; }
    const result = await resolveAccount(actor.userId,email,parsed.data.role === "candidate" ? "talent" : "employer");
    if (!result?.created) { res.status(409).json({ error: "Your account already has a role. Contact the agency to change it." }); return; }
    res.json(GetAccountResponse.parse({ userId: actor.userId, role: result.account.role === "talent" ? "candidate" : result.account.role }));
  });
  // Compatibility for already-bookmarked clients of the earlier account endpoint.
  router.get("/me", async (req, res) => {
    const actor = actorOf(res);
    if (!actor) { res.status(401).json({ error: "Sign in to manage your account." }); return; }
    const email = await verifiedEmail(actor.userId);
    if (!email) { res.status(403).json({ error: "Verify your primary email to continue." }); return; }
    const result = await resolveAccount(actor.userId,email);
    if (!result) { res.status(404).json({ error: "Choose an account type." }); return; }
    res.json(GetCurrentAccountResponse.parse(result.account));
  });
  router.post("/me", async (req, res) => {
    const actor = actorOf(res);
    if (!actor) { res.status(401).json({ error: "Sign in to choose an account." }); return; }
    const parsed = CreateCurrentAccountBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Choose talent or employer." }); return; }
    const email = await verifiedEmail(actor.userId);
    if (!email) { res.status(403).json({ error: "Verify your primary email to continue." }); return; }
    const result = await resolveAccount(actor.userId,email,parsed.data.role);
    if (!result?.created) { res.status(409).json({ error: "Your account already has a role." }); return; }
    res.status(201).json(GetCurrentAccountResponse.parse(result.account));
  });

  router.get("/talents", requireAccount, async (_req, res) => {
    const actor = actorOf(res)!;
    const result = await pool.query(`${talentSelect} WHERE ${talentScope(actor)} ORDER BY t.id DESC`, [actor.userId]);
    res.json(ListTalentsResponse.parse(result.rows.map((row) => managed(row, actor, "talent"))));
  });
  router.post("/talents", requireRoles("candidate", "recruiter", "admin"), async (req, res) => {
    const actor = actorOf(res)!;
    const parsed = CreateTalentBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Please complete all talent fields correctly." }); return; }
    const d = parsed.data;
    const id = await insertRecord("jusoor_talents", [...talentFields, "owner_id"], [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability,actor.userId]);
    res.status(201).json(CreateTalentResponse.parse(managed((await pool.query(`${talentSelect} WHERE t.id=$1`, [id])).rows[0], actor, "talent")));
  });
  router.patch("/talents/:id", requireRoles("candidate", "recruiter", "admin"), async (req, res) => {
    const actor = actorOf(res)!;
    const params = UpdateTalentParams.safeParse(req.params), parsed = UpdateTalentBody.safeParse(req.body);
    if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid talent details." }); return; }
    const d = parsed.data, id = params.data.id;
    if (!await updateRecord("jusoor_talents", "t", id, talentFields, [d.name,d.role,d.location,d.category,d.skills,d.experience,d.bio,d.availability], talentScope(actor, "t", true), actor.userId)) {
      res.status(404).json({ error: "Talent not found." }); return;
    }
    res.json(UpdateTalentResponse.parse(managed((await pool.query(`${talentSelect} WHERE t.id=$1`, [id])).rows[0], actor, "talent")));
  });

  router.post("/talents/:id/cv/upload-url", requireRoles("candidate", "recruiter", "admin"), async (req, res): Promise<void> => {
    const actor = actorOf(res)!;
    const params = UpdateTalentParams.safeParse(req.params);
    const parsed = RequestTalentCvUploadBody.safeParse(req.body);
    if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid CV upload details." }); return; }
    const name = safeCvName(parsed.data.name);
    const contentType = cvContentType(name);
    if (!contentType || parsed.data.contentType !== contentType || parsed.data.size > MAX_CV_SIZE) {
      res.status(400).json({ error: "Upload a PDF, DOC, or DOCX file up to 10 MB." }); return;
    }
    const talentId = params.data.id;
    const owned = await pool.query(
      `SELECT t.id FROM jusoor_talents t WHERE t.id=$2 AND (${talentScope(actor, "t", true)})`,
      [actor.userId, talentId],
    );
    if (!owned.rows[0]) { res.status(404).json({ error: "Talent profile not found." }); return; }
    try {
      await pool.query("DELETE FROM jusoor_cv_uploads WHERE expires_at < now()");
      const { uploadUrl, objectPath } = await cvStorage.createUpload();
      const pending = await pool.query(
        `INSERT INTO jusoor_cv_uploads (talent_id,owner_id,object_path,file_name,file_size,content_type,expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,now() + interval '15 minutes') RETURNING id`,
        [talentId, actor.userId, objectPath, name, parsed.data.size, contentType],
      );
      res.json(RequestTalentCvUploadResponse.parse({ uploadUrl, uploadId: pending.rows[0].id }));
    } catch (error) {
      req.log.error({ err: error, talentId }, "Could not create CV upload URL");
      res.status(500).json({ error: "Could not prepare the CV upload." });
    }
  });

  router.post("/talents/:id/cv/complete", requireRoles("candidate", "recruiter", "admin"), async (req, res): Promise<void> => {
    const actor = actorOf(res)!;
    const params = UpdateTalentParams.safeParse(req.params);
    const parsed = CompleteTalentCvUploadBody.safeParse(req.body);
    if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid CV upload details." }); return; }
    const talentId = params.data.id;
    const pending = await pool.query(
      `SELECT u.id,u.object_path,u.file_name,u.file_size,u.content_type
       FROM jusoor_cv_uploads u JOIN jusoor_talents t ON t.id=u.talent_id
       WHERE u.id=$2 AND u.talent_id=$3 AND u.owner_id=$1 AND u.expires_at > now()
         AND (${talentScope(actor, "t", true)})`,
      [actor.userId, parsed.data.uploadId, talentId],
    );
    const upload = pending.rows[0] as { object_path: string; file_name: string; file_size: number; content_type: string } | undefined;
    if (!upload) { res.status(404).json({ error: "CV upload not found or expired." }); return; }
    try {
      const file: File = cvStorage.getFile(upload.object_path);
      const [exists] = await file.exists();
      if (!exists) { res.status(400).json({ error: "The CV file has not finished uploading." }); return; }
      const [metadata] = await file.getMetadata();
      if (Number(metadata.size) !== upload.file_size || metadata.contentType !== upload.content_type) {
        res.status(400).json({ error: "The uploaded CV does not match the expected file." }); return;
      }
      const previous = await pool.query(
        `SELECT t.cv_path FROM jusoor_talents t WHERE t.id=$2 AND (${talentScope(actor, "t", true)})`,
        [actor.userId, talentId],
      );
      if (!previous.rows[0]) { res.status(404).json({ error: "Talent profile not found." }); return; }
      const updated = await pool.query(
        `UPDATE jusoor_talents t SET cv_path=$3,cv_name=$4,cv_size=$5,cv_content_type=$6
         WHERE t.id=$2 AND (${talentScope(actor, "t", true)})
         RETURNING t.cv_name AS name,t.cv_size AS size,t.cv_content_type AS "contentType",t.cv_path AS "path"`,
        [actor.userId, talentId, upload.object_path, upload.file_name, upload.file_size, upload.content_type],
      );
      if (!updated.rows[0]) { res.status(404).json({ error: "Talent profile not found." }); return; }
      await pool.query("DELETE FROM jusoor_cv_uploads WHERE id=$1 AND owner_id=$2", [parsed.data.uploadId, actor.userId]);
      await pool.query("INSERT INTO jusoor_activity(message,owner_id) VALUES ($1,$2)", [`jusoor_talents: CV updated for record ${talentId}`, actor.userId]);
      const oldPath = previous.rows[0].cv_path as string | null;
      if (oldPath && oldPath !== upload.object_path) {
        try { await cvStorage.getFile(oldPath).delete({ ignoreNotFound: true }); }
        catch (error) { req.log.warn({ err: error, talentId }, "Could not remove replaced CV object"); }
      }
      res.json(CompleteTalentCvUploadResponse.parse({
        name: updated.rows[0].name,
        size: updated.rows[0].size,
        contentType: updated.rows[0].contentType,
      }));
    } catch (error) {
      req.log.error({ err: error, talentId }, "Could not attach uploaded CV");
      res.status(500).json({ error: "Could not attach the CV." });
    }
  });

  router.get("/talents/:id/cv", requireAccount, async (req, res): Promise<void> => {
    const actor = actorOf(res)!;
    const params = UpdateTalentParams.safeParse(req.params);
    if (!params.success) { res.status(400).json({ error: "Invalid talent profile." }); return; }
    const result = await pool.query(
      `SELECT t.cv_path,t.cv_name,t.cv_size,t.cv_content_type FROM jusoor_talents t
       WHERE t.id=$2 AND (${talentScope(actor, "t", false)})`,
      [actor.userId, params.data.id],
    );
    const cv = result.rows[0] as { cv_path: string | null; cv_name: string | null; cv_size: number | null; cv_content_type: string | null } | undefined;
    if (!cv?.cv_path || !cv.cv_name || !cv.cv_content_type) { res.status(404).json({ error: "CV not found." }); return; }
    try {
      const file = cvStorage.getFile(cv.cv_path);
      const [exists] = await file.exists();
      if (!exists) { res.status(404).json({ error: "CV not found." }); return; }
      const [metadata] = await file.getMetadata();
      const fallbackName = cv.cv_name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
      res.setHeader("Content-Type", cv.cv_content_type);
      res.setHeader("Content-Length", String(metadata.size ?? cv.cv_size));
      res.setHeader("Content-Disposition", `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(cv.cv_name)}`);
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "sandbox");
      const stream = file.createReadStream();
      stream.on("error", (error) => {
        req.log.error({ err: error, talentId: params.data.id }, "Could not stream CV file");
        if (!res.headersSent) res.status(500).json({ error: "Could not download the CV." });
        else res.destroy(error);
      });
      stream.pipe(res);
    } catch (error) {
      req.log.error({ err: error, talentId: params.data.id }, "Could not read CV file");
      res.status(500).json({ error: "Could not download the CV." });
    }
  });

  router.get("/jobs", async (_req, res) => {
    const actor = actorOf(res);
    const scope = actor?.role ? `((j.status='Open' AND j.is_example=false) OR (${jobScope(actor)}))` : "j.status='Open' AND j.is_example=false AND $1::text IS NULL";
    const result = await pool.query(`${jobSelect} WHERE ${scope} ORDER BY j.id DESC`, [actor?.role ? actor.userId : null]);
    res.json(ListJobsResponse.parse(result.rows.map((row) => managed(row, actor, "job"))));
  });
  router.post("/jobs", requireRoles("employer", "recruiter", "admin"), async (req, res) => {
    const actor = actorOf(res)!;
    const parsed = CreateJobBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Please complete all job fields correctly." }); return; }
    const d = parsed.data;
    const id = await insertRecord("jusoor_jobs", [...jobFields, "owner_id"], [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status,actor.userId]);
    res.status(201).json(CreateJobResponse.parse(managed((await pool.query(`${jobSelect} WHERE j.id=$1`, [id])).rows[0], actor, "job")));
  });
  router.patch("/jobs/:id", requireRoles("employer", "recruiter", "admin"), async (req, res) => {
    const actor = actorOf(res)!;
    const params = UpdateJobParams.safeParse(req.params), parsed = UpdateJobBody.safeParse(req.body);
    if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid job details." }); return; }
    const d = parsed.data, id = params.data.id;
    if (!await updateRecord("jusoor_jobs", "j", id, jobFields, [d.title,d.company,d.location,d.type,d.category,d.salary,d.description,d.status], jobScope(actor), actor.userId)) {
      res.status(404).json({ error: "Job not found." }); return;
    }
    res.json(UpdateJobResponse.parse(managed((await pool.query(`${jobSelect} WHERE j.id=$1`, [id])).rows[0], actor, "job")));
  });

  for (const config of [
    { route: "talents", table: "jusoor_talents", alias: "t", schema: DeleteTalentParams, scope: (a: Actor) => talentScope(a, "t", true) },
    { route: "jobs", table: "jusoor_jobs", alias: "j", schema: DeleteJobParams, scope: (a: Actor) => jobScope(a) },
    // Candidates may withdraw their own application; only hiring staff may change its stage/notes.
    { route: "applications", table: "jusoor_applications", alias: "a", schema: DeleteApplicationParams, scope: (a: Actor) => applicationScope(a) },
  ]) {
    router.delete(`/${config.route}/:id`, requireAccount, async (req, res) => {
      const actor = actorOf(res)!;
      const params = config.schema.safeParse(req.params);
      if (!params.success) { res.status(400).json({ error: "Invalid ID." }); return; }
      const result = await pool.query(`WITH changed AS (DELETE FROM ${config.table} ${config.alias} WHERE ${config.alias}.id=$2 AND (${config.scope(actor)}) RETURNING ${config.alias}.id),
        logged AS (INSERT INTO jusoor_activity(message,owner_id) SELECT '${config.table}: record ' || id || ' deleted',$1 FROM changed)
        SELECT id FROM changed`, [actor.userId, params.data.id]);
      if (!result.rowCount) { res.status(404).json({ error: "Record not found." }); return; }
      res.sendStatus(204);
    });
  }

  router.get("/applications", requireAccount, async (_req, res) => {
    const actor = actorOf(res)!;
    res.json(ListApplicationsResponse.parse((await pool.query(`${appSelect(actor)} WHERE ${applicationScope(actor)} ORDER BY a.id DESC`, [actor.userId])).rows));
  });
  router.post("/applications", requireRoles("candidate", "recruiter", "admin"), async (req, res) => {
    const actor = actorOf(res)!;
    const parsed = CreateApplicationBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Select your talent profile and a job." }); return; }
    const d = parsed.data, client = await pool.connect();
    try {
      await client.query("BEGIN");
      const talent = (await client.query(`SELECT t.id FROM jusoor_talents t WHERE (${talentScope(actor, "t", true)}) AND t.id=$2 FOR KEY SHARE`, [actor.userId,d.talentId])).rows[0];
      if (!talent) { await client.query("ROLLBACK"); res.status(404).json({ error: "Talent profile not found." }); return; }
      const job = (await client.query("SELECT status,is_example FROM jusoor_jobs WHERE id=$1 FOR UPDATE", [d.jobId])).rows[0];
      if (!job) { await client.query("ROLLBACK"); res.status(404).json({ error: "Job not found." }); return; }
      if (job.is_example) { await client.query("ROLLBACK"); res.status(404).json({ error: "Job not found." }); return; }
      if (job.status !== "Open") { await client.query("ROLLBACK"); res.status(409).json({ error: "This job is closed." }); return; }
      const result = await client.query(`INSERT INTO jusoor_applications (talent_id,job_id,cover_note) VALUES ($1,$2,$3)
        ON CONFLICT (talent_id,job_id) DO NOTHING RETURNING id`, [d.talentId,d.jobId,d.notes]);
      if (!result.rows[0]) { await client.query("ROLLBACK"); res.status(409).json({ error: "This profile has already applied to this job." }); return; }
      await client.query("INSERT INTO jusoor_activity(message,owner_id) VALUES ($1,$2)", [`jusoor_applications: record ${result.rows[0].id} created`,actor.userId]);
      const application = (await client.query(`${appSelect(actor)} WHERE a.id=$2 AND $1::text IS NOT NULL`, [actor.userId,result.rows[0].id])).rows[0];
      await client.query("COMMIT");
      res.status(201).json(CreateApplicationResponse.parse(application));
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  });
  router.patch("/applications/:id", requireRoles("employer", "recruiter", "admin"), async (req, res) => {
    const actor = actorOf(res)!;
    const params = UpdateApplicationParams.safeParse(req.params), parsed = UpdateApplicationBody.safeParse(req.body);
    if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid application details." }); return; }
    const id = params.data.id, d = parsed.data;
    if (!await updateRecord("jusoor_applications", "a", id, ["stage", "notes"], [d.stage,d.notes], applicationScope(actor, true), actor.userId)) {
      res.status(404).json({ error: "Application not found." }); return;
    }
    res.json(UpdateApplicationResponse.parse((await pool.query(`${appSelect(actor)} WHERE a.id=$2 AND $1::text IS NOT NULL`, [actor.userId,id])).rows[0]));
  });
  router.get("/summary", requireRoles("recruiter", "admin"), async (_req, res) => {
    const actor = actorOf(res)!;
    const params = [actor.userId];
    const [talents, jobs, apps, stages, categories] = await Promise.all([
      pool.query(`SELECT count(*)::int AS count FROM jusoor_talents t WHERE ${talentScope(actor)}`, params),
      pool.query(`SELECT count(*)::int AS count FROM jusoor_jobs j WHERE j.status='Open' AND (${jobScope(actor)})`, params),
      pool.query(`SELECT count(*)::int AS count, count(*) FILTER (WHERE stage='Hired')::int AS hired FROM jusoor_applications a WHERE ${applicationScope(actor)}`, params),
      pool.query(`SELECT stage AS name,count(*)::int AS count FROM jusoor_applications a WHERE ${applicationScope(actor)} GROUP BY stage`, params),
      pool.query(`SELECT category AS name,count(*)::int AS count FROM jusoor_talents t WHERE ${talentScope(actor)} GROUP BY category`, params),
    ]);
    res.json(GetSummaryResponse.parse({ talents: talents.rows[0].count, openJobs: jobs.rows[0].count, applications: apps.rows[0].count, hired: apps.rows[0].hired, stages: stages.rows, categories: categories.rows }));
  });
  router.get("/activity", requireRoles("recruiter", "admin"), async (_req, res) => {
    const actor = actorOf(res)!;
    res.json(ListActivityResponse.parse((await pool.query(`SELECT id,message,created_at::text AS "createdAt" FROM jusoor_activity
      WHERE is_example=false AND ${actor.role === "admin" ? "$1::text IS NOT NULL" : "owner_id=$1"} ORDER BY id DESC LIMIT 12`, [actor.userId])).rows));
  });
  router.use((err: unknown, req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
    const code = err && typeof err === "object" && "code" in err ? String(err.code) : "unknown";
    req.log?.error({ code }, "Recruitment request failed");
    res.status(500).json({ error: "We couldn't save or load this information. Please try again." });
  });
  return router;
}
export default createJusoorRouter();
