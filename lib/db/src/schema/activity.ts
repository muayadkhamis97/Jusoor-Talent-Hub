import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
export const activityTable = pgTable("jusoor_activity", {
  id: serial("id").primaryKey(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
