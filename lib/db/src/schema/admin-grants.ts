import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const adminGrantsTable = pgTable("jusoor_admin_grants", {
  userId: text("user_id").primaryKey().references(() => usersTable.clerkUserId, { onDelete: "cascade" }),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AdminGrant = typeof adminGrantsTable.$inferSelect;
