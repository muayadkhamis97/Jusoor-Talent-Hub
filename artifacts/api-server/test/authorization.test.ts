import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import type { File } from "@google-cloud/storage";
import { clerkClient } from "@clerk/express";
import express from "express";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import { createJusoorRouter, type MediaStorage } from "../src/routes/jusoor";
import { findVerifiedPrimaryEmailUser, grantAdminUser, type ClerkEmailUser } from "../src/lib/admin-provisioning";

// Real HTTP + PostgreSQL. Only identity verification is replaced in this isolated test
// server; no test identities/headers are recognized by the production app.
const prefix = `authorization-${randomUUID()}`;
const ids = { c1: `${prefix}-c1`, c2: `${prefix}-c2`, e1: `${prefix}-e1`, e2: `${prefix}-e2`, recruiter: `${prefix}-owner`, legacyAdmin: `${prefix}-legacy-admin`, additionalAdmin: `${prefix}-additional-admin`, scopedRecruiter: `${prefix}-r`, invited: `${prefix}-invited`, invitedAdmin: `${prefix}-invited-admin`, secondInvitedAdmin: `${prefix}-second-invited-admin`, unverifiedAdmin: `${prefix}-unverified-admin`, mismatchedAdmin: `${prefix}-mismatched-admin`, cancelledAdmin: `${prefix}-cancelled-admin`, racingCancelledAdmin: `${prefix}-racing-cancelled-admin`, fresh: `${prefix}-new`, accessTarget: `${prefix}-target`, bootstrapTarget: `${prefix}-bootstrap`, noEmail: `${prefix}-no-email` };
const originalOwnerId = process.env.JUSOOR_OWNER_USER_ID;
const verifiedEmailOverrides = new Map<string,string|null>();
let server: Server;
let base: string;
let t1: number, t2: number, legacyTalent: number;
let j1: number, j2: number, closedJob: number, a1: number, a2: number;
const createdTalents: number[] = [];
const createdJobs: number[] = [];
const createdApplications: number[] = [];
const mockMediaObjects = new Set<string>();
const mediaStorage: MediaStorage = {
  createUpload: async (kind) => {
    const objectPath = `/objects/jusoor-media/${kind}/${randomUUID()}`;
    mockMediaObjects.add(objectPath);
    return { uploadUrl: "https://storage.example.invalid/upload", objectPath };
  },
  getFile: (objectPath) => ({
    exists: async () => [mockMediaObjects.has(objectPath)],
    getMetadata: async () => objectPath.includes("/cv/")
      ? [{ size: "1234", contentType: "application/pdf" }]
      : [{ size: "2048", contentType: "image/png" }],
    createReadStream: () => {
      const body = Buffer.alloc(objectPath.includes("/cv/") ? 1234 : 2048);
      body.write("Private CV fixture");
      return Readable.from([body]);
    },
    delete: async () => { mockMediaObjects.delete(objectPath); return [{}]; },
  } as unknown as File),
};
const talent = { name: "Security test profile", role: "Engineer", location: "Remote", category: "Engineering", skills: ["Testing"], experience: 3, bio: "Synthetic test data", availability: "Available" };
const job = { title: "Security test opening", company: "Synthetic company", location: "Remote", type: "Full-time", category: "Engineering", salary: "", description: "Synthetic test role", status: "Open" };

async function api(path: string, who?: string, method = "GET", data?: unknown) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...(who ? { "x-test-identity": who } : {}), ...(data ? { "Content-Type": "application/json" } : {}) },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  return { status: response.status, headers: response.headers, body: response.status === 204 ? null : await response.json() };
}
async function apiText(path: string, who?: string) {
  const response = await fetch(`${base}${path}`, {
    headers: { ...(who ? { "x-test-identity": who } : {}) },
  });
  return { status: response.status, headers: response.headers, body: await response.text() };
}
async function decideApproval(kind: "talents" | "jobs" | "applications" | "deactivations", id: number, approvalStatus: "approved" | "rejected" = "approved") {
  return api(`/admin/approvals/${kind}/${id}`, ids.recruiter, "PATCH", { approvalStatus });
}
before(async () => {
  process.env.JUSOOR_OWNER_USER_ID = ids.recruiter;
  for (const [user, role] of [[ids.c1,"talent"],[ids.c2,"talent"],[ids.e1,"employer"],[ids.e2,"employer"],[ids.recruiter,"talent"],[ids.legacyAdmin,"admin"],[ids.additionalAdmin,"admin"],[ids.scopedRecruiter,"recruiter"],[ids.accessTarget,"talent"],[ids.bootstrapTarget,"talent"],[ids.noEmail,"talent"]]) {
    await pool.query("INSERT INTO jusoor_users(clerk_user_id,role) VALUES ($1,$2)", [user,role]);
  }
  await pool.query("INSERT INTO jusoor_admin_grants(user_id) VALUES ($1)", [ids.additionalAdmin]);
  const app = express();
  app.use(express.json());
  app.use(createJusoorRouter(
    (req) => req.get("x-test-identity") ?? null,
    async (userId) => verifiedEmailOverrides.has(userId)
      ? verifiedEmailOverrides.get(userId)!
      : `${userId}@example.invalid`,
    mediaStorage,
  ));
  server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  const address = server.address();
  assert(address && typeof address !== "string");
  base = `http://127.0.0.1:${address.port}`;
  for (const who of [ids.c1, ids.c2, ids.recruiter]) {
    const result = await api("/talents", who, "POST", talent);
    assert.equal(result.status, 201, JSON.stringify(result.body));
    createdTalents.push(result.body.id);
  }
  [t1,t2,legacyTalent] = createdTalents as [number,number,number];
  assert.equal((await decideApproval("talents",t1)).status,200);
  assert.equal((await decideApproval("talents",t2)).status,200);
  await pool.query("UPDATE jusoor_talents SET owner_id=NULL WHERE id=$1", [legacyTalent]);
  for (const [who, status] of [[ids.e1,"Open"],[ids.e2,"Open"],[ids.e2,"Closed"]]) {
    const result = await api("/jobs", who, "POST", { ...job, status });
    assert.equal(result.status, 201);
    createdJobs.push(result.body.id);
  }
  [j1,j2,closedJob] = createdJobs as [number,number,number];
  for (const id of createdJobs) assert.equal((await decideApproval("jobs",id)).status,200);
  const app1 = await api("/applications", ids.c1, "POST", { talentId:t1, jobId:j1, notes:"Candidate submission" });
  const app2 = await api("/applications", ids.c2, "POST", { talentId:t2, jobId:j2, notes:"Other submission" });
  assert.equal(app1.status, 201);
  assert.equal(app2.status, 201);
  a1 = app1.body.id;
  a2 = app2.body.id;
  createdApplications.push(a1,a2);
  assert.equal((await decideApproval("applications",a1)).status,200);
  assert.equal((await decideApproval("applications",a2)).status,200);
});
after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  await pool.query("DELETE FROM jusoor_applications WHERE id=ANY($1::int[])", [createdApplications]);
  await pool.query("DELETE FROM jusoor_talents WHERE id=ANY($1::int[])", [createdTalents]);
  await pool.query("DELETE FROM jusoor_jobs WHERE id=ANY($1::int[])", [createdJobs]);
  await pool.query("DELETE FROM jusoor_users WHERE clerk_user_id=ANY($1::text[])", [Object.values(ids)]);
  await pool.query("DELETE FROM jusoor_accounts WHERE user_id=ANY($1::text[])", [Object.values(ids)]);
  await pool.query("DELETE FROM jusoor_role_audit WHERE actor_user_id=ANY($1::text[]) OR target_user_id=ANY($1::text[])", [Object.values(ids)]);
  await pool.query("DELETE FROM jusoor_invitations WHERE clerk_invitation_id LIKE $1", [`${prefix}%`]);
  const messages = [
     ...createdTalents.flatMap((id) => ["created","updated","deleted","approved","rejected"].map((action) => `jusoor_talents: record ${id} ${action}`)),
     ...createdTalents.flatMap((id) => ["requested","approved","rejected"].map((action) => `jusoor_talents: record ${id} deactivation ${action}`)),
    ...createdJobs.flatMap((id) => ["created","updated","deleted","approved","rejected"].map((action) => `jusoor_jobs: record ${id} ${action}`)),
    ...createdApplications.flatMap((id) => ["created","updated","deleted","approved","rejected"].map((action) => `jusoor_applications: record ${id} ${action}`)),
  ];
  await pool.query("DELETE FROM jusoor_activity WHERE message=ANY($1::text[])", [messages]);
  if (originalOwnerId === undefined) delete process.env.JUSOOR_OWNER_USER_ID;
  else process.env.JUSOOR_OWNER_USER_ID = originalOwnerId;
  await pool.end();
});

test("anonymous users can read open jobs but no private records or mutations", async () => {
  const jobs = await api("/jobs");
  assert.equal(jobs.status, 200);
  assert(!jobs.body.some((j: {id:number}) => j.id === closedJob));
  assert(jobs.body.every((j: {applicationCount:number;canManage:boolean;owner_id?:string}) => j.applicationCount === 0 && !j.canManage && !j.owner_id));
  for (const path of ["/account","/talents","/applications","/summary","/activity"]) {
    assert.equal((await api(path)).status, 401, path);
  }
  for (const path of ["/talents","/jobs","/applications","/account"]) assert.equal((await api(path,undefined,"POST",{})).status, 401, path);
  for (const path of [`/talents/${t1}`,`/jobs/${j1}`,`/applications/${a1}`]) {
    assert.equal((await api(path,undefined,"PATCH",{})).status, 401, path);
    assert.equal((await api(path,undefined,"DELETE")).status, 401, path);
  }
});
test("one-time account enrollment rejects privilege escalation and role changes", async () => {
  assert.equal((await api("/account",ids.fresh)).body.role, null);
  assert.equal((await api("/talents",ids.fresh)).status, 403);
  assert.equal((await api("/account",ids.fresh,"POST",{role:"recruiter"})).status, 400);
  assert.equal((await api("/account",ids.fresh,"POST",{role:"admin"})).status, 400);
  assert.equal((await api("/account",ids.fresh,"POST",{role:"candidate",userId:ids.recruiter})).status, 200);
  assert.equal((await api("/account",ids.fresh,"POST",{role:"employer"})).status, 409);
  assert.equal((await api("/account",ids.fresh)).body.role, "candidate");
  assert.equal((await api("/account",ids.recruiter)).body.role, "admin");
  assert.equal((await api("/account",ids.legacyAdmin)).body.role, null);
});
test("candidate reads are owned, non-cacheable and exclude legacy demo profiles", async () => {
  const result = await api("/talents",ids.c1);
  assert.equal(result.status, 200);
  assert.match(result.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(result.body.map((t: {id:number}) => t.id), [t1]);
  assert.equal(result.body[0].canManage, true);
  assert.equal(result.body[0].owner_id, undefined);
  const apps = await api("/applications",ids.c1);
  assert.deepEqual(apps.body.map((a: {id:number}) => a.id), [a1]);
  assert.equal((await api("/talents",ids.c2)).body.some((t: {id:number}) => t.id === legacyTalent), false);
});
test("employers see only their own applicants, and cannot edit candidate profiles", async () => {
  assert.deepEqual((await api("/applications",ids.e1)).body.map((a: {id:number}) => a.id), [a1]);
  const profiles = (await api("/talents",ids.e1)).body;
  assert.deepEqual(profiles.map((t: {id:number}) => t.id), [t1]);
  assert.equal(profiles[0].canManage, false);
  assert.equal((await api(`/talents/${t1}`,ids.e1,"PATCH",talent)).status, 403);
  assert.equal((await api(`/talents/${t1}`,ids.e1,"DELETE")).status, 404);
  assert.equal((await api("/talents",ids.e1,"POST",talent)).status, 403);
  assert.equal((await api("/applications",ids.e1,"POST",{talentId:t1,jobId:j1,notes:""})).status, 403);
});
test("admins approve candidate profiles, job postings, and each application before employer access", async () => {
  assert.equal((await api("/admin/approvals",ids.c1)).status,403);
  assert.equal((await api("/admin/approvals")).status,401);

  const profile = await api("/talents",ids.c1,"POST",{...talent,name:"Review-gated profile"});
  assert.equal(profile.status,201);
  createdTalents.push(profile.body.id);
  assert.equal(profile.body.approvalStatus,"pending");
  assert.equal((await api("/applications",ids.c1,"POST",{talentId:profile.body.id,jobId:j1,notes:""})).status,409);

  const posting = await api("/jobs",ids.e1,"POST",{...job,title:"Review-gated opening"});
  assert.equal(posting.status,201);
  createdJobs.push(posting.body.id);
  assert.equal(posting.body.approvalStatus,"pending");
  assert.equal((await api("/jobs")).body.some((entry:{id:number})=>entry.id===posting.body.id),false);
  assert.equal((await api("/jobs",ids.e1)).body.some((entry:{id:number})=>entry.id===posting.body.id),true);
  assert.equal((await api("/applications",ids.c1,"POST",{talentId:t1,jobId:posting.body.id,notes:""})).status,409);

  let queue = await api("/admin/approvals",ids.recruiter);
  assert(queue.body.talents.some((entry:{id:number})=>entry.id===profile.body.id));
  assert(queue.body.jobs.some((entry:{id:number})=>entry.id===posting.body.id));
  assert.equal((await api(`/admin/approvals/talents/${profile.body.id}`,ids.c1,"PATCH",{approvalStatus:"approved"})).status,403);
  assert.equal((await api(`/admin/approvals/talents/${profile.body.id}`,ids.recruiter,"PATCH",{approvalStatus:"invalid"})).status,400);
  assert.equal((await decideApproval("talents",profile.body.id)).status,200);

  const submitted = await api("/applications",ids.c1,"POST",{talentId:profile.body.id,jobId:j1,notes:"Please review my application."});
  assert.equal(submitted.status,201);
  createdApplications.push(submitted.body.id);
  assert.equal(submitted.body.approvalStatus,"pending");
  assert.equal((await api("/applications",ids.e1)).body.some((entry:{id:number})=>entry.id===submitted.body.id),false);

  await api(`/talents/${profile.body.id}`,ids.c1,"PATCH",{...talent,name:"Updated while application is pending"});
  assert.equal((await api("/talents",ids.c1)).body.find((entry:{id:number})=>entry.id===profile.body.id).approvalStatus,"pending");
  queue = await api("/admin/approvals",ids.recruiter);
  const queuedApplication = queue.body.applications.find((entry:{id:number})=>entry.id===submitted.body.id);
  assert.equal(queuedApplication.canApprove,false);
  assert.match(queuedApplication.blockedReason,/candidate profile/i);
  assert.equal((await decideApproval("applications",submitted.body.id)).status,409);

  assert.equal((await decideApproval("talents",profile.body.id)).status,200);
  assert.equal((await decideApproval("applications",submitted.body.id)).status,200);
  assert.equal((await api("/applications",ids.e1)).body.some((entry:{id:number})=>entry.id===submitted.body.id),true);
  assert.equal((await api("/talents",ids.e1)).body.some((entry:{id:number})=>entry.id===profile.body.id),true);

  assert.equal((await decideApproval("jobs",posting.body.id)).status,200);
  assert.equal((await api("/jobs")).body.some((entry:{id:number})=>entry.id===posting.body.id),true);
  const rejectedApplication = await api("/applications",ids.c1,"POST",{talentId:t1,jobId:posting.body.id,notes:"Another application"});
  assert.equal(rejectedApplication.status,201);
  createdApplications.push(rejectedApplication.body.id);
  assert.equal((await decideApproval("applications",rejectedApplication.body.id,"rejected")).status,200);
  assert.equal((await api("/applications",ids.c1)).body.find((entry:{id:number})=>entry.id===rejectedApplication.body.id).approvalStatus,"rejected");
  assert.equal((await api("/applications",ids.e1)).body.some((entry:{id:number})=>entry.id===rejectedApplication.body.id),false);
});
test("CV uploads and downloads follow profile ownership and applicant visibility", async () => {
  const metadata = { name: "resume.pdf", size: 1234, contentType: "application/pdf" };
  assert.equal((await api(`/talents/${t1}/cv/upload-url`, undefined, "POST", metadata)).status, 401);
  assert.equal((await api(`/talents/${t1}/cv/upload-url`, ids.e1, "POST", metadata)).status, 403);
  assert.equal((await api(`/talents/${t1}/cv/upload-url`, ids.c2, "POST", metadata)).status, 404);
  assert.equal((await api(`/talents/${t1}/cv/upload-url`, ids.c1, "POST", { ...metadata, name: "resume.exe" })).status, 400);
  assert.equal((await api(`/talents/${t1}/cv/upload-url`, ids.c1, "POST", { ...metadata, size: 10 * 1024 * 1024 + 1 })).status, 400);

  const requested = await api(`/talents/${t1}/cv/upload-url`, ids.c1, "POST", metadata);
  assert.equal(requested.status, 200);
  const completed = await api(`/talents/${t1}/cv/complete`, ids.c1, "POST", { uploadId: requested.body.uploadId });
  assert.equal(completed.status, 200);
  assert.deepEqual(completed.body, { name: "resume.pdf", size: 1234, contentType: "application/pdf" });
  assert.equal((await api("/talents",ids.c1)).body.find((profile: {id:number}) => profile.id === t1).approvalStatus,"pending");
  assert.equal((await decideApproval("talents",t1)).status,200);
  const listed = await api("/talents", ids.c1);
  assert.equal(listed.body.find((profile: { id: number }) => profile.id === t1).hasCv, true);

  const ownerDownload = await apiText(`/talents/${t1}/cv`, ids.c1);
  assert.equal(ownerDownload.status, 200);
  assert(ownerDownload.body.startsWith("Private CV fixture"));
  assert.match(ownerDownload.headers.get("cache-control")!, /no-store/);
  assert.match(ownerDownload.headers.get("content-disposition")!, /attachment/);
  const applicantEmployerDownload = await apiText(`/talents/${t1}/cv`, ids.e1);
  assert.equal(applicantEmployerDownload.status, 200);
  assert.equal((await apiText(`/talents/${t1}/cv`, ids.e2)).status, 404);
  assert.equal((await apiText(`/talents/${t1}/cv`, ids.c2)).status, 404);
});
test("talent photos follow the same profile privacy and ownership rules", async () => {
  const metadata = { name: "portrait.png", size: 2048, contentType: "image/png" };
  assert.equal((await api(`/talents/${t1}/photo/upload-url`, undefined, "POST", metadata)).status, 401);
  assert.equal((await api(`/talents/${t1}/photo/upload-url`, ids.e1, "POST", metadata)).status, 403);
  assert.equal((await api(`/talents/${t1}/photo/upload-url`, ids.c2, "POST", metadata)).status, 404);
  assert.equal((await api(`/talents/${t1}/photo/upload-url`, ids.c1, "POST", { ...metadata, name: "portrait.svg" })).status, 400);
  assert.equal((await api(`/talents/${t1}/photo/upload-url`, ids.c1, "POST", { ...metadata, size: 5 * 1024 * 1024 + 1 })).status, 400);

  const requested = await api(`/talents/${t1}/photo/upload-url`, ids.c1, "POST", metadata);
  assert.equal(requested.status, 200);
  const completed = await api(`/talents/${t1}/photo/complete`, ids.c1, "POST", { uploadId: requested.body.uploadId });
  assert.equal(completed.status, 200);
  assert.deepEqual(completed.body, { name: "portrait.png", size: 2048, contentType: "image/png" });
  assert.equal((await api("/talents",ids.c1)).body.find((profile: {id:number}) => profile.id === t1).approvalStatus,"pending");
  assert.equal((await decideApproval("talents",t1)).status,200);
  assert.equal((await api("/talents", ids.c1)).body.find((profile: { id: number }) => profile.id === t1).hasPhoto, true);

  const owner = await apiText(`/talents/${t1}/photo`, ids.c1);
  assert.equal(owner.status, 200);
  assert.match(owner.headers.get("cache-control")!, /no-store/);
  assert.match(owner.headers.get("content-disposition")!, /inline/);
  assert.equal((await apiText(`/talents/${t1}/photo`, ids.e1)).status, 200);
  assert.equal((await apiText(`/talents/${t1}/photo`, ids.e2)).status, 404);
  assert.equal((await apiText(`/talents/${t1}/photo`, ids.c2)).status, 404);
});
test("employers manage their own logo and only open-job logos are public", async () => {
  assert.equal((await api("/employer/profile", ids.c1)).status, 403);
  assert.equal((await api("/employer/profile/logo/upload-url", ids.c1, "POST", { name: "brand.png", size: 2048, contentType: "image/png" })).status, 403);
  assert.equal((await api("/employer/profile/logo/upload-url", ids.e1, "POST", { name: "brand.svg", size: 2048, contentType: "image/png" })).status, 400);

  for (const [owner, jobId] of [[ids.e1,j1],[ids.e2,closedJob]] as const) {
    const upload = await api("/employer/profile/logo/upload-url", owner, "POST", { name: "brand.png", size: 2048, contentType: "image/png" });
    assert.equal(upload.status, 200);
    assert.equal((await api("/employer/profile/logo/complete", owner, "POST", { uploadId: upload.body.uploadId })).status, 200);
    assert.equal((await api("/employer/profile", owner)).body.hasLogo, true);
    assert.equal((await apiText(`/jobs/${jobId}/company-logo`, owner)).status, 200);
  }
  const publicLogo = await apiText(`/jobs/${j1}/company-logo`);
  assert.equal(publicLogo.status, 200);
  assert.match(publicLogo.headers.get("cache-control")!, /public/);
  assert.equal((await apiText(`/jobs/${closedJob}/company-logo`)).status, 404);
  assert.equal((await apiText(`/jobs/${closedJob}/company-logo`, ids.e1)).status, 404);
  assert.equal((await api("/jobs", ids.e1)).body.find((item: { id: number }) => item.id === j1).companyLogoUrl, `/api/jobs/${j1}/company-logo`);
});
test("cross-owner writes fail and body identity fields cannot transfer ownership", async () => {
  assert.equal((await api(`/talents/${t2}`,ids.c1,"PATCH",talent)).status, 404);
  assert.equal((await api(`/talents/${t2}`,ids.c1,"DELETE")).status, 404);
  assert.equal((await api(`/jobs/${j2}`,ids.e1,"PATCH",job)).status, 404);
  assert.equal((await api(`/jobs/${j2}`,ids.e1,"DELETE")).status, 404);
  assert.equal((await api(`/applications/${a2}`,ids.e1,"PATCH",{stage:"Hired",notes:"stolen"})).status, 404);
  assert.equal((await api(`/applications/${a2}`,ids.e1,"DELETE")).status, 404);
  assert.equal((await api(`/applications/${a2}`,ids.c1,"DELETE")).status, 404);
  assert.equal((await api(`/talents/${t1}`,ids.c1,"PATCH",{...talent,ownerId:ids.c2,owner_id:ids.c2})).status, 200);
  assert.equal((await api("/talents",ids.c1)).body.find((profile: {id:number}) => profile.id === t1).approvalStatus,"pending");
  assert.equal((await decideApproval("talents",t1)).status,200);
  assert.equal((await api("/talents",ids.c2)).body.some((t: {id:number}) => t.id === t1), false);
  assert.equal((await api(`/jobs/${j1}`,ids.e1,"PATCH",{...job,ownerId:ids.e2,owner_id:ids.e2})).status, 200);
  assert.equal((await api("/jobs",ids.e1)).body.find((j: {id:number}) => j.id === j1).approvalStatus,"pending");
  assert.equal((await decideApproval("jobs",j1)).status,200);
  assert.equal((await api("/jobs",ids.e2)).body.find((j: {id:number}) => j.id === j1).canManage, false);
});
test("applications require an owned profile, an open job and no duplicate", async () => {
  assert.equal((await api("/applications",ids.c1,"POST",{talentId:t2,jobId:j1,notes:""})).status, 404);
  assert.equal((await api("/applications",ids.c1,"POST",{talentId:legacyTalent,jobId:j1,notes:""})).status, 404);
  assert.equal((await api("/applications",ids.c1,"POST",{talentId:t1,jobId:closedJob,notes:""})).status, 409);
  assert.equal((await api("/applications",ids.c1,"POST",{talentId:t1,jobId:j1,notes:""})).status, 409);
  assert.equal((await api("/jobs",ids.c1,"POST",job)).status, 403);
  assert.equal((await api(`/applications/${a1}`,ids.c1,"PATCH",{stage:"Hired",notes:""})).status, 403);
});
test("application submissions cannot set hiring state or internal notes", async () => {
  const coverNote = "Please consider my application.";
  const submitted = await api("/applications",ids.c1,"POST",{
    talentId:t1,
    jobId:j2,
    notes:coverNote,
    stage:"Hired",
    approvalStatus:"approved",
    internalNotes:"FORGED internal hiring notes",
  });
  assert.equal(submitted.status,201);
  createdApplications.push(submitted.body.id);
  assert.equal(submitted.body.stage,"Applied");
  assert.equal(submitted.body.approvalStatus,"pending");
  assert.equal(submitted.body.notes,coverNote);
  assert.equal(submitted.body.coverNote,coverNote);

  const saved = (await pool.query(
    `SELECT stage,"approval_status" AS "approvalStatus",cover_note AS "coverNote",notes AS "internalNotes"
     FROM jusoor_applications WHERE id=$1`,
    [submitted.body.id],
  )).rows[0];
  assert.deepEqual(saved,{
    stage:"Applied",
    approvalStatus:"pending",
    coverNote,
    internalNotes:"",
  });
});
test("internal hiring notes never reach candidates; stage updates still do", async () => {
  const changed = await api(`/applications/${a1}`,ids.e1,"PATCH",{stage:"Interview",notes:"CONFIDENTIAL hiring discussion"});
  assert.equal(changed.status, 200);
  assert.equal(changed.body.coverNote, "Candidate submission");
  const candidate = await api("/applications",ids.c1);
  const candidateApplication = candidate.body.find((entry:{id:number}) => entry.id === a1);
  assert.equal(candidateApplication.stage, "Interview");
  assert.equal(candidateApplication.notes, "Candidate submission");
  assert(!JSON.stringify(candidate.body).includes("CONFIDENTIAL"));
  assert.equal((await api("/applications",ids.e1)).body.find((entry:{id:number}) => entry.id === a1).notes, "CONFIDENTIAL hiring discussion");
});
test("employers cannot redirect an application by patching its candidate or job", async () => {
  const submitted = await api("/applications",ids.c2,"POST",{talentId:t2,jobId:j1,notes:"Original application"});
  assert.equal(submitted.status,201);
  const applicationId = submitted.body.id as number;
  createdApplications.push(applicationId);
  assert.equal((await decideApproval("applications",applicationId)).status,200);

  const changed = await api(`/applications/${applicationId}`,ids.e1,"PATCH",{
    stage:"Interview",
    notes:"Updated hiring notes",
    talentId:t1,
    jobId:j2,
  });
  assert.equal(changed.status,200);
  assert.equal(changed.body.talentId,t2);
  assert.equal(changed.body.jobId,j1);
  assert.equal(changed.body.stage,"Interview");

  const stored = (await pool.query(
    `SELECT a.talent_id AS "talentId",a.job_id AS "jobId",j.owner_id AS "jobOwnerId"
     FROM jusoor_applications a JOIN jusoor_jobs j ON j.id=a.job_id WHERE a.id=$1`,
    [applicationId],
  )).rows[0];
  assert.deepEqual(stored,{talentId:t2,jobId:j1,jobOwnerId:ids.e1});

  assert((await api("/applications",ids.e1)).body.some((entry:{id:number})=>entry.id===applicationId));
  assert.equal((await api("/applications",ids.e2)).body.some((entry:{id:number})=>entry.id===applicationId),false);
});
test("agency admin actions and data remain forbidden to candidate/employer accounts", async () => {
  for (const who of [ids.c1, ids.e1]) for (const path of ["/summary","/activity"]) assert.equal((await api(path,who)).status, 403);
  assert.equal((await api("/summary",ids.recruiter)).status, 200);
  assert.equal((await api("/activity",ids.recruiter)).status, 200);
  assert.equal((await api("/admin/overview",ids.legacyAdmin)).status, 403);
  assert.equal((await api("/admin/overview",ids.additionalAdmin)).status, 200);
  assert.equal((await api("/admin/overview",ids.additionalAdmin)).body.canManageRecruiters, false);
  assert((await api("/talents",ids.recruiter)).body.some((t: {id:number}) => t.id === legacyTalent));
  assert.equal((await api(`/talents/${legacyTalent}`,ids.recruiter,"PATCH",talent)).status, 200);
  assert.equal((await api(`/jobs/${j2}`,ids.recruiter,"PATCH",job)).status, 200);
});
test("recruiters manage only owned work, with no access to another hiring team's notes", async () => {
  const ownTalent = await api("/talents",ids.scopedRecruiter,"POST",talent);
  const ownJob = await api("/jobs",ids.scopedRecruiter,"POST",job);
  assert.equal(ownTalent.status,201);
  assert.equal(ownJob.status,201);
  createdTalents.push(ownTalent.body.id);
  createdJobs.push(ownJob.body.id);
  assert.equal(ownTalent.body.approvalStatus,"pending");
  assert.equal(ownJob.body.approvalStatus,"pending");
  assert((await api("/talents",ids.scopedRecruiter)).body.some((entry:{id:number}) => entry.id === ownTalent.body.id));
  assert.equal((await decideApproval("talents",ownTalent.body.id)).status,200);
  assert.equal((await decideApproval("jobs",ownJob.body.id)).status,200);
  assert.equal((await api(`/talents/${t1}`,ids.scopedRecruiter,"PATCH",talent)).status,404);
  assert.equal((await api(`/jobs/${j1}`,ids.scopedRecruiter,"PATCH",job)).status,404);
  assert.equal((await api(`/applications/${a1}`,ids.scopedRecruiter,"PATCH",{stage:"Offer",notes:"Not permitted"})).status,404);
  assert(!(await api("/talents",ids.scopedRecruiter)).body.some((t:{id:number})=>t.id===t1));
  const outgoing = await api("/applications",ids.scopedRecruiter,"POST",{talentId:ownTalent.body.id,jobId:j1,notes:"Shared submission"});
  assert.equal(outgoing.status,201);
  createdApplications.push(outgoing.body.id);
  assert.equal(outgoing.body.approvalStatus,"pending");
  assert((await api("/applications",ids.scopedRecruiter)).body.some((entry:{id:number}) => entry.id === outgoing.body.id));
  assert.equal((await api("/applications",ids.e1)).body.some((a:{id:number})=>a.id===outgoing.body.id),false);
  assert.equal((await decideApproval("applications",outgoing.body.id)).status,200);
  assert.equal((await api(`/applications/${outgoing.body.id}`,ids.e1,"PATCH",{stage:"Interview",notes:"PRIVATE employer notes"})).status,200);
  const visible = (await api("/applications",ids.scopedRecruiter)).body.find((a:{id:number})=>a.id===outgoing.body.id);
  assert.equal(visible.notes,"Shared submission");
  assert.equal(visible.canManage,false);
  const incoming = await api("/applications",ids.c2,"POST",{talentId:t2,jobId:ownJob.body.id,notes:"Applicant submission"});
  assert.equal(incoming.status,201);
  createdApplications.push(incoming.body.id);
  assert.equal((await decideApproval("applications",incoming.body.id)).status,200);
  assert((await api("/talents",ids.scopedRecruiter)).body.some((t:{id:number})=>t.id===t2));
  assert.equal((await api(`/talents/${t2}`,ids.scopedRecruiter,"PATCH",talent)).status,404);
  assert.equal((await api(`/applications/${incoming.body.id}`,ids.scopedRecruiter,"PATCH",{stage:"Offer",notes:"Recruiter's own hiring notes"})).status,200);
  assert.equal((await api("/admin/overview",ids.scopedRecruiter)).status,403);
  await pool.query("UPDATE jusoor_jobs SET is_example=true WHERE id=$1",[ownJob.body.id]);
  for (const who of [undefined,ids.c2,ids.scopedRecruiter,ids.recruiter]) {
    assert(!(await api("/jobs",who)).body.some((j:{id:number})=>j.id===ownJob.body.id));
  }
});
test("verified invitations survive enrollment and disabling or demoting an account takes effect immediately", async () => {
  await pool.query(`INSERT INTO jusoor_invitations(email,role,clerk_invitation_id,invited_by)
    VALUES ($1,'recruiter',$2,$3)`,[`${ids.invited}@example.invalid`,prefix,ids.recruiter]);
  assert.equal((await api("/account",ids.invited)).body.role,"recruiter");
  const legacy = await api("/me",ids.invited);
  assert.equal(legacy.body.role,"recruiter");
  assert.equal(legacy.body.isActive,true);
  for (const who of [undefined,ids.c1,ids.e1,ids.scopedRecruiter]) {
    assert.equal((await api("/admin/overview",who)).status,who ? 403 : 401);
    assert.equal((await api(`/admin/accounts/${ids.invited}`,who,"PATCH",{isActive:false})).status,who ? 403 : 401);
  }
  assert.equal((await api("/admin/overview",ids.recruiter)).status,200);
  assert.equal((await api(`/admin/accounts/${ids.invited}`,ids.recruiter,"PATCH",{isActive:false})).status,200);
  for (const path of ["/account","/me","/talents","/applications","/admin/overview"]) assert.equal((await api(path,ids.invited)).status,403);
  assert.equal((await api("/jobs",ids.invited,"POST",job)).status,403);
  assert.equal((await api(`/admin/accounts/${ids.invited}`,ids.recruiter,"PATCH",{isActive:true,role:"employer",confirmRoleChange:true})).status,200);
  assert.equal((await api("/account",ids.invited)).body.role,"employer");
  assert.equal((await api("/talents",ids.invited,"POST",talent)).status,403);
  assert.equal((await pool.query("SELECT role FROM jusoor_accounts WHERE user_id=$1",[ids.invited])).rows[0].role,"employer");
});
test("admin invitations grant access only after verified enrollment and record the grant", async () => {
  const invitedEmail = `${ids.invitedAdmin}@example.invalid`;
  await pool.query(`INSERT INTO jusoor_invitations(email,role,clerk_invitation_id,invited_by)
    VALUES ($1,'admin',$2,$3)`,[invitedEmail,`${prefix}-admin-invite`,ids.recruiter]);
  const enrollment = await api("/account",ids.invitedAdmin);
  assert.equal(enrollment.body.role,"admin");
  await pool.query(`INSERT INTO jusoor_invitations(email,role,clerk_invitation_id,invited_by)
    VALUES ($1,'admin',$2,$3)`,[invitedEmail,`${prefix}-duplicate-admin-invite`,ids.recruiter]);
  assert.deepEqual((await pool.query(
    "SELECT status FROM jusoor_invitations WHERE email=$1 ORDER BY id",
    [invitedEmail],
  )).rows.map((row: {status:string}) => row.status),["accepted","pending"]);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM jusoor_admin_grants WHERE user_id=$1",[ids.invitedAdmin])).rows[0].n,1);
  assert.equal((await api("/admin/overview",ids.invitedAdmin)).status,200);
  const audit = await pool.query(`SELECT actor_user_id,target_user_id,from_role,to_role
    FROM jusoor_role_audit WHERE target_user_id=$1 ORDER BY id DESC LIMIT 1`,[ids.invitedAdmin]);
  assert.deepEqual(audit.rows[0],{
    actor_user_id:ids.recruiter,target_user_id:ids.invitedAdmin,from_role:"unassigned",to_role:"admin",
  });

  verifiedEmailOverrides.set(ids.secondInvitedAdmin, invitedEmail);
  const secondEnrollment = await api("/account",ids.secondInvitedAdmin,"POST",{role:"candidate"});
  assert.equal(secondEnrollment.status,200);
  assert.notEqual(secondEnrollment.body.role,"admin");
  const secondAccount = await pool.query(
    "SELECT role FROM jusoor_users WHERE clerk_user_id=$1",
    [ids.secondInvitedAdmin],
  );
  assert.equal(secondAccount.rows[0].role,"talent");
  assert.equal((await pool.query(
    "SELECT count(*)::int AS n FROM jusoor_admin_grants WHERE user_id=$1",
    [ids.secondInvitedAdmin],
  )).rows[0].n,0);
  assert.equal((await api("/admin/overview",ids.secondInvitedAdmin)).status,403);

  assert.equal((await pool.query(
    "SELECT count(*)::int AS n FROM jusoor_admin_grants WHERE user_id=$1",
    [ids.invitedAdmin],
  )).rows[0].n,1);
  assert.deepEqual((await pool.query(`SELECT actor_user_id,target_user_id,from_role,to_role
    FROM jusoor_role_audit WHERE target_user_id=$1 ORDER BY id DESC LIMIT 1`,[ids.invitedAdmin])).rows[0],audit.rows[0]);
});
test("admin invitations reject unverified, secondary-email, and cancelled enrollment", async () => {
  const cases = [
    {
      userId: ids.unverifiedAdmin,
      invitedEmail: `${ids.unverifiedAdmin}@example.invalid`,
      status: "pending",
      verifiedPrimaryEmail: null,
      expectedStatus: 403,
    },
    {
      userId: ids.mismatchedAdmin,
      invitedEmail: `${ids.mismatchedAdmin}-secondary@example.invalid`,
      status: "pending",
      verifiedPrimaryEmail: `${ids.mismatchedAdmin}-primary@example.invalid`,
      expectedStatus: 200,
    },
    {
      userId: ids.cancelledAdmin,
      invitedEmail: `${ids.cancelledAdmin}@example.invalid`,
      status: "cancelled",
      verifiedPrimaryEmail: `${ids.cancelledAdmin}@example.invalid`,
      expectedStatus: 200,
    },
  ] as const;

  for (const scenario of cases) {
    verifiedEmailOverrides.set(scenario.userId, scenario.verifiedPrimaryEmail);
    await pool.query(
      `INSERT INTO jusoor_invitations(email,role,clerk_invitation_id,invited_by,status)
       VALUES ($1,'admin',$2,$3,$4)`,
      [scenario.invitedEmail,`${prefix}-${scenario.userId}`,ids.recruiter,scenario.status],
    );

    const enrollment = await api("/account",scenario.userId);
    assert.equal(enrollment.status,scenario.expectedStatus,scenario.userId);
    if (scenario.expectedStatus === 200) assert.equal(enrollment.body.role,null,scenario.userId);

    const user = await pool.query("SELECT role FROM jusoor_users WHERE clerk_user_id=$1",[scenario.userId]);
    assert.equal(user.rowCount,0,`${scenario.userId} must not create an account`);
    const grant = await pool.query("SELECT count(*)::int AS n FROM jusoor_admin_grants WHERE user_id=$1",[scenario.userId]);
    assert.equal(grant.rows[0].n,0,`${scenario.userId} must not receive an admin grant`);
  }
});
test("cancelling an admin invitation blocks overlapping enrollment", async () => {
  const email = `${ids.racingCancelledAdmin}@example.invalid`;
  const invite = await pool.query(
    `INSERT INTO jusoor_invitations(email,role,clerk_invitation_id,invited_by)
     VALUES ($1,'admin',$2,$3) RETURNING id`,
    [email,`${prefix}-racing-admin-invite`,ids.recruiter],
  );
  let signalRevokeStarted!: () => void;
  const revokeStarted = new Promise<void>((resolve) => { signalRevokeStarted = resolve; });
  let releaseRevoke!: () => void;
  const revokeGate = new Promise<void>((resolve) => { releaseRevoke = resolve; });
  let revokedInvitationId: string | undefined;
  const invitations = clerkClient.invitations;
  const originalRevokeDescriptor = Object.getOwnPropertyDescriptor(invitations, "revokeInvitation");
  Object.defineProperty(invitations, "revokeInvitation", {
    configurable: true,
    value: async (invitationId: string) => {
      revokedInvitationId = invitationId;
      signalRevokeStarted();
      await revokeGate;
    },
  });

  let cancellation: ReturnType<typeof api> | undefined;
  let enrollment: ReturnType<typeof api> | undefined;
  try {
    cancellation = api(`/admin/invites/${invite.rows[0].id}`, ids.recruiter, "DELETE");
    await revokeStarted;

    let enrollmentFinished = false;
    const enrollmentPromise = api("/account", ids.racingCancelledAdmin).then((result) => {
      enrollmentFinished = true;
      return result;
    });
    enrollment = enrollmentPromise;
    let enrollmentWaitDetected = false;
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline && !enrollmentFinished) {
      const waiting = await pool.query(
        `SELECT EXISTS (
           SELECT 1 FROM pg_stat_activity
           WHERE datname=current_database() AND pid<>pg_backend_pid()
             AND wait_event_type='Lock' AND query ILIKE '%jusoor_invitations%'
         ) AS waiting`,
      );
      if (waiting.rows[0].waiting) {
        enrollmentWaitDetected = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    releaseRevoke();
    const [cancelResult, enrollmentResult] = await Promise.all([cancellation, enrollmentPromise]);
    assert.equal(enrollmentWaitDetected, true, "enrollment should wait for cancellation's invitation lock");
    assert.equal(revokedInvitationId, `${prefix}-racing-admin-invite`);
    assert.equal(cancelResult.status, 204);
    assert.equal(enrollmentResult.status, 200);
    assert.equal(enrollmentResult.body.role, null);

    const invitationStatus = await pool.query(
      "SELECT status FROM jusoor_invitations WHERE id=$1",
      [invite.rows[0].id],
    );
    assert.equal(invitationStatus.rows[0].status, "cancelled");
    const account = await pool.query(
      "SELECT role FROM jusoor_users WHERE clerk_user_id=$1",
      [ids.racingCancelledAdmin],
    );
    assert.equal(account.rowCount, 0, "cancelled enrollment must not create an account");
    const grant = await pool.query(
      "SELECT count(*)::int AS count FROM jusoor_admin_grants WHERE user_id=$1",
      [ids.racingCancelledAdmin],
    );
    assert.equal(grant.rows[0].count, 0, "cancelled enrollment must not leave an admin grant");
  } finally {
    releaseRevoke();
    if (originalRevokeDescriptor) {
      Object.defineProperty(invitations, "revokeInvitation", originalRevokeDescriptor);
    } else {
      delete (invitations as unknown as Record<string, unknown>).revokeInvitation;
    }
    await Promise.allSettled([cancellation, enrollment].filter((request): request is ReturnType<typeof api> => !!request));
  }
});
test("only the configured owner can grant or revoke recruiter access with confirmation and audit", async () => {
  assert.equal((await api(`/admin/accounts/${ids.accessTarget}`,ids.scopedRecruiter,"PATCH",{isActive:true,role:"recruiter",confirmRoleChange:true})).status,403);
  assert.equal((await api(`/admin/accounts/${ids.scopedRecruiter}`,ids.scopedRecruiter,"PATCH",{isActive:true,role:"talent",confirmRoleChange:true})).status,403);
  assert.equal((await api(`/admin/accounts/${ids.accessTarget}`,ids.c1,"PATCH",{isActive:true,role:"recruiter",confirmRoleChange:true})).status,403);
  assert.equal((await api(`/admin/accounts/${ids.accessTarget}`,ids.recruiter,"PATCH",{isActive:true,role:"recruiter"})).status,400);
  assert.equal((await api(`/admin/accounts/${ids.recruiter}`,ids.recruiter,"PATCH",{isActive:true,role:"recruiter",confirmRoleChange:true})).status,400);
  const granted = await api(`/admin/accounts/${ids.accessTarget}`,ids.recruiter,"PATCH",{isActive:true,role:"recruiter",confirmRoleChange:true});
  assert.equal(granted.status,200);
  assert.equal(granted.body.role,"recruiter");
  assert.equal((await api("/summary",ids.accessTarget)).status,200);
  const audited = await pool.query(`SELECT actor_user_id,target_user_id,from_role,to_role
    FROM jusoor_role_audit WHERE actor_user_id=$1 AND target_user_id=$2 ORDER BY id DESC LIMIT 1`,
  [ids.recruiter,ids.accessTarget]);
  assert.deepEqual(audited.rows[0],{actor_user_id:ids.recruiter,target_user_id:ids.accessTarget,from_role:"talent",to_role:"recruiter"});
  const revoked = await api(`/admin/accounts/${ids.accessTarget}`,ids.recruiter,"PATCH",{isActive:true,role:"talent",confirmRoleChange:true});
  assert.equal(revoked.status,200);
  assert.equal((await api("/account",ids.accessTarget)).body.role,"candidate");
  assert.equal((await api("/summary",ids.accessTarget)).status,403);
  assert.equal((await api("/admin/overview",ids.recruiter)).body.roleChanges.some((change: {targetUserId:string}) => change.targetUserId === ids.accessTarget),true);
});
test("additional admins can grant and revoke admin access without changing the protected owner", async () => {
  assert.equal((await api(`/admin/accounts/${ids.accessTarget}`,ids.additionalAdmin,"PATCH",{isActive:true,role:"admin",confirmRoleChange:true})).status,200);
  assert.equal((await api("/admin/overview",ids.accessTarget)).status,200);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM jusoor_admin_grants WHERE user_id=$1",[ids.accessTarget])).rows[0].n,1);
  const granted = await pool.query(`SELECT from_role,to_role FROM jusoor_role_audit
    WHERE actor_user_id=$1 AND target_user_id=$2 ORDER BY id DESC LIMIT 1`,[ids.additionalAdmin,ids.accessTarget]);
  assert.deepEqual(granted.rows[0],{from_role:"talent",to_role:"admin"});
  assert.equal((await api(`/admin/accounts/${ids.additionalAdmin}`,ids.additionalAdmin,"PATCH",{isActive:false})).status,400);
  assert.equal((await api(`/admin/accounts/${ids.recruiter}`,ids.additionalAdmin,"PATCH",{isActive:false})).status,400);
  assert.equal((await api(`/admin/accounts/${ids.scopedRecruiter}`,ids.additionalAdmin,"PATCH",{isActive:false})).status,403);
  assert.equal((await api(`/admin/accounts/${ids.scopedRecruiter}`,ids.additionalAdmin,"PATCH",{isActive:true,role:"talent",confirmRoleChange:true})).status,403);
  const revoked = await api(`/admin/accounts/${ids.accessTarget}`,ids.additionalAdmin,"PATCH",{isActive:true,role:"talent",confirmRoleChange:true});
  assert.equal(revoked.status,200);
  assert.equal((await api("/admin/overview",ids.accessTarget)).status,403);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM jusoor_admin_grants WHERE user_id=$1",[ids.accessTarget])).rows[0].n,0);
});
test("trusted bootstrap grants require one verified primary email and are audited", async () => {
  const verifiedUser: ClerkEmailUser = {
    id: ids.bootstrapTarget,
    primaryEmailAddressId: "primary",
    emailAddresses: [
      { id: "primary", emailAddress: "bootstrap@example.invalid", verification: { status: "verified" } },
      { id: "secondary", emailAddress: "other@example.invalid", verification: { status: "verified" } },
    ],
  };
  assert.equal(findVerifiedPrimaryEmailUser([verifiedUser],"BOOTSTRAP@example.invalid").id,ids.bootstrapTarget);
  assert.throws(() => findVerifiedPrimaryEmailUser([{
    ...verifiedUser,
    emailAddresses: [{ id: "primary", emailAddress: "bootstrap@example.invalid", verification: { status: "unverified" } }],
  }],"bootstrap@example.invalid"),/No user has this verified primary email/);
  const result = await grantAdminUser({userId:ids.bootstrapTarget,email:"bootstrap@example.invalid",operatorUserId:ids.recruiter});
  assert.deepEqual(result,{granted:true,protectedOwner:false});
  assert.equal((await api("/admin/overview",ids.bootstrapTarget)).status,200);
  const audit = await pool.query(`SELECT actor_user_id,from_role,to_role FROM jusoor_role_audit
    WHERE target_user_id=$1 ORDER BY id DESC LIMIT 1`,[ids.bootstrapTarget]);
  assert.deepEqual(audit.rows[0],{actor_user_id:ids.recruiter,from_role:"talent",to_role:"admin"});
});
test("role-change history paginates beyond 50 entries and stays owner-only", async () => {
  await pool.query(`INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role)
    SELECT $1,CASE WHEN n=55 THEN $3 ELSE $2 || '-' || n::text END,'talent','recruiter' FROM generate_series(1,55) n`,
  [ids.scopedRecruiter,`${prefix}-filtered-history`,ids.accessTarget]);
  await pool.query(`INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role)
    SELECT $1,$2 || '-' || n::text,'talent','recruiter' FROM generate_series(1,55) n`,
  [ids.recruiter,`${prefix}-history`]);
  await pool.query(`INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role,changed_at)
    VALUES ($1,$2,'talent','recruiter','2001-01-01T00:00:00.000Z')`,[ids.recruiter,ids.noEmail]);
  for (const who of [ids.legacyAdmin,ids.additionalAdmin,ids.scopedRecruiter,ids.c1]) {
    assert.equal((await api(`/admin/role-changes?staffUserId=${encodeURIComponent(ids.scopedRecruiter)}`,who)).status,403);
    assert.equal((await apiText(`/admin/role-changes/export?staffUserId=${encodeURIComponent(ids.scopedRecruiter)}`,who)).status,403);
    assert.equal((await apiText("/admin/role-changes/export",who)).status,403);
  }
  assert.equal((await api("/admin/role-changes?page=1&pageSize=51",ids.recruiter)).status,400);
  assert.equal((await api("/admin/role-changes?staffUserId=",ids.recruiter)).status,400);
  assert.equal((await apiText("/admin/role-changes/export?staffUserId=",ids.recruiter)).status,400);
  const first = await api("/admin/role-changes?page=1&pageSize=20",ids.recruiter);
  const second = await api("/admin/role-changes?page=2&pageSize=20",ids.recruiter);
  const third = await api("/admin/role-changes?page=3&pageSize=20",ids.recruiter);
  const filteredFirst = await api(`/admin/role-changes?staffUserId=${encodeURIComponent(ids.scopedRecruiter)}&page=1&pageSize=20`,ids.recruiter);
  const filteredLast = await api(`/admin/role-changes?staffUserId=${encodeURIComponent(ids.scopedRecruiter)}&page=99&pageSize=20`,ids.recruiter);
  assert.equal(first.status,200);
  assert.equal(first.body.pageSize,20);
  assert.equal(first.body.roleChanges.length,20);
  assert.equal(first.body.roleChanges[0].targetUserId,`${prefix}-history-55`);
  assert.equal(second.body.roleChanges.length,20);
  assert.equal(third.body.roleChanges.some((change: {targetUserId:string}) => change.targetUserId === `${prefix}-history-1`),true);
  assert.equal(first.body.totalPages,Math.ceil(first.body.total / 20));
  assert.equal(filteredFirst.status,200);
  assert.equal(filteredFirst.body.total,55);
  assert.equal(filteredFirst.body.totalPages,3);
  assert.equal(filteredFirst.body.roleChanges.length,20);
  assert(filteredFirst.body.roleChanges.every((change: {actorUserId:string}) => change.actorUserId === ids.scopedRecruiter));
  await pool.query("UPDATE jusoor_users SET email=$1 WHERE clerk_user_id=$2", ['scope,"owner"@example.invalid',ids.scopedRecruiter]);
  await pool.query("UPDATE jusoor_users SET email=$1 WHERE clerk_user_id=$2", ['changed-member@example.invalid',ids.accessTarget]);
  const exportResult = await apiText(`/admin/role-changes/export?staffUserId=${encodeURIComponent(ids.scopedRecruiter)}`,ids.recruiter);
  assert.equal(exportResult.status,200);
  assert.match(exportResult.headers.get("content-type") ?? "",/text\/csv; charset=utf-8/i);
  assert.match(exportResult.headers.get("content-disposition") ?? "",/attachment; filename="jusoor-role-change-history\.csv"/i);
  const csvLines = exportResult.body.replace(/^\uFEFF/,"").trimEnd().split("\r\n");
  assert.equal(csvLines.length,56);
  assert.equal(csvLines[0],'"Actor User ID","Actor Email","Target User ID","Target Email","Previous Role","New Role","Changed At (UTC)"');
  assert(csvLines[1].includes('"scope,""owner""@example.invalid"'));
  assert(csvLines[1].includes(`"${ids.scopedRecruiter}"`));
  assert(csvLines[1].includes(`"${ids.accessTarget}"`));
  assert(csvLines[1].includes('"changed-member@example.invalid"'));
  assert(csvLines[1].includes('"talent","recruiter"'));
  assert.match(csvLines[1],/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
  await pool.query("UPDATE jusoor_users SET email=NULL WHERE clerk_user_id=$1",[ids.recruiter]);
  const beforeUnfilteredExport = await pool.query("SELECT count(*)::int AS total FROM jusoor_role_audit");
  const unfilteredExport = await apiText("/admin/role-changes/export",ids.recruiter);
  assert.equal(unfilteredExport.status,200);
  const allCsvLines = unfilteredExport.body.replace(/^\uFEFF/,"").trimEnd().split("\r\n");
  assert.equal(allCsvLines.length,beforeUnfilteredExport.rows[0].total + 1);
  assert.equal(allCsvLines[0],csvLines[0]);
  const generatedTargets = allCsvLines
    .filter((line) => line.includes(`"${prefix}-history-`))
    .map((line) => line.match(/,"([^"]+-history-\d+)",/)?.[1]);
  assert.deepEqual(generatedTargets,Array.from({length:55},(_,index)=>`${prefix}-history-${55-index}`));
  assert.equal(allCsvLines.at(-1),`"${ids.recruiter}","","${ids.noEmail}","","talent","recruiter","2001-01-01T00:00:00.000Z"`);
  assert.equal(filteredLast.body.page,3);
  assert.equal(filteredLast.body.roleChanges.length,15);
  const cleared = await api("/admin/role-changes?page=1&pageSize=20",ids.recruiter);
  assert.equal(cleared.body.total,first.body.total);
  assert(cleared.body.total > filteredFirst.body.total);
  assert.equal(first.body.roleChanges.some((change: {targetUserId:string}) => second.body.roleChanges.some((next: {targetUserId:string}) => next.targetUserId === change.targetUserId)),false);
});
test("candidates can withdraw owned applications and owners can delete their own records", async () => {
  assert.equal((await api(`/applications/${a1}`,ids.c1,"DELETE")).status, 204);
  assert(!(await api("/applications",ids.e1)).body.some((a: {id:number}) => a.id === a1));
  assert.equal((await api(`/talents/${t1}`,ids.c1,"DELETE")).status, 204);
  assert.equal((await api(`/jobs/${j1}`,ids.e1,"DELETE")).status, 204);
});
test("trusted admins can manage recruiter access when no protected owner is configured", async () => {
  const previousOwnerId = process.env.JUSOOR_OWNER_USER_ID;
  delete process.env.JUSOOR_OWNER_USER_ID;
  try {
    const overview = await api("/admin/overview",ids.additionalAdmin);
    assert.equal(overview.status,200);
    assert.equal(overview.body.hasConfiguredOwner,false);
    assert.equal(overview.body.canManageRecruiters,true);
    assert.equal((await api("/admin/role-changes?page=1&pageSize=20",ids.additionalAdmin)).status,200);
    assert.equal((await api(`/admin/accounts/${ids.accessTarget}`,ids.additionalAdmin,"PATCH",{
      isActive:true,role:"recruiter",confirmRoleChange:true,
    })).status,200);
    assert.equal((await api("/summary",ids.accessTarget)).status,200);
    assert.equal((await api(`/admin/accounts/${ids.accessTarget}`,ids.additionalAdmin,"PATCH",{
      isActive:true,role:"talent",confirmRoleChange:true,
    })).status,200);
    assert.equal((await api("/summary",ids.accessTarget)).status,403);
  } finally {
    if (previousOwnerId === undefined) delete process.env.JUSOOR_OWNER_USER_ID;
    else process.env.JUSOOR_OWNER_USER_ID = previousOwnerId;
  }
});

test("candidate deactivation waits for admin approval, then hides profiles from employers without deleting records", async () => {
  const profile = await api("/talents", ids.c1, "POST", { ...talent, name: "Deactivation fixture" });
  assert.equal(profile.status, 201);
  createdTalents.push(profile.body.id);
  assert.equal((await decideApproval("talents", profile.body.id)).status, 200);

  const opening = await api("/jobs", ids.e1, "POST", { ...job, title: "Deactivation visibility fixture" });
  assert.equal(opening.status, 201);
  createdJobs.push(opening.body.id);
  assert.equal((await decideApproval("jobs", opening.body.id)).status, 200);

  const application = await api("/applications", ids.c1, "POST", {
    talentId: profile.body.id, jobId: opening.body.id, notes: "Preserved application fixture",
  });
  assert.equal(application.status, 201);
  createdApplications.push(application.body.id);
  assert.equal((await decideApproval("applications", application.body.id)).status, 200);

  assert.equal((await api(`/talents/${profile.body.id}/deactivation-request`, ids.c2, "POST")).status, 404);
  const request = await api(`/talents/${profile.body.id}/deactivation-request`, ids.c1, "POST");
  assert.equal(request.status, 201);
  assert.equal(request.body.deactivationStatus, "pending");
  assert.equal((await api(`/talents/${profile.body.id}/deactivation-request`, ids.c1, "POST")).status, 409);
  assert((await api("/talents", ids.e1)).body.some((entry: { id: number }) => entry.id === profile.body.id));
  assert((await api("/applications", ids.e1)).body.some((entry: { id: number }) => entry.id === application.body.id));
  const queue = await api("/admin/approvals", ids.recruiter);
  assert(queue.body.deactivationRequests.some((entry: { id: number }) => entry.id === profile.body.id));

  assert.equal((await decideApproval("deactivations", profile.body.id, "rejected")).status, 200);
  assert.equal((await api("/talents", ids.c1)).body.find((entry: { id: number }) => entry.id === profile.body.id).deactivationStatus, "rejected");
  assert((await api("/talents", ids.e1)).body.some((entry: { id: number }) => entry.id === profile.body.id));

  assert.equal((await api(`/talents/${profile.body.id}/deactivation-request`, ids.c1, "POST")).status, 201);
  assert.equal((await decideApproval("deactivations", profile.body.id, "approved")).status, 200);
  assert.equal((await api("/talents", ids.c1)).body.find((entry: { id: number }) => entry.id === profile.body.id).deactivationStatus, "deactivated");
  assert.equal((await api("/talents", ids.e1)).body.some((entry: { id: number }) => entry.id === profile.body.id), false);
  assert.equal((await api("/applications", ids.e1)).body.some((entry: { id: number }) => entry.id === application.body.id), false);
  assert((await api("/applications", ids.c1)).body.some((entry: { id: number }) => entry.id === application.body.id));
  assert.equal((await api("/applications", ids.c1, "POST", {
    talentId: profile.body.id, jobId: opening.body.id, notes: "Should be blocked",
  })).status, 409);
  assert((await api("/talents", ids.recruiter)).body.some((entry: { id: number }) => entry.id === profile.body.id));
});
