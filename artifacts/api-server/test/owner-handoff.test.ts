import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import { cancelOwnerHandoff, completeOwnerHandoff, prepareOwnerHandoff } from "../src/lib/owner-handoff";
import { migrateAccounts } from "../src/lib/migrate-accounts";
import { isConfiguredOwner } from "../src/lib/jusoor-access";
import { createJusoorRouter } from "../src/routes/jusoor";

const prefix = `owner-handoff-${randomUUID()}`;
const previousOwner = `${prefix}-previous`;
const nextOwner = `${prefix}-next`;
const ordinaryAccount = `${prefix}-ordinary`;
const originalOwnerId = process.env.JUSOOR_OWNER_USER_ID;

after(async () => {
  await pool.query("DELETE FROM jusoor_owner_handoff_audit WHERE from_owner_user_id=ANY($1::text[]) OR to_owner_user_id=ANY($1::text[])", [[previousOwner,nextOwner]]);
  await pool.query("DELETE FROM jusoor_users WHERE clerk_user_id=ANY($1::text[])", [[previousOwner,nextOwner,ordinaryAccount]]);
  if (originalOwnerId === undefined) delete process.env.JUSOOR_OWNER_USER_ID;
  else process.env.JUSOOR_OWNER_USER_ID = originalOwnerId;
  await pool.end();
});

test("operator handoff requires a prepared, confirmed, active recruiter and removes old owner status", async () => {
  await migrateAccounts();
  await pool.query(`INSERT INTO jusoor_users(clerk_user_id,role) VALUES
    ($1,'recruiter'),($2,'recruiter'),($3,'talent')`, [previousOwner,nextOwner,ordinaryAccount]);
  process.env.JUSOOR_OWNER_USER_ID = previousOwner;

  await assert.rejects(
    prepareOwnerHandoff({
      newOwnerUserId: nextOwner, confirmedNewOwnerUserId: ordinaryAccount,
      operatorId: "operator-fixture", reason: "Transfer operations to a new lead",
    }),
    /confirmation must exactly match/,
  );
  await assert.rejects(
    prepareOwnerHandoff({
      newOwnerUserId: ordinaryAccount, confirmedNewOwnerUserId: ordinaryAccount,
      operatorId: "operator-fixture", reason: "Transfer operations to a new lead",
    }),
    /active recruiter account/,
  );

  const cancelledId = await prepareOwnerHandoff({
    newOwnerUserId: nextOwner, confirmedNewOwnerUserId: nextOwner,
    operatorId: "operator-fixture", reason: "Transfer operations to a new lead",
  });
  await cancelOwnerHandoff(cancelledId, "operator-fixture", "The planned transfer was postponed");
  const cancelled = await pool.query("SELECT status,cancelled_by,cancellation_reason FROM jusoor_owner_handoff_audit WHERE id=$1", [cancelledId]);
  assert.deepEqual(cancelled.rows[0], {
    status: "cancelled",
    cancelled_by: "operator-fixture",
    cancellation_reason: "The planned transfer was postponed",
  });

  const handoffId = await prepareOwnerHandoff({
    newOwnerUserId: nextOwner, confirmedNewOwnerUserId: nextOwner,
    operatorId: "operator-fixture", reason: "Transfer operations to a new lead",
  });
  await assert.rejects(
    prepareOwnerHandoff({
      newOwnerUserId: nextOwner, confirmedNewOwnerUserId: nextOwner,
      operatorId: "operator-fixture", reason: "Transfer operations to a new lead",
    }),
    /duplicate key|unique/i,
  );
  await assert.rejects(completeOwnerHandoff(handoffId, "operator-fixture"), /does not match the prepared handoff/);
  assert(isConfiguredOwner(previousOwner));

  process.env.JUSOOR_OWNER_USER_ID = nextOwner;
  await completeOwnerHandoff(handoffId, "operator-fixture");
  assert.equal(isConfiguredOwner(previousOwner), false);
  assert.equal(isConfiguredOwner(nextOwner), true);
  const audit = await pool.query(
    "SELECT from_owner_user_id,to_owner_user_id,status,prepared_by,completed_by,reason FROM jusoor_owner_handoff_audit WHERE id=$1",
    [handoffId],
  );
  assert.deepEqual(audit.rows[0], {
    from_owner_user_id: previousOwner,
    to_owner_user_id: nextOwner,
    status: "completed",
    prepared_by: "operator-fixture",
    completed_by: "operator-fixture",
    reason: "Transfer operations to a new lead",
  });

  const app = express();
  app.use(createJusoorRouter((req) => req.get("x-test-identity") ?? null, async (userId) => `${userId}@example.invalid`));
  const server: Server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  try {
    const address = server.address();
    assert(address && typeof address !== "string");
    const oldOwnerResponse = await fetch(`http://127.0.0.1:${address.port}/admin/overview`, {
      headers: { "x-test-identity": previousOwner },
    });
    const newOwnerResponse = await fetch(`http://127.0.0.1:${address.port}/admin/overview`, {
      headers: { "x-test-identity": nextOwner },
    });
    assert.equal(oldOwnerResponse.status, 403);
    assert.equal(newOwnerResponse.status, 200);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
