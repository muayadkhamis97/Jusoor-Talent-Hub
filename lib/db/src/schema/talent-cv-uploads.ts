import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { talentsTable } from "./talents";

export const talentCvUploadsTable = pgTable("jusoor_cv_uploads", {
  id: serial("id").primaryKey(),
  talentId: integer("talent_id").notNull().references(() => talentsTable.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").notNull(),
  objectPath: text("object_path").notNull().unique(),
  fileName: text("file_name").notNull(),
  fileSize: integer("file_size").notNull(),
  contentType: text("content_type").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type TalentCvUpload = typeof talentCvUploadsTable.$inferSelect;
