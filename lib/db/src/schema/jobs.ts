import { pgTable, serial, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { accountsTable } from "./accounts";
export const jobsTable = pgTable("jusoor_jobs", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").references(() => accountsTable.userId),
  isExample: boolean("is_example").notNull().default(false),
  title: text("title").notNull(),
  company: text("company").notNull(),
  location: text("location").notNull(),
  type: text("type").notNull(),
  category: text("category").notNull(),
  salary: text("salary").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull(),
  approvalStatus: text("approval_status").notNull().default("approved"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
