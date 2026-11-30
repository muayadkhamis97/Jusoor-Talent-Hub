import { pgTable, serial, text, integer, timestamp, unique, boolean } from "drizzle-orm/pg-core";
import { talentsTable } from "./talents";
import { jobsTable } from "./jobs";
export const applicationsTable = pgTable("jusoor_applications", {
  id: serial("id").primaryKey(),
  talentId: integer("talent_id").notNull().references(() => talentsTable.id, { onDelete: "cascade" }),
  jobId: integer("job_id").notNull().references(() => jobsTable.id, { onDelete: "cascade" }),
  stage: text("stage").notNull().default("Applied"),
  approvalStatus: text("approval_status").notNull().default("pending"),
  notes: text("notes").notNull().default(""),
  coverNote: text("cover_note").notNull().default(""),
  isExample: boolean("is_example").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [unique().on(t.talentId, t.jobId)]);
