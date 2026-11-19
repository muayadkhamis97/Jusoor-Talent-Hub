import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const usersTable = pgTable("jusoor_users", {
  clerkUserId: text("clerk_user_id").primaryKey(),
  role: text("role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
