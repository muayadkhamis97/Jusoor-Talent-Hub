import { pgTable, serial, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
export const jobsTable = pgTable("jusoor_jobs", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  company: text("company").notNull(),
  location: text("location").notNull(),
  type: text("type").notNull(),
  category: text("category").notNull(),
  salary: text("salary").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull(),
  ownerId: text("owner_id").references(() => usersTable.clerkUserId, { onDelete: "cascade" }),
  isExample: boolean("is_example").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
