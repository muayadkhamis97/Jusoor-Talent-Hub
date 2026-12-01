import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { pool } from "@workspace/db";
import { migrateAccounts } from "../src/lib/migrate-accounts";

const baselineUrl = new URL("../../../lib/db/migrations/0000_recruitment_baseline.sql", import.meta.url);
const connect = () => pool.connect();
type DbClient = Awaited<ReturnType<typeof connect>>;
after(async () => { await pool.end(); });

async function isolatedSchema(run: (schema: string, client: DbClient) => Promise<void>) {
  const schema = `migration_${randomUUID().replaceAll("-", "")}`;
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await run(schema, client);
  } finally {
    await client.query("ROLLBACK");
    await client.query("RESET search_path");
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
  }
}

async function insertLegacyRows(client: DbClient) {
  const t = (await client.query(`INSERT INTO jusoor_talents(name,role,location,category,skills,experience,bio,availability)
    VALUES ('Legacy fixture','Engineer','Remote','Engineering',ARRAY['Testing'],2,'Legacy bio','Available') RETURNING *`)).rows[0];
  const j = (await client.query(`INSERT INTO jusoor_jobs(title,company,location,type,category,salary,description,status)
    VALUES ('Legacy opening','Fixture company','Remote','Full-time','Engineering','','Legacy description','Open') RETURNING *`)).rows[0];
  const a = (await client.query("INSERT INTO jusoor_applications(talent_id,job_id,notes) VALUES ($1,$2,'Private legacy notes') RETURNING *", [t.id,j.id])).rows[0];
  await client.query("INSERT INTO jusoor_activity(message) VALUES ('Legacy fixture activity')");
  return { t, j, a };
}

test("fresh database schema initializes repeatedly with defaults, constraints and cascades", async () => {
  await isolatedSchema(async (_schema, client) => {
    await migrateAccounts(undefined, client);
    await migrateAccounts(undefined, client);
    assert.equal((await client.query("SELECT to_regclass('jusoor_owner_handoff_audit') AS name")).rows[0].name, "jusoor_owner_handoff_audit");
    assert.equal((await client.query("SELECT to_regclass('jusoor_media_uploads') AS name")).rows[0].name, "jusoor_media_uploads");
    assert.equal((await client.query("SELECT to_regclass('jusoor_employer_profiles') AS name")).rows[0].name, "jusoor_employer_profiles");
    const talentColumns = (await client.query("SELECT column_name FROM information_schema.columns WHERE table_name='jusoor_talents'")).rows.map((row: { column_name: string }) => row.column_name);
    for (const column of ["cv_path","cv_name","cv_size","cv_content_type","photo_path","photo_name","photo_size","photo_content_type"]) assert(talentColumns.includes(column));
    await client.query(`INSERT INTO jusoor_role_audit(actor_user_id,target_user_id,from_role,to_role)
      VALUES ('owner-fixture','member-fixture','talent','recruiter')`);
    await client.query(`INSERT INTO jusoor_owner_handoff_audit
      (from_owner_user_id,to_owner_user_id,status,prepared_by,reason)
      VALUES ('old-owner','new-owner','prepared','operator-fixture','Planned agency operator transition')`);
    await migrateAccounts(undefined, client);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM jusoor_role_audit")).rows[0].n,1);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM jusoor_owner_handoff_audit")).rows[0].n,1);
    await assert.rejects(client.query(`INSERT INTO jusoor_owner_handoff_audit
      (from_owner_user_id,to_owner_user_id,status,prepared_by,reason)
      VALUES ('another-old','another-new','prepared','operator-fixture','A second prepared transition')`), {code:"23505"});
    const { t,j,a } = await insertLegacyRows(client);
    assert(t.created_at instanceof Date);
    assert(j.created_at instanceof Date);
    assert.equal(t.owner_id,null);
    assert.equal(j.owner_id,null);
    assert.equal(a.stage,"Applied");
    assert.equal(a.cover_note,"");
    await assert.rejects(client.query("INSERT INTO jusoor_applications(talent_id,job_id) VALUES ($1,$2)",[t.id,j.id]), {code:"23505"});
    await assert.rejects(client.query("INSERT INTO jusoor_applications(talent_id,job_id) VALUES (-1,$1)",[j.id]), {code:"23503"});
    await assert.rejects(client.query("INSERT INTO jusoor_accounts(user_id,role) VALUES ('fixture','superuser')"), {code:"23514"});
    await client.query("DELETE FROM jusoor_talents WHERE id=$1",[t.id]);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM jusoor_applications")).rows[0].n,0);
    const again = await insertLegacyRows(client);
    await client.query("DELETE FROM jusoor_jobs WHERE id=$1",[again.j.id]);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM jusoor_applications")).rows[0].n,0);
  });
});

test("legacy records and existing ownership survive repeated migration runs", async () => {
  await isolatedSchema(async (_schema, client) => {
    await client.query(await readFile(baselineUrl,"utf8"));
    const { t,j,a } = await insertLegacyRows(client);
    await migrateAccounts(undefined, client);
    assert.equal((await client.query("SELECT notes FROM jusoor_applications WHERE id=$1",[a.id])).rows[0].notes, "Private legacy notes");
    assert.equal((await client.query("SELECT owner_id FROM jusoor_talents WHERE id=$1",[t.id])).rows[0].owner_id,null);
    await client.query("INSERT INTO jusoor_accounts(user_id,role) VALUES ('fixture-candidate','candidate'),('fixture-employer','employer')");
    await client.query("UPDATE jusoor_talents SET owner_id='fixture-candidate' WHERE id=$1",[t.id]);
    await client.query("UPDATE jusoor_jobs SET owner_id='fixture-employer' WHERE id=$1",[j.id]);
    await client.query("UPDATE jusoor_talents SET cv_name='retained-resume.pdf',photo_name='retained-photo.png' WHERE id=$1",[t.id]);
    await client.query(`INSERT INTO jusoor_employer_profiles(owner_id,logo_path,logo_name,logo_size,logo_content_type)
      VALUES ('fixture-employer','/objects/jusoor-media/employer-logo/fixture','retained-logo.png',2048,'image/png')`);
    await client.query("UPDATE jusoor_applications SET cover_note='Candidate submission' WHERE id=$1",[a.id]);
    await migrateAccounts(undefined, client);
    assert.equal((await client.query("SELECT owner_id,bio FROM jusoor_talents WHERE id=$1",[t.id])).rows[0].owner_id, "fixture-candidate");
    assert.equal((await client.query("SELECT owner_id FROM jusoor_jobs WHERE id=$1",[j.id])).rows[0].owner_id, "fixture-employer");
    assert.deepEqual((await client.query("SELECT cv_name,photo_name FROM jusoor_talents WHERE id=$1",[t.id])).rows[0], {cv_name:"retained-resume.pdf",photo_name:"retained-photo.png"});
    assert.equal((await client.query("SELECT logo_name FROM jusoor_employer_profiles WHERE owner_id='fixture-employer'")).rows[0].logo_name, "retained-logo.png");
    assert.deepEqual((await client.query("SELECT notes,cover_note FROM jusoor_applications WHERE id=$1",[a.id])).rows[0], {notes:"Private legacy notes",cover_note:"Candidate submission"});
    assert.equal((await client.query("SELECT count(*)::int AS n FROM jusoor_activity")).rows[0].n,1);
  });
});

test("earlier verified accounts retain ownership, invitations, roles and disabled access", async () => {
  await isolatedSchema(async (_schema, client) => {
    await client.query(await readFile(baselineUrl,"utf8"));
    const { t,j,a } = await insertLegacyRows(client);
    await client.query(`CREATE TABLE jusoor_users(
      clerk_user_id text PRIMARY KEY,role text NOT NULL,email text,
      is_active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now());
      INSERT INTO jusoor_users(clerk_user_id,role,is_active) VALUES
        ('old-admin','admin',true),('old-recruiter','recruiter',true),
        ('old-talent','talent',true),('old-employer','employer',false);
      ALTER TABLE jusoor_talents ADD COLUMN owner_id text REFERENCES jusoor_users(clerk_user_id) ON DELETE CASCADE;
      ALTER TABLE jusoor_jobs ADD COLUMN owner_id text REFERENCES jusoor_users(clerk_user_id) ON DELETE CASCADE;
      CREATE TABLE jusoor_accounts(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('candidate','employer','recruiter')),
        created_at timestamptz NOT NULL DEFAULT now());
      INSERT INTO jusoor_accounts(user_id,role) VALUES ('old-employer','recruiter'),('account-only','candidate');`);
    await client.query("UPDATE jusoor_talents SET owner_id='old-talent' WHERE id=$1",[t.id]);
    await client.query("UPDATE jusoor_jobs SET owner_id='old-employer' WHERE id=$1",[j.id]);
    await migrateAccounts(undefined,client);
    await client.query(`INSERT INTO jusoor_invitations(email,role,clerk_invitation_id,invited_by)
      VALUES ('fixture@example.invalid','recruiter','fake-invitation','old-admin')`);
    await migrateAccounts(undefined,client);
    assert.equal((await client.query("SELECT role FROM jusoor_accounts WHERE user_id='old-admin'")).rows[0].role,"admin");
    assert.equal((await client.query("SELECT role FROM jusoor_accounts WHERE user_id='old-talent'")).rows[0].role,"candidate");
    assert.equal((await client.query("SELECT role FROM jusoor_accounts WHERE user_id='old-employer'")).rows[0].role,"employer");
    assert.equal((await client.query("SELECT is_active FROM jusoor_users WHERE clerk_user_id='old-employer'")).rows[0].is_active,false);
    assert.equal((await client.query("SELECT role FROM jusoor_users WHERE clerk_user_id='account-only'")).rows[0].role,"talent");
    assert.equal((await client.query("SELECT owner_id FROM jusoor_talents WHERE id=$1",[t.id])).rows[0].owner_id,"old-talent");
    assert.equal((await client.query("SELECT owner_id FROM jusoor_jobs WHERE id=$1",[j.id])).rows[0].owner_id,"old-employer");
    assert.equal((await client.query("SELECT notes FROM jusoor_applications WHERE id=$1",[a.id])).rows[0].notes,"Private legacy notes");
    assert.equal((await client.query("SELECT status FROM jusoor_invitations")).rows[0].status,"pending");
    await client.query("INSERT INTO jusoor_users(clerk_user_id,role) VALUES ('new-owner','talent')");
    await client.query("UPDATE jusoor_talents SET owner_id='new-owner' WHERE id=$1",[t.id]);
    await client.query("UPDATE jusoor_users SET role='employer',is_active=false WHERE clerk_user_id='new-owner'");
    assert.equal((await client.query("SELECT role FROM jusoor_accounts WHERE user_id='new-owner'")).rows[0].role,"employer");
    await migrateAccounts(undefined,client);
    assert.equal((await client.query("SELECT is_active FROM jusoor_users WHERE clerk_user_id='new-owner'")).rows[0].is_active,false);
  });
});

async function startup(schema: string, client: DbClient) {
  const listener = createServer();
  listener.listen(0,"127.0.0.1");
  await once(listener,"listening");
  const address = listener.address();
  assert(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>((resolve) => listener.close(() => resolve()));
  const child = spawn(process.execPath,["--enable-source-maps","dist/index.mjs"], {
    cwd: new URL("../",import.meta.url),
    env: {...process.env,PORT:String(port),PGOPTIONS:`-c search_path=${schema}`},
    stdio:["ignore","pipe","pipe"],
  });
  let output = "";
  child.stdout.on("data",(chunk) => { output += String(chunk); });
  child.stderr.on("data",(chunk) => { output += String(chunk); });
  try {
    const ready = await Promise.race([
      new Promise<void>((resolve, reject) => {
        child.stdout.on("data",() => { if (output.includes("Server listening")) resolve(); });
        child.once("exit",(code) => reject(new Error(`Server exited before listening (${code})`)));
      }),
      new Promise<never>((_resolve,reject) => { const timer = setTimeout(() => reject(new Error("Server startup timed out")),15000); timer.unref(); }),
    ]);
    void ready;
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/healthz`)).status,200);
    // Model the schema diff applied by Publish, independently of the legacy
    // account initialization scripts. Do not add production startup-time DDL.
    await client.query(`
      ALTER TABLE jusoor_talents ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'pending';
      ALTER TABLE jusoor_jobs ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved';
      ALTER TABLE jusoor_applications ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'pending';
    `);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/jobs`)).status,200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/applications`)).status,401);
  } finally {
    child.kill("SIGTERM");
    if (child.exitCode === null && child.signalCode === null) await once(child,"exit");
  }
}

test("real server starts on empty and legacy schemas and can restart safely", async () => {
  await isolatedSchema(async (schema,client) => {
    await startup(schema,client);
    await startup(schema,client);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM jusoor_accounts")).rows[0].n,0);
  });
  await isolatedSchema(async (schema,client) => {
    await client.query(await readFile(baselineUrl,"utf8"));
    const { a } = await insertLegacyRows(client);
    await startup(schema,client);
    await startup(schema,client);
    assert.equal((await client.query("SELECT notes FROM jusoor_applications WHERE id=$1",[a.id])).rows[0].notes, "Private legacy notes");
  });
});
