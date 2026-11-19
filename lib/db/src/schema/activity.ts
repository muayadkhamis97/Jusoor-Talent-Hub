import { pgTable, serial, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
export const activityTable = pgTable("jusoor_activity", {
  id: serial("id").primaryKey(),
  message: text("message").notNull(),
  ownerId: text("owner_id").references(() => usersTable.clerkUserId, { onDelete: "cascade" }),
  isExample: boolean("is_example").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
