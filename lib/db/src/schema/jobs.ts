import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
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
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
