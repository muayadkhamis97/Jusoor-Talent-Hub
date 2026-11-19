import { pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";

export const invitationsTable = pgTable("jusoor_invitations", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  role: text("role").notNull(),
  clerkInvitationId: text("clerk_invitation_id").notNull(),
  status: text("status").notNull().default("pending"),
  invitedBy: text("invited_by").notNull().references(() => usersTable.clerkUserId, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("jusoor_invitations_pending_email").on(table.email).where(sql`${table.status} = 'pending'`),
]);
