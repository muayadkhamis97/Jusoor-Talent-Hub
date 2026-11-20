import { pool } from "@workspace/db";
import { isConfiguredOwner } from "./jusoor-access";

type HandoffRow = {
  id: string;
  from_owner_user_id: string;
  to_owner_user_id: string;
};

function requireText(value: string, label: string, minLength = 2): string {
  const normalized = value.trim();
  if (normalized.length < minLength) throw new Error(`${label} is required.`);
  return normalized;
}

export async function prepareOwnerHandoff(input: {
  newOwnerUserId: string;
  confirmedNewOwnerUserId: string;
  operatorId: string;
  reason: string;
}): Promise<string> {
  const currentOwnerId = process.env.JUSOOR_OWNER_USER_ID?.trim();
  if (!currentOwnerId) throw new Error("JUSOOR_OWNER_USER_ID must identify the current owner before preparing a handoff.");

  const newOwnerId = requireText(input.newOwnerUserId, "The new owner's Clerk user ID");
  if (newOwnerId !== input.confirmedNewOwnerUserId.trim()) {
    throw new Error("The confirmation must exactly match the new owner's Clerk user ID.");
  }
  if (newOwnerId === currentOwnerId) throw new Error("The new owner must be different from the current owner.");
  const operatorId = requireText(input.operatorId, "The trusted operator ID");
  const reason = requireText(input.reason, "A handoff reason", 12);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('jusoor_owner_handoff'))");
    const target = await client.query(
      "SELECT role,is_active FROM jusoor_users WHERE clerk_user_id=$1 FOR UPDATE",
      [newOwnerId],
    );
    if (!target.rows[0] || target.rows[0].role !== "recruiter" || target.rows[0].is_active !== true) {
      throw new Error("The new owner must be an existing, active recruiter account in this environment.");
    }
    const inserted = await client.query(
      `INSERT INTO jusoor_owner_handoff_audit
        (from_owner_user_id,to_owner_user_id,status,prepared_by,reason)
       VALUES ($1,$2,'prepared',$3,$4) RETURNING id`,
      [currentOwnerId,newOwnerId,operatorId,reason],
    );
    await client.query("COMMIT");
    return String(inserted.rows[0].id);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function completeOwnerHandoff(handoffId: string, operatorIdInput: string): Promise<void> {
  const id = requireText(handoffId, "The handoff ID", 1);
  const operatorId = requireText(operatorIdInput, "The trusted operator ID");
  const configuredOwnerId = process.env.JUSOOR_OWNER_USER_ID?.trim();
  if (!configuredOwnerId) throw new Error("JUSOOR_OWNER_USER_ID must be set to the new owner before completing a handoff.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT id,from_owner_user_id,to_owner_user_id FROM jusoor_owner_handoff_audit WHERE id=$1 AND status='prepared' FOR UPDATE",
      [id],
    );
    const handoff = result.rows[0] as HandoffRow | undefined;
    if (!handoff) throw new Error("No prepared owner handoff exists with that ID.");
    if (configuredOwnerId !== handoff.to_owner_user_id) {
      throw new Error("The configured owner does not match the prepared handoff. Complete the secret change and API restart first.");
    }
    if (isConfiguredOwner(handoff.from_owner_user_id)) {
      throw new Error("The previous owner is still configured; the owner change has not taken effect.");
    }
    await client.query(
      `UPDATE jusoor_owner_handoff_audit
       SET status='completed',completed_by=$2,completed_at=now()
       WHERE id=$1`,
      [id,operatorId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function cancelOwnerHandoff(
  handoffId: string,
  operatorIdInput: string,
  reasonInput: string,
): Promise<void> {
  const id = requireText(handoffId, "The handoff ID", 1);
  const operatorId = requireText(operatorIdInput, "The trusted operator ID");
  const reason = requireText(reasonInput, "A cancellation reason", 12);
  const configuredOwnerId = process.env.JUSOOR_OWNER_USER_ID?.trim();
  if (!configuredOwnerId) throw new Error("JUSOOR_OWNER_USER_ID must identify the current owner before cancelling a handoff.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT id,from_owner_user_id,to_owner_user_id FROM jusoor_owner_handoff_audit WHERE id=$1 AND status='prepared' FOR UPDATE",
      [id],
    );
    const handoff = result.rows[0] as HandoffRow | undefined;
    if (!handoff) throw new Error("No prepared owner handoff exists with that ID.");
    if (configuredOwnerId !== handoff.from_owner_user_id) {
      throw new Error("The current environment no longer uses the previous owner. Complete the handoff instead of cancelling it.");
    }
    await client.query(
      `UPDATE jusoor_owner_handoff_audit
       SET status='cancelled',cancelled_by=$2,cancellation_reason=$3,cancelled_at=now()
       WHERE id=$1`,
      [id,operatorId,reason],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
