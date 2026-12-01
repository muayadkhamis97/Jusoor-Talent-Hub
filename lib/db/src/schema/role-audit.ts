import { bigserial, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const roleAuditTable = pgTable("jusoor_role_audit", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  actorUserId: text("actor_user_id").notNull(),
  targetUserId: text("target_user_id").notNull(),
  fromRole: text("from_role").notNull(),
  toRole: text("to_role").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("jusoor_role_audit_changed_at_idx").on(table.changedAt.desc(), table.id.desc()),
]);

export type RoleAudit = typeof roleAuditTable.$inferSelect;
