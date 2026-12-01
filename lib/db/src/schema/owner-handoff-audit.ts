import { sql } from "drizzle-orm";
import {
  bigserial, check, index, pgTable, text, timestamp, uniqueIndex,
} from "drizzle-orm/pg-core";

export const ownerHandoffAuditTable = pgTable("jusoor_owner_handoff_audit", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  fromOwnerUserId: text("from_owner_user_id").notNull(),
  toOwnerUserId: text("to_owner_user_id").notNull(),
  status: text("status").notNull(),
  preparedBy: text("prepared_by").notNull(),
  reason: text("reason").notNull(),
  preparedAt: timestamp("prepared_at", { withTimezone: true }).notNull().defaultNow(),
  completedBy: text("completed_by"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  cancelledBy: text("cancelled_by"),
  cancellationReason: text("cancellation_reason"),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
}, (table) => [
  check("jusoor_owner_handoff_audit_status_check", sql`${table.status} IN ('prepared','completed','cancelled')`),
  check("jusoor_owner_handoff_audit_check", sql`${table.fromOwnerUserId} <> ${table.toOwnerUserId}`),
  check("jusoor_owner_handoff_audit_check1", sql`(
    (${table.status} = 'prepared' AND ${table.completedBy} IS NULL AND ${table.completedAt} IS NULL AND ${table.cancelledBy} IS NULL AND ${table.cancelledAt} IS NULL)
    OR (${table.status} = 'completed' AND ${table.completedBy} IS NOT NULL AND ${table.completedAt} IS NOT NULL AND ${table.cancelledBy} IS NULL AND ${table.cancelledAt} IS NULL)
    OR (${table.status} = 'cancelled' AND ${table.completedBy} IS NULL AND ${table.completedAt} IS NULL AND ${table.cancelledBy} IS NOT NULL AND ${table.cancelledAt} IS NOT NULL)
  )`),
  uniqueIndex("jusoor_owner_handoff_one_prepared_idx").on(table.status).where(sql`${table.status} = 'prepared'`),
  index("jusoor_owner_handoff_audit_created_idx").on(table.preparedAt.desc(), table.id.desc()),
]);

export type OwnerHandoffAudit = typeof ownerHandoffAuditTable.$inferSelect;
